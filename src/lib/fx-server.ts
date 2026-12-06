import { DEFAULT_FX_RATES } from '@/lib/market-data';
import type { FxPayload } from '@/types/mmo';

export async function fetchServerFxRates(revalidateSeconds = 3600): Promise<FxPayload> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
      next: { revalidate: revalidateSeconds },
    });

    if (res.ok) {
      const json = (await res.json()) as {
        rates?: Record<string, number>;
        time_last_update_utc?: string;
      };
      if (json?.rates) {
        return {
          rates: {
            EUR: json.rates.EUR || DEFAULT_FX_RATES.EUR,
            GBP: json.rates.GBP || DEFAULT_FX_RATES.GBP,
            CAD: json.rates.CAD || DEFAULT_FX_RATES.CAD,
            AUD: json.rates.AUD || DEFAULT_FX_RATES.AUD,
            VND: json.rates.VND || DEFAULT_FX_RATES.VND,
          },
          isLive: true,
          updatedAt: json.time_last_update_utc
            ? json.time_last_update_utc.slice(0, 16)
            : 'Hôm nay',
        };
      }
    }
  } catch {
    // Fallback cleanly to reference 2026 rates when offline or upstream times out
  } finally {
    clearTimeout(timeout);
  }

  return {
    rates: { ...DEFAULT_FX_RATES },
    isLive: false,
    updatedAt: 'Tham chiếu 2026',
  };
}
