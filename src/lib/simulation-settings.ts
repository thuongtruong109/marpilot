import { isFiniteRange, isRecord } from './validation';

export const DEFAULT_FORECAST = {
  startOrders: 450,
  monthlyGrowthPct: 14,
  aov: 59.99,
  cogsPct: 23,
  fulfillPerOrder: 5.5,
  adsPct: 22,
  platformFeePct: 14,
  returnPct: 4.5,
  gatewayReservePct: 8,
  fixedOpexMonthly: 2500,
  dutyPct: 12,
  initialCash: 10000,
  reserveMonths: 3,
  scenario: 'base' as 'base' | 'aggressive' | 'conservative' | 'custom',
};
export type ForecastSettings = typeof DEFAULT_FORECAST;
export function isForecastSettings(value: unknown): value is ForecastSettings {
  if (!isRecord(value)) return false;
  return (
    ['startOrders', 'aov', 'fulfillPerOrder', 'fixedOpexMonthly'].every((key) =>
      isFiniteRange(value[key], 0, 1e9)
    ) &&
    [
      'cogsPct',
      'adsPct',
      'platformFeePct',
      'returnPct',
      'gatewayReservePct',
    ].every((key) => isFiniteRange(value[key], 0, 100)) &&
    isFiniteRange(value.monthlyGrowthPct, -100, 100) &&
    isFiniteRange(value.dutyPct, 0, 1000) &&
    isFiniteRange(value.initialCash, -1e12, 1e12) &&
    Number.isInteger(value.reserveMonths) &&
    Number(value.reserveMonths) >= 0 &&
    Number(value.reserveMonths) <= 12 &&
    ['base', 'aggressive', 'conservative', 'custom'].includes(
      String(value.scenario)
    )
  );
}
export const DEFAULT_MMO = {
  model: 'affiliate' as 'affiliate' | 'digital' | 'saas',
  traffic: 10000,
  cpc: 0.2,
  conversion: 2,
  value: 20,
  costPct: 10,
  fixed: 100,
  churn: 5,
  customers: 100,
  cac: 30,
};
export type MmoSettings = typeof DEFAULT_MMO;
export function isMmoSettings(value: unknown): value is MmoSettings {
  return (
    isRecord(value) &&
    ['affiliate', 'digital', 'saas'].includes(String(value.model)) &&
    ['traffic', 'cpc', 'value', 'fixed', 'customers', 'cac'].every((key) =>
      isFiniteRange(value[key], 0, 1e9)
    ) &&
    ['conversion', 'costPct', 'churn'].every((key) =>
      isFiniteRange(value[key], 0, 100)
    )
  );
}
