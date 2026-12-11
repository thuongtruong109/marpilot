export type NumberLocale = 'en-US' | 'vi-VN';

/**
 * Unified, strict locale-aware numeric parser (Plan Spec 0.8: DAT-1, DAT-2).
 * - en-US: comma thousands (1,234), dot decimal (12.50). Rejects comma decimals ("12,50").
 * - vi-VN: dot thousands (1.234, ₫25.000), comma decimal (12,50). Rejects en-US comma-thousands with dot decimal ("1,234.56").
 */
export function parseLocalizedNumber(
  raw: unknown,
  options: {
    locale?: NumberLocale;
    allowNegative?: boolean;
    columnName?: string;
  } = {}
): number {
  const locale = options.locale ?? 'en-US';
  const allowNegative = options.allowNegative ?? false;
  const col = options.columnName ?? 'number';

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || (!allowNegative && raw < 0)) {
      throw new Error(`Cột ${col} phải là số hữu hạn không âm.`);
    }
    return raw;
  }

  const original = String(raw ?? '').trim();
  if (!original) {
    throw new Error(`Giá trị số không hợp lệ ở cột ${col}: trống.`);
  }

  // Strip leading/trailing currency symbols and whitespace (USD, EUR, GBP, CAD, AUD, VND, $, €, £, ₫)
  const stripped = original
    .replace(/^(?:USD|EUR|GBP|CAD|AUD|VND|\$|€|£|₫)\s*/i, '')
    .replace(/\s*(?:USD|EUR|GBP|CAD|AUD|VND|\$|€|£|₫)$/i, '')
    .replace(/\u00a0/g, ' ')
    .trim();

  let normalized: string;
  if (locale === 'vi-VN') {
    // Allow: -1234 | -1.234 | -1.234.567 | -12,50 | -1.234,56
    if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(stripped)) {
      throw new Error(
        `Giá trị số không hợp lệ theo định dạng vi-VN ở cột ${col}: ${original.slice(0, 40)}.`
      );
    }
    normalized = stripped.replace(/\./g, '').replace(',', '.');
  } else {
    // en-US: Allow: -1234 | -1,234 | -1,234,567 | -12.50 | -1,234.56
    if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(stripped)) {
      throw new Error(
        `Giá trị số không hợp lệ theo định dạng en-US ở cột ${col}: ${original.slice(0, 40)}.`
      );
    }
    normalized = stripped.replace(/,/g, '');
  }

  const n = Number(normalized);
  if (!Number.isFinite(n) || (!allowNegative && n < 0)) {
    throw new Error(`Cột ${col} phải là số hữu hạn không âm.`);
  }
  return n;
}

/**
 * DAT-10: Detects ambiguous values like "1.234" when locale is en-US for EU/VN currencies
 * (could mean 1,234 in vi-VN/EU rather than 1.234 in en-US).
 */
export function isAmbiguousThousandsValue(
  raw: unknown,
  locale: NumberLocale,
  currency?: string
): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const cur = (currency ?? '').trim().toUpperCase();
  const stripped = trimmed
    .replace(/^(?:USD|EUR|GBP|CAD|AUD|VND|\$|€|£|₫)\s*/i, '')
    .replace(/\s*(?:USD|EUR|GBP|CAD|AUD|VND|\$|€|£|₫)$/i, '')
    .replace(/\u00a0/g, ' ')
    .trim();
  const hasEuVnCurrency =
    cur === 'EUR' || cur === 'VND' || /[€₫]/.test(trimmed);

  if (locale === 'en-US' && hasEuVnCurrency) {
    // e.g. "1.234" or "12.500" in EUR/VND is ambiguous under en-US
    return /^-?\d{1,3}\.\d{3}$/.test(stripped);
  }
  return false;
}

/**
 * Suggests vi-VN vs en-US locale by inspecting sample rows for comma-decimals or EU/VN currency markers.
 */
export function detectSuggestedLocale(
  rows: Record<string, unknown>[]
): NumberLocale {
  const sample = rows.slice(0, 30);
  let viSignals = 0;
  let usSignals = 0;
  for (const row of sample) {
    for (const val of Object.values(row)) {
      if (typeof val !== 'string') continue;
      const s = val.trim();
      if (/^-?\d{1,3}(?:\.\d{3})+,\d{1,4}$/.test(s) || /^-?\d+,\d{1,2}$/.test(s)) {
        viSignals += 2;
      } else if (/[₫€]/.test(s)) {
        viSignals += 1;
      } else if (/^-?\d{1,3}(?:,\d{3})+\.\d{1,4}$/.test(s) || /^\$\d+\.\d{1,2}$/.test(s)) {
        usSignals += 2;
      }
    }
  }
  return viSignals > usSignals ? 'vi-VN' : 'en-US';
}
