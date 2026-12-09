import {
  calculateCanonicalUnitEconomics,
  safeFinite,
  type CanonicalUnitEconomicsInput,
  type CanonicalUnitEconomicsResult,
} from '@/domain/economics/canonical-metrics';

/** All amounts are USD. Duty is a scenario input on customs value, never retail revenue. */
export const SCENARIO_DUTY_PCT = 12;

export function finiteNumber(value: unknown, fallback = 0): number {
  return safeFinite(value, fallback);
}

export function unitEconomics(
  input: CanonicalUnitEconomicsInput
): CanonicalUnitEconomicsResult & { adCost: number } {
  const result = calculateCanonicalUnitEconomics(input);
  return {
    ...result,
    adCost: result.adCostTotal,
  };
}
