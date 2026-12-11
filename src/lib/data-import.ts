import { BASE_SKUS, CATEGORIES } from '@/lib/market-data';
import {
  isProvenance,
  COST_FIELDS,
  inputCompleteness,
} from '@/lib/data-quality';
import {
  boundedText,
  isFiniteRange,
  isCalendarDate,
  isTimestamp,
  uniqueIds,
  MAX_RECORDS,
} from '@/lib/validation';
import { parseLocalizedNumber, type NumberLocale } from '@/lib/number-parse';
import type { DataProvenance } from '@/types/mmo';
import type { ImportedAdsSummary, SkuItem } from '@/types/mmo';

type Row = Record<string, unknown>;
function normalizeRow(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Mỗi bản ghi phải là một đối tượng.');
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k.toLowerCase().trim(), v])
  );
}
function pick(row: Row, keys: string[], fallback: unknown = undefined) {
  return (
    keys
      .map((k) => row[k])
      .find((v) => v !== undefined && v !== null && v !== '') ?? fallback
  );
}
function number(
  row: Row,
  keys: string[],
  fallback = 0,
  allowNegative = false,
  locale: NumberLocale = 'en-US'
) {
  const value = pick(row, keys);
  if (value === undefined) return fallback;
  return parseLocalizedNumber(value, {
    locale,
    allowNegative,
    columnName: keys[0],
  });
}

function localTodayCalendarDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function maxValidCalendarDate(now = new Date()): string {
  const localToday = localTodayCalendarDate(now);
  // DAT-9: On UTC servers (tzOffset === 0), clients in UTC+7..UTC+14 are already on the next
  // calendar day between 00:00 and 07:00 local time. Allow up to UTC+14 calendar date so today
  // in any positive timezone is never falsely rejected as a future date.
  const utcPlus14 = new Date(now.getTime() + 14 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);
  return localToday >= utcPlus14 ? localToday : utcPlus14;
}

export function isFutureObservedDate(observedRaw: unknown, now = new Date()): boolean {
  if (isCalendarDate(observedRaw)) {
    return observedRaw > maxValidCalendarDate(now);
  }
  const ts = String(observedRaw ?? '');
  // Calendar dates normalized to midnight UTC (YYYY-MM-DDT00:00:00.000Z) should be compared
  // by calendar day rather than instant epoch, avoiding 00:00–07:00 UTC+7 false rejections.
  if (/^\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?Z$/.test(ts) && isCalendarDate(ts.slice(0, 10))) {
    return ts.slice(0, 10) > maxValidCalendarDate(now);
  }
  return !isTimestamp(ts) || Date.parse(ts) > now.getTime() + 60000;
}

export function normalizeImportRows(values: unknown): Row[] {
  if (!Array.isArray(values) || values.length > 10000)
    throw new Error('Chỉ nhận mảng dữ liệu, tối đa 10.000 bản ghi mỗi lần.');
  return values.map(normalizeRow);
}

function checkUsd(row: Row) {
  const currency = pick(row, ['currency', 'account currency', 'currency_code']);
  if (currency !== undefined && String(currency).trim().toUpperCase() !== 'USD')
    throw new Error(
      `Tiền tệ ${String(currency).slice(0, 10)} chưa được hỗ trợ. Chuyển sang USD với tỷ giá có ngày hiệu lực trước khi nhập.`
    );
}
function isAdsSummaryTotalRow(row: Row): boolean {
  const labelFields = [
    'campaign name',
    'campaign',
    'ad set name',
    'ad name',
    'account name',
    'day',
    'date',
  ];
  for (const field of labelFields) {
    const v = String(row[field] ?? '')
      .trim()
      .toLowerCase();
    if (v === 'total' || v === 'all' || v === 'tổng' || v === 'grand total') {
      return true;
    }
  }
  return false;
}

export function importAds(
  rows: Row[],
  source: string,
  options: { locale?: NumberLocale } = {}
): ImportedAdsSummary | null {
  const locale = options.locale ?? 'en-US';
  const keys = Object.keys(rows[0] ?? {});
  const spendHeaders = [
    'spend',
    'amount spent',
    'amount spent (usd)',
    'cost',
    'cost (usd)',
  ];
  if (
    !keys.some((k) =>
      ['spend', 'amount spent', 'amount spent (usd)'].includes(k)
    ) &&
    !(
      keys.some((k) => ['cost', 'cost (usd)'].includes(k)) &&
      keys.some((k) =>
        ['clicks', 'purchases', 'conversions', 'impressions', 'link clicks'].includes(k)
      )
    )
  )
    return null;

  // DAT-7: Exclude Ads Manager "Total" summary rows to avoid double-counting
  const dataRows = rows.filter((r) => !isAdsSummaryTotalRow(r));
  if (dataRows.length === 0) return null;

  dataRows.forEach(checkUsd);

  // DAT-7: Only map "results" to purchases if result indicator is missing or purchase-related
  const hasNonPurchaseResults = dataRows.some((r) => {
    const indicator = String(
      pick(r, ['result indicator', 'result type', 'objective'], '')
    )
      .trim()
      .toLowerCase();
    return (
      indicator !== '' &&
      !indicator.includes('purchase') &&
      !indicator.includes('conversion') &&
      !indicator.includes('sale') &&
      !indicator.includes('order')
    );
  });

  const aliases: Record<string, string[]> = {
    spend: spendHeaders,
    purchases: hasNonPurchaseResults
      ? ['purchases', 'conversions', 'website purchases', 'omni purchases']
      : [
          'purchases',
          'conversions',
          'website purchases',
          'omni purchases',
          'results',
        ],
    revenue: [
      'purchase value',
      'purchase conversion value',
      'purchases conversion value',
      'conversion value',
      'revenue',
    ],
    clicks: ['clicks', 'link clicks', 'clicks (all)'],
    impressions: ['impressions'],
    addToCart: ['add to cart', 'addtocart', 'adds to cart', 'website adds to cart'],
    checkouts: [
      'checkouts',
      'checkout',
      'initiated checkouts',
      'checkouts initiated',
    ],
  };
  const metricCoverage = Object.fromEntries(
    Object.entries(aliases).map(([metric, names]) => [
      metric,
      {
        available: dataRows.filter((row) => pick(row, names) !== undefined)
          .length,
        total: dataRows.length,
      },
    ])
  );
  if (metricCoverage.spend.available !== dataRows.length)
    throw new Error(
      'Mỗi dòng quảng cáo cần chi tiêu USD rõ ràng; không tự thay ô thiếu bằng 0.'
    );
  const sums = Object.fromEntries(
    Object.entries(aliases).map(([metric, names]) => [
      metric,
      dataRows.reduce((sum, row) => sum + number(row, names, 0, false, locale), 0),
    ])
  );
  if (Object.values(sums).some((sum) => !Number.isFinite(sum) || sum > 1e12))
    throw new Error('Tổng số liệu quảng cáo vượt giới hạn hỗ trợ.');
  const availableMetrics = Object.keys(aliases).filter(
    (metric) => metricCoverage[metric].available === dataRows.length
  );
  const known = (metric: string) => availableMetrics.includes(metric);
  const funnelMode = dataRows.every((row) => row.funnel_mode === 'cohort')
    ? 'cohort'
    : 'aggregate';
  const stages = [
    'impressions',
    'clicks',
    'addToCart',
    'checkouts',
    'purchases',
  ]
    .filter(known)
    .map((metric) => sums[metric]);
  if (
    funnelMode === 'cohort' &&
    stages.some((value, i) => i > 0 && value > stages[i - 1])
  )
    throw new Error(
      'Phễu cohort không hợp lệ: bước sau lớn hơn bước trước. Kiểm tra định nghĩa sự kiện.'
    );
  return {
    source,
    rows: dataRows.length,
    spend: sums.spend,
    purchases: sums.purchases,
    revenue: known('revenue') ? sums.revenue : undefined,
    clicks: known('clicks') ? sums.clicks : undefined,
    impressions: known('impressions') ? sums.impressions : undefined,
    addToCart: known('addToCart') ? sums.addToCart : undefined,
    checkouts: known('checkouts') ? sums.checkouts : undefined,
    cpa:
      known('purchases') && sums.purchases > 0
        ? sums.spend / sums.purchases
        : 0,
    roas: known('revenue') && sums.spend > 0 ? sums.revenue / sums.spend : 0,
    cpc: known('clicks') && sums.clicks > 0 ? sums.spend / sums.clicks : 0,
    importedAt: new Date().toISOString(),
    availableMetrics,
    metricCoverage,
    funnelMode,
  };
}

export function importProducts(
  rows: Row[],
  source: string,
  options: { locale?: NumberLocale } = {}
): SkuItem[] {
  const locale = options.locale ?? 'en-US';
  const importedAt = new Date().toISOString();
  const products: SkuItem[] = rows.map((r, index) => {
    checkUsd(r);
    const name = String(
      pick(r, ['product name', 'title', 'product', 'name', 'asin'], '')
    ).trim();
    if (!name || name.length > 300)
      throw new Error(
        `Bản ghi ${index + 1}: thiếu tên sản phẩm hoặc tên dài quá 300 ký tự.`
      );
    const price = number(
      r,
      ['price', 'activeprice_usd', 'retail price', 'avg price'],
      NaN,
      false,
      locale
    );
    if (!(price > 0))
      throw new Error(`Bản ghi ${index + 1}: giá bán phải lớn hơn 0.`);
    const rawCategory = String(
      pick(r, ['category', 'niche'], 'Chưa phân loại')
    );
    const category =
      CATEGORIES.find(
        (c) =>
          c.id !== 'all' && c.id.toLowerCase() === rawCategory.toLowerCase()
      )?.id ?? rawCategory.slice(0, 100);
    const platforms = pick(r, ['platforms', 'platform'], []);
    const list = Array.isArray(platforms)
      ? platforms.map(String)
      : String(platforms)
          .split(';')
          .map((p) => p.trim())
          .filter(Boolean);
    if (r.market === '' || r.market === null) delete r.market;
    if (
      r.market !== undefined &&
      !['US', 'EU', 'UK', 'CA', 'AU'].includes(String(r.market).toUpperCase())
    )
      throw new Error('Mã thị trường không hợp lệ.');
    if (r.market !== undefined) r.market = String(r.market).toUpperCase();
    const competition = String(pick(r, ['competition'], 'Trung bình'));
    const suppliedFields = Object.keys(r).filter(
      (k) => r[k] !== '' && r[k] !== null && r[k] !== undefined
    );
    let provenance: DataProvenance | undefined;
    const rawProvenance = r.provenance ?? r.provenance_json;
    if (rawProvenance !== undefined && rawProvenance !== '') {
      const parsed =
        typeof rawProvenance === 'string'
          ? JSON.parse(rawProvenance)
          : rawProvenance;
      if (!isProvenance(parsed))
        throw new Error(
          `Bản ghi ${index + 1}: metadata nguồn dữ liệu không hợp lệ.`
        );
      provenance = parsed;
    }
    const legacyBase = BASE_SKUS.some(
      (s) => String(s.id) === String(r.id) && s.name === name
    );
    const originalStatus = provenance?.status ?? String(r.data_status ?? '');
    const originalSimulated =
      legacyBase ||
      ['simulated', 'estimated', 'forecast', 'stale', 'unavailable'].includes(
        originalStatus
      );
    const origins = Object.fromEntries(
      Object.entries(COST_FIELDS).map(([field, aliases]) => {
        const present = pick(r, aliases) !== undefined;
        const declared = provenance?.fieldOrigins?.[field];
        const legacyDeclared = provenance?.suppliedFields.some((key) =>
          aliases.includes(key.toLowerCase())
        );
        const fromExport =
          rawProvenance !== undefined || r.data_status !== undefined;
        return [
          field,
          !present
            ? 'assumed'
            : (declared ??
              (fromExport
                ? legacyDeclared
                  ? 'manual'
                  : 'assumed'
                : 'manual')),
        ];
      })
    ) as NonNullable<DataProvenance['fieldOrigins']>;
    const observedRaw = pick(r, ['observed_at', 'observedat', 'effective_at']);
    const observedAt =
      observedRaw === undefined
        ? (provenance?.observedAt ??
          provenance?.effectiveAt ??
          provenance?.collectedAt)
        : isCalendarDate(observedRaw)
          ? `${observedRaw}T00:00:00.000Z`
          : String(observedRaw);
    if (
      observedRaw !== undefined
        ? isFutureObservedDate(observedRaw)
        : Boolean(observedAt && isFutureObservedDate(observedAt))
    )
      throw new Error(
        'Ngày quan sát phải hợp lệ và không nằm trong tương lai.'
      );
    const status = originalSimulated
      ? (([
          'simulated',
          'estimated',
          'forecast',
          'stale',
          'unavailable',
        ].includes(originalStatus)
          ? originalStatus
          : 'simulated') as DataProvenance['status'])
      : 'manual';
    const metadata: DataProvenance = {
      status,
      source: provenance?.source ?? source,
      importedFrom: source,
      importedAt,
      observedAt,
      currency: 'USD',
      fieldOrigins: origins,
      suppliedFields: provenance?.suppliedFields ?? suppliedFields,
      method:
        'Người dùng nhập tệp USD; nguồn gốc từng trường được giữ. Trường thiếu là giả định, chưa xác minh độc lập.',
      confidence: 0,
    };
    metadata.completeness = inputCompleteness(metadata);
    metadata.confidence = originalSimulated
      ? Math.min(25, provenance?.confidence ?? 15)
      : metadata.completeness;
    return {
      id: `imp_${crypto.randomUUID()}`,
      externalId: String(
        pick(r, ['externalid', 'external_id', 'asin', 'sku', 'product id'], '')
      ).slice(0, 150),
      market: ['US', 'EU', 'UK', 'CA', 'AU'].includes(String(r.market))
        ? (String(r.market) as SkuItem['market'])
        : undefined,
      name,
      category,
      price,
      priceRange: `$${price.toFixed(2)}`,
      cogs: number(r, ['cogs', 'cogs_usd', 'cost'], price * 0.24, false, locale),
      fulfill: number(r, ['fulfill', 'shipping'], 4.8, false, locale),
      adsPct: number(r, ['adspct'], 17, false, locale),
      refPct: number(r, ['refpct'], 12, false, locale),
      returnEst: number(r, ['returnest'], 5, false, locale),
      dutyPct: number(r, ['dutypct'], 12, false, locale),
      customsValue: number(
        r,
        ['customsvalue'],
        number(r, ['cogs', 'cogs_usd', 'cost'], price * 0.24, false, locale),
        false,
        locale
      ),
      weightKg: number(r, ['weightkg', 'weight_kg'], 0.5, false, locale),
      trendYoY: number(r, ['trendyoy', 'trendyoy_pct'], 0, true, locale),
      competition: ['Thấp', 'Trung bình', 'Cao'].includes(competition)
        ? (competition as SkuItem['competition'])
        : 'Trung bình',
      cvrEst: number(r, ['cvrest'], 0, false, locale),
      ltvMult: number(r, ['ltvmult', 'ltv_mult'], 1, false, locale),
      platforms: list,
      source,
      isCustom: true,
      tag: originalSimulated ? 'MÔ PHỎNG / AI' : 'NHẬP TỆP',
      peakQuarters: [],
      peakMonths: [],
      demandByQ: { Q1: 50, Q2: 50, Q3: 50, Q4: 50 },
      keywords: [name.toLowerCase()],
      evidence: String(
        pick(
          r,
          ['evidence'],
          `Người dùng nhập từ ${source}; chưa đối chiếu độc lập.`
        )
      ),
      barrier: String(
        pick(
          r,
          ['barrier'],
          'Chưa kiểm tra IP, an toàn sản phẩm và nguồn hàng.'
        )
      ),
      angle: String(
        pick(r, ['angle'], 'Chưa kiểm chứng góc tiếp cận marketing.')
      ),
      provenance: metadata,
    };
  });
  if (!isSkuArray(products))
    throw new Error(
      'Sản phẩm chứa trường vượt giới hạn, phần trăm hoặc metadata không hợp lệ.'
    );
  return products;
}

export function mergeProducts(existing: SkuItem[], incoming: SkuItem[]) {
  const identity = (sku: SkuItem) =>
    `${sku.externalId ? 'external:' + sku.externalId : sku.name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')}|${sku.market ?? ''}|${[...new Set(sku.platforms)].sort().join(';').toLowerCase()}`;
  const map = new Map(existing.map((sku) => [identity(sku), sku]));
  incoming.forEach((sku) => {
    const previous = map.get(identity(sku));
    map.set(identity(sku), previous ? { ...sku, id: previous.id } : sku);
  });
  return [...map.values()];
}

export function isSkuArray(value: unknown): value is SkuItem[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_RECORDS &&
    uniqueIds(value) &&
    value.every(
      (s) =>
        s &&
        typeof s === 'object' &&
        (typeof s.id === 'string'
          ? s.id.length > 0 &&
            s.id.length <= 200 &&
            !['__proto__', 'constructor', 'prototype'].includes(s.id)
          : Number.isSafeInteger(s.id) && s.id >= 0) &&
        boundedText(s.priceRange, 100) &&
        (s.tag === undefined || boundedText(s.tag, 100)) &&
        (s.isCustom === undefined || typeof s.isCustom === 'boolean') &&
        boundedText(s.name, 300) &&
        !!s.name.trim() &&
        boundedText(s.category, 100) &&
        boundedText(s.source, 1000) &&
        ['evidence', 'angle', 'barrier'].every((k) =>
          boundedText(s[k], 5000)
        ) &&
        ['price', 'cogs', 'fulfill'].every((k) =>
          isFiniteRange(s[k], 0, 1e9)
        ) &&
        s.price > 0 &&
        ['adsPct', 'refPct', 'returnEst', 'cvrEst'].every((k) =>
          isFiniteRange(s[k], 0, 100)
        ) &&
        isFiniteRange(s.weightKg, 0, 1000) &&
        isFiniteRange(s.trendYoY, -100, 10000) &&
        isFiniteRange(s.ltvMult, 0, 1000) &&
        ['Thấp', 'Trung bình', 'Cao'].includes(s.competition) &&
        Array.isArray(s.platforms) &&
        s.platforms.length <= 30 &&
        s.platforms.every((p: unknown) => boundedText(p, 100)) &&
        Array.isArray(s.keywords) &&
        s.keywords.length <= 100 &&
        s.keywords.every((p: unknown) => boundedText(p, 300)) &&
        Array.isArray(s.peakMonths) &&
        s.peakMonths.every(
          (m: unknown) => typeof m === 'number' && Number.isInteger(m) && m >= 1 && m <= 12
        ) &&
        Array.isArray(s.peakQuarters) &&
        s.peakQuarters.every(
          (q: unknown) => typeof q === 'string' && ['Q1', 'Q2', 'Q3', 'Q4'].includes(q)
        ) &&
        s.demandByQ &&
        ['Q1', 'Q2', 'Q3', 'Q4'].every((q) =>
          isFiniteRange(s.demandByQ[q], 0, 100)
        ) &&
        (s.dutyPct === undefined || isFiniteRange(s.dutyPct, 0, 1000)) &&
        (s.customsValue === undefined ||
          isFiniteRange(s.customsValue, 0, 1e9)) &&
        (s.provenance === undefined || isProvenance(s.provenance)) &&
        (s.externalId === undefined || boundedText(s.externalId, 150)) &&
        (s.market === undefined ||
          ['US', 'EU', 'UK', 'CA', 'AU'].includes(s.market))
    )
  );
}
