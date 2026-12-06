/** All amounts are USD. Duty is a scenario input on customs value, never retail revenue. */
export const SCENARIO_DUTY_PCT = 12;

export function finiteNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function unitEconomics(input: {
  price: number;
  cogs: number;
  shipping: number;
  dutyPct: number;
  customsValue?: number;
  platformPct: number;
  returnPct: number;
  adCost: number;
}) {
  const price = Math.max(0, finiteNumber(input.price));
  const cogs = Math.max(0, finiteNumber(input.cogs));
  const duty =
    (Math.max(0, finiteNumber(input.customsValue, cogs)) *
      Math.max(0, finiteNumber(input.dutyPct))) /
    100;
  const fees =
    (price *
      (Math.max(0, finiteNumber(input.platformPct)) +
        Math.max(0, finiteNumber(input.returnPct)))) /
    100;
  const beforeAds =
    cogs + Math.max(0, finiteNumber(input.shipping)) + duty + fees;
  const breakEvenCpa = price - beforeAds;
  const totalCost = beforeAds + Math.max(0, finiteNumber(input.adCost));
  const profit = price - totalCost;
  return {
    duty,
    beforeAds,
    totalCost,
    profit,
    marginPct: price > 0 ? (profit / price) * 100 : 0,
    breakEvenCpa,
    breakEvenRoas: breakEvenCpa > 0 ? price / breakEvenCpa : null,
  };
}
