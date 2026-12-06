import type { FxRates } from '@/types/mmo';

export function validFxRates(value: unknown): value is FxRates {
  return (
    !!value &&
    typeof value === 'object' &&
    ['EUR', 'GBP', 'CAD', 'AUD', 'VND'].every(
      (k) =>
        typeof value[k] === 'number' &&
        Number.isFinite(value[k]) &&
        value[k] > 0
    )
  );
}
