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
