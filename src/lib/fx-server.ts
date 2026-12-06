import { validFxRates } from '@/lib/fx-validation';
import { DEFAULT_FX_RATES } from '@/lib/market-data';
import type { FxPayload } from '@/types/mmo';

let lastGood: FxPayload | null = null;
let lastAttempt = 0;
let pending: Promise<FxPayload> | undefined;
const fallback = (): FxPayload => ({
  rates: { ...DEFAULT_FX_RATES },
  isLive: false,
  updatedAt: 'Mô phỏng tham chiếu · chưa xác thực tỷ giá',
});
export function parseProviderFx(
  value: unknown,
  now = Date.now()
): FxPayload | null {
  if (!value || typeof value !== 'object') return null;
  const json = value as {
    rates?: unknown;
    base?: string;
    base_code?: string;
    date?: string;
    time_last_update_utc?: string;
  };
  if (!validFxRates(json.rates) || (json.base ?? json.base_code) !== 'USD')
    return null;
  const updatedAt = json.time_last_update_utc ?? json.date;
  const time = updatedAt ? Date.parse(updatedAt) : NaN;
  if (!Number.isFinite(time) || time > now + 60000) return null;
  return {
    rates: json.rates,
    updatedAt: updatedAt!,
    isLive: now - time < 7 * 86400000,
  };
}
async function provider(url: string): Promise<FxPayload | null> {
  try {
    // Provider data is cached independently from a user's refresh button.
    const response = await fetch(url, {
      signal: AbortSignal.timeout(2000),
      next: { revalidate: 60 },
    });
    return response.ok ? parseProviderFx(await response.json()) : null;
  } catch {
    return null;
  }
}
export async function fetchServerFxRates(
  revalidateSeconds = 900,
  forceFresh = false
): Promise<FxPayload> {
  const age = Date.now() - lastAttempt;
  if (
    lastGood &&
    age < Math.max(30, forceFresh ? 30 : revalidateSeconds) * 1000
  )
    return (
      parseProviderFx({
        rates: lastGood.rates,
        base: 'USD',
        date: lastGood.updatedAt,
      }) ?? fallback()
    );
  if (pending) return pending;
  pending = (async () => {
    lastAttempt = Date.now();
    const primary = await provider('https://open.er-api.com/v6/latest/USD');
    if (primary?.isLive) {
      lastGood = primary;
      return primary;
    }
    const secondary = await provider(
      'https://api.exchangerate-api.com/v4/latest/USD'
    );
    if (secondary?.isLive) {
      lastGood = secondary;
      return secondary;
    }
    const candidates = [primary, secondary, lastGood]
      .filter((value): value is FxPayload => !!value)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    if (candidates[0]) {
      lastGood = candidates[0];
      return {
        ...lastGood,
        isLive: Date.now() - Date.parse(lastGood.updatedAt) < 7 * 86400000,
      };
    }
    return fallback();
  })();
  try {
    return await pending;
  } finally {
    pending = undefined;
  }
}
