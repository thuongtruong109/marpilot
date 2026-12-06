import {
  boundedText,
  isCalendarDate,
  isFiniteRange,
  uniqueIds,
  MAX_RECORDS,
} from './validation';

export interface CashEntry {
  id: string;
  date: string;
  project: string;
  description: string;
  type: 'income' | 'expense';
  amount: number;
  reconciled: boolean;
}
export interface CashLedger {
  openingBalance: number;
  entries: CashEntry[];
}
export function isCashLedger(value: unknown): value is CashLedger {
  const v = value as CashLedger;
  return (
    !!v &&
    isFiniteRange(v.openingBalance, -1e12) &&
    Math.abs(v.openingBalance * 100 - Math.round(v.openingBalance * 100)) <
      0.00001 &&
    Array.isArray(v.entries) &&
    v.entries.length <= MAX_RECORDS &&
    uniqueIds(v.entries) &&
    v.entries.every(
      (e) =>
        e &&
        boundedText(e.id, 100) &&
        !!e.id &&
        isCalendarDate(e.date) &&
        boundedText(e.project, 100) &&
        !!e.project.trim() &&
        boundedText(e.description, 300) &&
        !!e.description.trim() &&
        ['income', 'expense'].includes(e.type) &&
        isFiniteRange(e.amount, 0, 1e9) &&
        Math.abs(e.amount * 100 - Math.round(e.amount * 100)) < 0.00001 &&
        e.amount > 0 &&
        typeof e.reconciled === 'boolean'
    )
  );
}
export function cashTotals(ledger: CashLedger, month: string, project: string) {
  const entries = ledger.entries.filter(
    (e) => e.date.startsWith(month) && (!project || e.project === project)
  );
  const income =
    entries
      .filter((e) => e.type === 'income')
      .reduce((s, e) => s + Math.round(e.amount * 100), 0) / 100;
  const expenses =
    entries
      .filter((e) => e.type === 'expense')
      .reduce((s, e) => s + Math.round(e.amount * 100), 0) / 100;
  const balance =
    (Math.round(ledger.openingBalance * 100) +
      ledger.entries.reduce(
        (s, e) =>
          s +
          (e.type === 'income'
            ? Math.round(e.amount * 100)
            : -Math.round(e.amount * 100)),
        0
      )) /
    100;
  return {
    entries,
    income,
    expenses,
    net: Math.round(income * 100 - expenses * 100) / 100,
    balance,
  };
}
export function affiliateEconomics(
  clicks: number,
  cpc: number,
  conversionPct: number,
  commission: number
) {
  const conversions = (clicks * conversionPct) / 100;
  const revenue = conversions * commission;
  const cost = clicks * cpc;
  return {
    conversions,
    revenue,
    cost,
    profit: revenue - cost,
    epc: clicks > 0 ? revenue / clicks : 0,
    breakEvenCpc: (conversionPct / 100) * commission,
  };
}
export function positionSize(
  capital: number,
  riskPct: number,
  entry: number,
  stop: number,
  feesPct: number
) {
  const riskBudget = (capital * riskPct) / 100;
  const riskPerUnit = Math.abs(entry - stop) + ((entry + stop) * feesPct) / 100;
  if (
    capital <= 0 ||
    entry <= 0 ||
    stop <= 0 ||
    entry === stop ||
    riskPerUnit <= 0
  )
    return null;
  const units = Math.min(
    riskBudget / riskPerUnit,
    capital / (entry * (1 + feesPct / 100))
  );
  return {
    units,
    notional: units * entry,
    maxLoss: units * riskPerUnit,
    riskBudget,
  };
}
