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
    Number.isFinite(v.openingBalance) &&
    Array.isArray(v.entries) &&
    v.entries.length <= 10000 &&
    v.entries.every(
      (e) =>
        e &&
        typeof e.id === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(e.date) &&
        Number.isFinite(Date.parse(e.date)) &&
        typeof e.project === 'string' &&
        typeof e.description === 'string' &&
        ['income', 'expense'].includes(e.type) &&
        Number.isFinite(e.amount) &&
        e.amount > 0 &&
        typeof e.reconciled === 'boolean'
    )
  );
}
export function cashTotals(ledger: CashLedger, month: string, project: string) {
  const entries = ledger.entries.filter(
    (e) => e.date.startsWith(month) && (!project || e.project === project)
  );
  const income = entries
    .filter((e) => e.type === 'income')
    .reduce((s, e) => s + e.amount, 0);
  const expenses = entries
    .filter((e) => e.type === 'expense')
    .reduce((s, e) => s + e.amount, 0);
  const balance =
    ledger.openingBalance +
    ledger.entries.reduce(
      (s, e) => s + (e.type === 'income' ? e.amount : -e.amount),
      0
    );
  return { entries, income, expenses, net: income - expenses, balance };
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
