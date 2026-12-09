import type { FxRates } from '@/types/mmo';
import { isRecord } from '@/lib/validation';

export function validFxRates(value: unknown): value is FxRates {
  return (
    isRecord(value) &&
    ['EUR', 'GBP', 'CAD', 'AUD', 'VND'].every(
      (k) =>
        typeof value[k] === 'number' &&
        Number.isFinite(value[k]) &&
        value[k] > 0
    )
  );
}
