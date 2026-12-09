import type { FxRates } from '@/types/mmo';

export const SUPPORTED_CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'VND',
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const CURRENCY_DECIMALS: Record<SupportedCurrency, 0 | 2> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  CAD: 2,
  AUD: 2,
  VND: 0,
};

export const CURRENCY_SYMBOLS: Record<SupportedCurrency, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  CAD: 'C$',
  AUD: 'A$',
  VND: '₫',
};

const MAX_SAFE_MAJOR = 1e12;
const FX_STALE_MS = 7 * 86_400_000;

export function isSupportedCurrency(
  value: unknown
): value is SupportedCurrency {
  return (
    typeof value === 'string' &&
    SUPPORTED_CURRENCIES.includes(
      value.trim().toUpperCase() as SupportedCurrency
    )
  );
}

/** Deterministic half-away-from-zero rounding to avoid binary float drift (0.1 + 0.2 = 0.3). */
export function roundDeterministic(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) {
    throw new Error('Số tiền không hợp lệ (NaN hoặc vô cực).');
  }
  const factor = 10 ** decimals;
  const scaled = Math.abs(value) * factor;
  // Add 1e-9 epsilon before floor(x + 0.5) to eliminate IEEE-754 representation undershoot like 1.005 * 100 = 100.49999999999999
  const rounded = Math.floor(scaled + 0.5 + 1e-9) / factor;
  return value < 0 ? -rounded : rounded;
}

export function toMinorUnits(
  amount: number,
  currency: SupportedCurrency = 'USD'
): number {
  if (!Number.isFinite(amount) || Math.abs(amount) > MAX_SAFE_MAJOR) {
    throw new Error('Số tiền vượt giới hạn an toàn hoặc không hữu hạn.');
  }
  const decimals = CURRENCY_DECIMALS[currency];
  const factor = 10 ** decimals;
  const sign = amount < 0 ? -1 : 1;
  const minor = Math.floor(Math.abs(amount) * factor + 0.5 + 1e-9) * sign;
  if (!Number.isSafeInteger(minor)) {
    throw new Error('Tràn số nguyên đơn vị tiền tệ nhỏ nhất.');
  }
  return minor;
}

export function fromMinorUnits(
  minor: number,
  currency: SupportedCurrency = 'USD'
): number {
  if (!Number.isSafeInteger(minor)) {
    throw new Error('Đơn vị tiền tệ nhỏ nhất phải là số nguyên an toàn.');
  }
  const decimals = CURRENCY_DECIMALS[currency];
  return minor / 10 ** decimals;
}

export function addMinorUnits(...minors: number[]): number {
  let total = 0;
  for (const value of minors) {
    if (!Number.isSafeInteger(value)) {
      throw new Error('Phép cộng tiền tệ yêu cầu đơn vị nguyên an toàn.');
    }
    const next = total + value;
    if (!Number.isSafeInteger(next)) {
      throw new Error('Tổng số dư vượt giới hạn số nguyên an toàn.');
    }
    total = next;
  }
  return total;
}

export function isFxRateStale(
  updatedAt: string | undefined,
  now = Date.now()
): boolean {
  if (!updatedAt) return true;
  const parsed = Date.parse(updatedAt);
  if (!Number.isFinite(parsed) || parsed > now + 60_000) return true;
  return now - parsed > FX_STALE_MS;
}

export function convertToUsd(input: {
  amount: number;
  currency: SupportedCurrency;
  rates?: FxRates;
  /** Optional explicit units of foreign currency per 1 USD (e.g. 25400 for VND, 0.92 for EUR). */
  ratePerUsd?: number;
  updatedAt?: string;
  now?: number;
}): {
  amountUsd: number;
  amountUsdCents: number;
  ratePerUsd: number;
  fxStale: boolean;
} {
  const { amount, currency } = input;
  if (!Number.isFinite(amount) || Math.abs(amount) > MAX_SAFE_MAJOR) {
    throw new Error('Số tiền quy đổi không hợp lệ.');
  }
  if (currency === 'USD') {
    const cents = toMinorUnits(amount, 'USD');
    return {
      amountUsd: fromMinorUnits(cents, 'USD'),
      amountUsdCents: cents,
      ratePerUsd: 1,
      fxStale: false,
    };
  }
  const ratePerUsd =
    input.ratePerUsd ?? (input.rates ? input.rates[currency] : NaN);
  if (!Number.isFinite(ratePerUsd) || ratePerUsd <= 0) {
    throw new Error(`Thiếu tỷ giá hợp lệ cho ${currency} → USD.`);
  }
  const rawUsd = amount / ratePerUsd;
  const cents = toMinorUnits(rawUsd, 'USD');
  return {
    amountUsd: fromMinorUnits(cents, 'USD'),
    amountUsdCents: cents,
    ratePerUsd,
    fxStale: isFxRateStale(input.updatedAt, input.now),
  };
}

export function convertFromUsd(
  amountUsd: number,
  targetCurrency: SupportedCurrency,
  rates: FxRates
): { amount: number; minorUnits: number; ratePerUsd: number } {
  if (!Number.isFinite(amountUsd) || Math.abs(amountUsd) > MAX_SAFE_MAJOR) {
    throw new Error('Số tiền USD không hợp lệ.');
  }
  if (targetCurrency === 'USD') {
    const minorUnits = toMinorUnits(amountUsd, 'USD');
    return {
      amount: fromMinorUnits(minorUnits, 'USD'),
      minorUnits,
      ratePerUsd: 1,
    };
  }
  const ratePerUsd = rates[targetCurrency];
  if (!Number.isFinite(ratePerUsd) || ratePerUsd <= 0) {
    throw new Error(`Tỷ giá ${targetCurrency} không hợp lệ.`);
  }
  const rawTarget = amountUsd * ratePerUsd;
  const minorUnits = toMinorUnits(rawTarget, targetCurrency);
  return {
    amount: fromMinorUnits(minorUnits, targetCurrency),
    minorUnits,
    ratePerUsd,
  };
}

export function formatMoney(
  amount: number,
  currency: SupportedCurrency = 'USD',
  locale = currency === 'VND' ? 'vi-VN' : 'en-US'
): string {
  const decimals = CURRENCY_DECIMALS[currency];
  const safe = Number.isFinite(amount)
    ? roundDeterministic(amount, decimals)
    : 0;
  return safe.toLocaleString(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
