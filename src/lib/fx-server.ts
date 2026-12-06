import { validFxRates } from '@/lib/fx-validation';
import { DEFAULT_FX_RATES } from '@/lib/market-data';
import type { FxPayload } from '@/types/mmo';

async function tryFetchFx(
  url: string,
  revalidateSeconds: number,
  forceFresh: boolean
): Promise<FxPayload | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      ...(forceFresh ? { cache: 'no-store' as const } : { next: { revalidate: revalidateSeconds } }),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        rates?: Record<string, number>;
        time_last_update_utc?: string;
        date?: string;
        base?: string;
        base_code?: string;
      };
      if (validFxRates(json?.rates) && (json.base ?? json.base_code ?? 'USD') === 'USD') {
        const reportedAt = json.time_last_update_utc ?? json.date;
        const reportedTime = reportedAt ? Date.parse(reportedAt) : NaN;
        const recent = Number.isFinite(reportedTime) && Date.now() - reportedTime < 7 * 86400000 && reportedTime <= Date.now() + 86400000;
        return {
          rates: {
            EUR: json.rates.EUR || DEFAULT_FX_RATES.EUR,
            GBP: json.rates.GBP || DEFAULT_FX_RATES.GBP,
            CAD: json.rates.CAD || DEFAULT_FX_RATES.CAD,
            AUD: json.rates.AUD || DEFAULT_FX_RATES.AUD,
            VND: json.rates.VND || DEFAULT_FX_RATES.VND,
          },
          isLive: recent,
          updatedAt: reportedAt ?? 'Nhà cung cấp chưa công bố thời điểm dữ liệu',
        };
      }
    }
  } catch {
    // Try next provider or fallback
  } finally {
    clearTimeout(timeout);
  }
  return null;
}

export async function fetchServerFxRates(
  revalidateSeconds = 3600,
  forceFresh = false
): Promise<FxPayload> {
  const primary = await tryFetchFx(
    'https://open.er-api.com/v6/latest/USD',
    revalidateSeconds,
    forceFresh
  );
  if (primary) return primary;

  const secondary = await tryFetchFx(
    'https://api.exchangerate-api.com/v4/latest/USD',
    revalidateSeconds,
    forceFresh
  );
  if (secondary) return secondary;

  return {
    rates: { ...DEFAULT_FX_RATES },
    isLive: false,
    updatedAt: 'Mô phỏng tham chiếu · chưa có thời điểm xác thực',
  };
}
