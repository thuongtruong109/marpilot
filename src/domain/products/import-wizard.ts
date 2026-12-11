import type { FxRates, SkuItem } from '@/types/mmo';
import { parseCSV } from '@/lib/csv';
import { importProducts, mergeProducts, normalizeImportRows } from '@/lib/data-import';
import {
  isAmbiguousThousandsValue,
  parseLocalizedNumber,
  type NumberLocale,
} from '@/lib/number-parse';
import {
  convertToUsd,
  isSupportedCurrency,
  type SupportedCurrency,
} from '@/domain/accounting/money';
import { COST_FIELDS } from '@/lib/data-quality';

export type DuplicatePolicy = 'merge' | 'skip' | 'create_new';

export const WIZARD_MAPPABLE_FIELDS = [
  { key: 'name', label: 'Tên sản phẩm *', required: true },
  { key: 'price', label: 'Giá bán *', required: true },
  { key: 'currency', label: 'Tiền tệ (USD/EUR/GBP/CAD/AUD/VND)', required: false },
  { key: 'category', label: 'Ngành hàng', required: false },
  { key: 'externalid', label: 'Mã SKU / ASIN ngoài', required: false },
  { key: 'market', label: 'Thị trường (US/EU/UK/CA/AU)', required: false },
  { key: 'cogs', label: 'Giá vốn (COGS)', required: false },
  { key: 'fulfill', label: 'Phí Ship / 3PL', required: false },
  { key: 'adspct', label: 'Chi phí Ads (%)', required: false },
  { key: 'refpct', label: 'Phí sàn (%)', required: false },
  { key: 'returnest', label: 'Dự phòng hoàn (%)', required: false },
  { key: 'dutypct', label: 'Thuế NK giả định (%)', required: false },
  { key: 'weightkg', label: 'Trọng lượng (kg)', required: false },
  { key: 'platforms', label: 'Kênh bán (phân cách ;)', required: false },
  { key: 'observed_at', label: 'Ngày quan sát (YYYY-MM-DD)', required: false },
] as const;

export type WizardFieldKey = (typeof WIZARD_MAPPABLE_FIELDS)[number]['key'];

export interface ImportRowIssue {
  rowNumber: number;
  severity: 'warning' | 'error';
  message: string;
}

export interface ImportWizardPreview {
  sourceName: string;
  headers: string[];
  totalRows: number;
  validSkus: SkuItem[];
  warningCount: number;
  invalidCount: number;
  issues: ImportRowIssue[];
}

const DEFAULT_ALIASES: Record<WizardFieldKey, string[]> = {
  name: ['product name', 'title', 'product', 'name', 'asin'],
  price: ['price', 'activeprice_usd', 'retail price', 'avg price'],
  currency: ['currency', 'account currency', 'currency_code'],
  category: ['category', 'niche'],
  externalid: ['externalid', 'external_id', 'asin', 'sku', 'product id'],
  market: ['market', 'region'],
  cogs: ['cogs', 'cogs_usd', 'cost'],
  fulfill: ['fulfill', 'shipping'],
  adspct: ['adspct', 'ads_pct'],
  refpct: ['refpct', 'ref_pct'],
  returnest: ['returnest', 'return_pct'],
  dutypct: ['dutypct', 'duty_pct'],
  weightkg: ['weightkg', 'weight_kg'],
  platforms: ['platforms', 'platform'],
  observed_at: ['observed_at', 'observedat', 'effective_at'],
};

export function parseRawImportContent(
  text: string,
  filename: string
): { headers: string[]; rows: Record<string, unknown>[] } {
  const isJson = /\.json$/i.test(filename) || text.trim().startsWith('[') || text.trim().startsWith('{');
  let rawRows: unknown[];
  if (isJson) {
    const parsed = JSON.parse(text);
    rawRows = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.skus)
        ? parsed.skus
        : [parsed];
  } else {
    rawRows = parseCSV(text);
  }
  const normalized = normalizeImportRows(rawRows);
  const headerSet = new Set<string>();
  for (const r of normalized.slice(0, 50)) {
    for (const k of Object.keys(r)) headerSet.add(k);
  }
  return { headers: [...headerSet], rows: normalized };
}

export function autoGuessMapping(
  headers: string[]
): Partial<Record<WizardFieldKey, string>> {
  const lowerHeaders = headers.map((h) => h.toLowerCase().trim());
  const mapping: Partial<Record<WizardFieldKey, string>> = {};
  for (const [key, aliases] of Object.entries(DEFAULT_ALIASES) as [
    WizardFieldKey,
    string[],
  ][]) {
    const match = aliases.find((alias) => lowerHeaders.includes(alias));
    if (match) mapping[key] = match;
  }
  return mapping;
}

export function previewImportWizard(input: {
  rows: Record<string, unknown>[];
  sourceName: string;
  headers: string[];
  columnMapping?: Partial<Record<WizardFieldKey, string>>;
  allowFxConversion?: boolean;
  fxRates?: FxRates;
  fxUpdatedAt?: string;
  numberLocale?: NumberLocale;
}): ImportWizardPreview {
  const numberLocale: NumberLocale = input.numberLocale ?? 'en-US';
  const issues: ImportRowIssue[] = [];
  const validSkus: SkuItem[] = [];
  let rowsWithWarnings = 0;

  input.rows.forEach((originalRow, idx) => {
    const rowNumber = idx + 2; // 1-based + header line
    const mappedRow: Record<string, unknown> = { ...originalRow };

    if (input.columnMapping) {
      for (const [targetKey, sourceHeader] of Object.entries(
        input.columnMapping
      )) {
        if (sourceHeader && Object.hasOwn(originalRow, sourceHeader)) {
          mappedRow[targetKey] = originalRow[sourceHeader];
        }
      }
    }

    let rowHasWarning = false;
    const rawCurrency = String(
      mappedRow.currency ??
        mappedRow['account currency'] ??
        mappedRow.currency_code ??
        'USD'
    )
      .trim()
      .toUpperCase();

    let fxNote = '';
    try {
      if (rawCurrency && rawCurrency !== 'USD') {
        if (
          input.allowFxConversion &&
          isSupportedCurrency(rawCurrency) &&
          input.fxRates
        ) {
          const cur = rawCurrency as SupportedCurrency;
          const convertField = (keys: string[]) => {
            for (const k of keys) {
              const val = mappedRow[k];
              if (val !== undefined && val !== null && String(val).trim() !== '') {
                // DAT-10: Block ambiguous EU/VN thousands values like "1.234" EUR under en-US
                if (isAmbiguousThousandsValue(val, numberLocale, cur)) {
                  throw new Error(
                    `Giá trị "${String(val).trim()}" (${cur}) mơ hồ theo định dạng en-US (có thể là nghìn kiểu vi-VN / EU). Hãy chuyển định dạng số sang vi-VN / EU hoặc bỏ dấu phân cách nghìn.`
                  );
                }
                // DAT-1: Strictly parse using selected numberLocale (never blindly strip commas!)
                const cleaned = parseLocalizedNumber(val, {
                  locale: numberLocale,
                  allowNegative: false,
                  columnName: k,
                });
                const res = convertToUsd({
                  amount: cleaned,
                  currency: cur,
                  rates: input.fxRates,
                  updatedAt: input.fxUpdatedAt,
                });
                // Converted USD value is always formatted as canonical en-US number string
                mappedRow[k] = res.amountUsd;
                fxNote = `Quy đổi từ ${cur} (1 USD = ${res.ratePerUsd} ${cur}${res.fxStale ? ' · tỷ giá tham chiếu/cũ' : ''})`;
                if (res.fxStale && !rowHasWarning) {
                  rowHasWarning = true;
                  issues.push({
                    rowNumber,
                    severity: 'warning',
                    message: `Dòng ${rowNumber}: quy đổi ${cur}→USD bằng tỷ giá tham chiếu/cũ.`,
                  });
                }
              }
            }
          };
          convertField(DEFAULT_ALIASES.price);
          convertField(DEFAULT_ALIASES.cogs);
          convertField(DEFAULT_ALIASES.fulfill);
          convertField(['customsvalue']);
          mappedRow.currency = 'USD';
          delete mappedRow['account currency'];
          delete mappedRow.currency_code;
        }
      }

      const [sku] = importProducts([mappedRow], input.sourceName, {
        locale: numberLocale,
      });
      if (fxNote && sku.provenance) {
        sku.provenance = {
          ...sku.provenance,
          method: `${sku.provenance.method} · ${fxNote}.`,
        };
      }
      const missingCostCount = Object.keys(COST_FIELDS).filter(
        (field) => sku.provenance?.fieldOrigins?.[field] === 'assumed'
      ).length;
      if (missingCostCount > 0) {
        rowHasWarning = true;
        issues.push({
          rowNumber,
          severity: 'warning',
          message: `Dòng ${rowNumber} (${sku.name.slice(0, 40)}): thiếu ${missingCostCount}/5 cột chi phí (đang gắn nhãn giả định 'assumed').`,
        });
      }
      if (rowHasWarning) rowsWithWarnings += 1;
      validSkus.push(sku);
    } catch (err) {
      issues.push({
        rowNumber,
        severity: 'error',
        message:
          err instanceof Error
            ? `Dòng ${rowNumber}: ${err.message}`
            : `Dòng ${rowNumber}: bản ghi không hợp lệ.`,
      });
    }
  });

  return {
    sourceName: input.sourceName,
    headers: input.headers,
    totalRows: input.rows.length,
    validSkus,
    warningCount: rowsWithWarnings,
    invalidCount: input.rows.length - validSkus.length,
    issues,
  };
}

function skuIdentity(sku: SkuItem): string {
  return `${
    sku.externalId
      ? 'external:' + sku.externalId
      : sku.name
          .normalize('NFKC')
          .trim()
          .toLowerCase()
          .replace(/\s+/g, ' ')
  }|${sku.market ?? ''}|${[...new Set(sku.platforms)]
    .sort()
    .join(';')
    .toLowerCase()}`;
}

export function applyImportDuplicatePolicy(
  existing: SkuItem[],
  incoming: SkuItem[],
  policy: DuplicatePolicy
): { merged: SkuItem[]; added: number; updated: number; skipped: number } {
  if (policy === 'merge') {
    const existingKeys = new Set(existing.map(skuIdentity));
    let updated = 0;
    let added = 0;
    for (const item of incoming) {
      if (existingKeys.has(skuIdentity(item))) updated += 1;
      else added += 1;
    }
    return {
      merged: mergeProducts(existing, incoming),
      added,
      updated,
      skipped: 0,
    };
  }

  if (policy === 'skip') {
    const existingKeys = new Set(existing.map(skuIdentity));
    const fresh: SkuItem[] = [];
    let skipped = 0;
    for (const item of incoming) {
      const key = skuIdentity(item);
      if (existingKeys.has(key)) {
        skipped += 1;
      } else {
        existingKeys.add(key);
        fresh.push(item);
      }
    }
    return {
      merged: [...existing, ...fresh],
      added: fresh.length,
      updated: 0,
      skipped,
    };
  }

  // 'create_new'
  const fresh = incoming.map((item) => ({
    ...item,
    id: `imp_${crypto.randomUUID()}`,
  }));
  return {
    merged: [...existing, ...fresh],
    added: fresh.length,
    updated: 0,
    skipped: 0,
  };
}
