import {
  boundedText,
  isCalendarDate,
  isFiniteRange,
  isRecord,
  uniqueIds,
  MAX_RECORDS,
} from './validation';
import {
  addMinorUnits,
  fromMinorUnits,
  isSupportedCurrency,
  toMinorUnits,
  type SupportedCurrency,
} from '@/domain/accounting/money';

export const CASH_CATEGORIES = [
  'sales_revenue',
  'marketplace_payout',
  'cogs_inventory',
  'ads_spend',
  'shipping_3pl',
  'software_opex',
  'tax_duty',
  'refund',
  'transfer',
  'adjustment',
  'general',
] as const;

export type CashCategory = (typeof CASH_CATEGORIES)[number];

export const CASH_CATEGORY_LABELS: Record<CashCategory, string> = {
  sales_revenue: 'Doanh thu bán hàng trực tiếp',
  marketplace_payout: 'Payout sàn TMĐT / Cổng thanh toán',
  cogs_inventory: 'Giá vốn hàng bán & Tồn kho',
  ads_spend: 'Chi phí Quảng cáo (Ads)',
  shipping_3pl: 'Vận chuyển & Fulfillment 3PL',
  software_opex: 'Phần mềm, Nhân sự & OPEX cố định',
  tax_duty: 'Thuế, Hải quan & Phí pháp lý',
  refund: 'Hoàn tiền khách hàng (Refund)',
  transfer: 'Chuyển khoản nội bộ giữa các ví',
  adjustment: 'Bút toán điều chỉnh / Đảo chiều',
  general: 'Thu chi chung',
};

export interface CashAccount {
  id: string;
  name: string;
  currency: SupportedCurrency;
}

export const DEFAULT_CASH_ACCOUNTS: CashAccount[] = [
  { id: 'operating_usd', name: 'Tài khoản Vận hành (USD)', currency: 'USD' },
  { id: 'payout_clearing', name: 'Ví Payout Sàn / Stripe', currency: 'USD' },
  { id: 'ads_card', name: 'Thẻ Ngân sách Ads', currency: 'USD' },
  { id: 'tax_reserve', name: 'Quỹ Dự phòng Thuế & Hoàn hàng', currency: 'USD' },
];

export type CashEntryType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'refund'
  | 'adjustment';

export interface CashEntry {
  id: string;
  date: string;
  project: string;
  description: string;
  type: CashEntryType;
  /** Settled USD amount rounded to cents (always > 0) */
  amount: number;
  reconciled: boolean;
  accountId?: string;
  targetAccountId?: string;
  category?: CashCategory;
  originalAmount?: number;
  originalCurrency?: SupportedCurrency;
  fxRatePerUsd?: number;
  reversalOfId?: string;
}

export interface CashLedger {
  openingBalance: number;
  entries: CashEntry[];
  lockedThroughMonth?: string | null;
  accounts?: CashAccount[];
}

export function isCashLedger(value: unknown): value is CashLedger {
  if (!isRecord(value)) return false;
  const v = value as unknown as CashLedger;
  const validLock =
    v.lockedThroughMonth === undefined ||
    v.lockedThroughMonth === null ||
    (typeof v.lockedThroughMonth === 'string' &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(v.lockedThroughMonth));

  const validAccounts =
    v.accounts === undefined ||
    (Array.isArray(v.accounts) &&
      v.accounts.length > 0 &&
      v.accounts.length <= 50 &&
      new Set(v.accounts.map((a) => a?.id)).size === v.accounts.length &&
      v.accounts.every(
        (a) =>
          isRecord(a) &&
          boundedText(a.id, 80) &&
          !!a.id &&
          boundedText(a.name, 120) &&
          !!a.name.trim() &&
          isSupportedCurrency(a.currency)
      ));

  return (
    validLock &&
    validAccounts &&
    isFiniteRange(v.openingBalance, -1e12) &&
    Math.abs(v.openingBalance * 100 - Math.round(v.openingBalance * 100)) <
      0.00001 &&
    Array.isArray(v.entries) &&
    v.entries.length <= MAX_RECORDS &&
    uniqueIds(v.entries) &&
    v.entries.every(
      (e) =>
        isRecord(e) &&
        boundedText(e.id, 100) &&
        !!e.id &&
        isCalendarDate(e.date) &&
        boundedText(e.project, 100) &&
        !!String(e.project).trim() &&
        boundedText(e.description, 300) &&
        !!String(e.description).trim() &&
        ['income', 'expense', 'transfer', 'refund', 'adjustment'].includes(
          String(e.type)
        ) &&
        isFiniteRange(e.amount, 0, 1e9) &&
        Math.abs(Number(e.amount) * 100 - Math.round(Number(e.amount) * 100)) <
          0.00001 &&
        Number(e.amount) > 0 &&
        typeof e.reconciled === 'boolean' &&
        (e.accountId === undefined || boundedText(e.accountId, 80)) &&
        (e.targetAccountId === undefined ||
          boundedText(e.targetAccountId, 80)) &&
        (e.type !== 'transfer' ||
          (typeof e.targetAccountId === 'string' &&
            e.targetAccountId.length > 0 &&
            e.targetAccountId !== (e.accountId ?? 'operating_usd'))) &&
        (e.category === undefined ||
          CASH_CATEGORIES.includes(e.category as CashCategory)) &&
        (e.originalCurrency === undefined ||
          isSupportedCurrency(e.originalCurrency)) &&
        (e.originalAmount === undefined ||
          (isFiniteRange(e.originalAmount, 0, 1e13) &&
            Number(e.originalAmount) > 0)) &&
        (e.fxRatePerUsd === undefined ||
          (isFiniteRange(e.fxRatePerUsd, 0, 1e9) &&
            Number(e.fxRatePerUsd) > 0)) &&
        (e.reversalOfId === undefined || boundedText(e.reversalOfId, 100))
    )
  );
}

function signedFlowCents(entry: CashEntry, accountId = ''): number {
  const cents = toMinorUnits(entry.amount, 'USD');
  const srcAccount = entry.accountId ?? 'operating_usd';
  if (entry.type === 'transfer') {
    // Internal transfers never alter total organization cash or revenue/expenses (FIN-17)
    if (!accountId) return 0;
    if (srcAccount === accountId) return -cents;
    if (entry.targetAccountId === accountId) return cents;
    return 0;
  }
  if (accountId && srcAccount !== accountId) return 0;
  if (entry.type === 'income' || entry.type === 'adjustment') return cents;
  return -cents; // 'expense' | 'refund'
}

export function cashTotals(
  ledger: CashLedger,
  month: string,
  project: string,
  accountId = ''
) {
  const matchesProjectAndAccount = (e: CashEntry) => {
    if (project && e.project !== project) return false;
    if (!accountId) return true;
    const src = e.accountId ?? 'operating_usd';
    return (
      src === accountId ||
      (e.type === 'transfer' && e.targetAccountId === accountId)
    );
  };

  const entries = ledger.entries.filter(
    (e) =>
      (!month || e.date.startsWith(month)) && matchesProjectAndAccount(e)
  );

  const incomeCents = entries
    .filter((e) => e.type === 'income' || e.type === 'adjustment')
    .filter((e) => !accountId || (e.accountId ?? 'operating_usd') === accountId)
    .reduce((sum, e) => addMinorUnits(sum, toMinorUnits(e.amount, 'USD')), 0);

  const expenseCents = entries
    .filter((e) => e.type === 'expense' || e.type === 'refund')
    .filter((e) => !accountId || (e.accountId ?? 'operating_usd') === accountId)
    .reduce((sum, e) => addMinorUnits(sum, toMinorUnits(e.amount, 'USD')), 0);

  const transferCents = entries
    .filter((e) => e.type === 'transfer')
    .reduce((sum, e) => addMinorUnits(sum, toMinorUnits(e.amount, 'USD')), 0);

  const transferNetForAccountCents = accountId
    ? entries
        .filter((e) => e.type === 'transfer')
        .reduce((sum, e) => addMinorUnits(sum, signedFlowCents(e, accountId)), 0)
    : 0;

  const baseOpeningCents =
    !project && (!accountId || accountId === 'operating_usd')
      ? toMinorUnits(ledger.openingBalance, 'USD')
      : 0;

  const priorFlowCents = month
    ? ledger.entries
        .filter(
          (e) => e.date.slice(0, 7) < month && matchesProjectAndAccount(e)
        )
        .reduce(
          (sum, e) => addMinorUnits(sum, signedFlowCents(e, accountId)),
          0
        )
    : 0;

  const periodOpeningCents = addMinorUnits(baseOpeningCents, priorFlowCents);
  const netCents = addMinorUnits(incomeCents, -expenseCents);
  const periodClosingCents = addMinorUnits(
    periodOpeningCents,
    netCents,
    transferNetForAccountCents
  );

  const allTimeBalanceCents = addMinorUnits(
    toMinorUnits(ledger.openingBalance, 'USD'),
    ...ledger.entries.map((e) => signedFlowCents(e, ''))
  );

  // Per-account balances across all time
  const accounts = ledger.accounts ?? DEFAULT_CASH_ACCOUNTS;
  const accountBalances = Object.fromEntries(
    accounts.map((acc) => {
      const opening =
        acc.id === 'operating_usd'
          ? toMinorUnits(ledger.openingBalance, 'USD')
          : 0;
      const delta = ledger.entries.reduce(
        (sum, e) => addMinorUnits(sum, signedFlowCents(e, acc.id)),
        0
      );
      return [acc.id, fromMinorUnits(addMinorUnits(opening, delta), 'USD')];
    })
  );

  return {
    entries,
    periodOpeningBalance: fromMinorUnits(periodOpeningCents, 'USD'),
    income: fromMinorUnits(incomeCents, 'USD'),
    expenses: fromMinorUnits(expenseCents, 'USD'),
    transfersVolume: fromMinorUnits(transferCents, 'USD'),
    net: fromMinorUnits(netCents, 'USD'),
    periodClosingBalance: fromMinorUnits(periodClosingCents, 'USD'),
    /** Total current cash balance across all periods and accounts (backward-compatible key) */
    balance: fromMinorUnits(allTimeBalanceCents, 'USD'),
    totalCurrentBalance: fromMinorUnits(allTimeBalanceCents, 'USD'),
    accountBalances,
  };
}

export function canMutateCashEntry(
  ledger: CashLedger,
  entry: CashEntry
): { allowed: boolean; reason?: string } {
  if (
    ledger.lockedThroughMonth &&
    entry.date.slice(0, 7) <= ledger.lockedThroughMonth
  ) {
    return {
      allowed: false,
      reason: `Giao dịch thuộc kỳ đã khóa sổ (≤ ${ledger.lockedThroughMonth}). Hãy tạo bút toán đảo chiều (Reversal) ở kỳ hiện tại.`,
    };
  }
  if (entry.reconciled) {
    return {
      allowed: false,
      reason:
        'Giao dịch đã đối soát không thể xóa trực tiếp. Hãy bỏ đối soát (nếu kỳ chưa khóa) hoặc ghi bút toán đảo chiều.',
    };
  }
  return { allowed: true };
}

export function buildReversalEntry(
  original: CashEntry,
  reversalDate: string,
  reason = 'Đảo chiều bút toán'
): CashEntry {
  if (!isCalendarDate(reversalDate)) {
    throw new Error('Ngày ghi bút toán đảo chiều không hợp lệ.');
  }
  const reverseType: CashEntryType =
    original.type === 'transfer'
      ? 'transfer'
      : original.type === 'income' || original.type === 'adjustment'
        ? 'expense'
        : 'adjustment';

  return {
    id: crypto.randomUUID(),
    date: reversalDate,
    project: original.project,
    category: 'adjustment',
    accountId:
      original.type === 'transfer'
        ? original.targetAccountId
        : (original.accountId ?? 'operating_usd'),
    targetAccountId:
      original.type === 'transfer'
        ? (original.accountId ?? 'operating_usd')
        : undefined,
    description: `[REVERSAL ${original.id.slice(0, 8)}] ${reason}: ${original.description}`.slice(
      0,
      300
    ),
    type: reverseType,
    amount: original.amount,
    reconciled: false,
    reversalOfId: original.id,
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
  feesPct: number,
  options: {
    takeProfit?: number;
    slippagePct?: number;
    fundingPct?: number;
  } = {}
) {
  const slippage = Math.max(0, options.slippagePct ?? 0);
  const funding = Math.max(0, options.fundingPct ?? 0);
  const totalFeeAndSlipPct = Math.max(0, feesPct) + slippage;
  const riskBudget = (capital * riskPct) / 100;
  const riskPerUnit =
    Math.abs(entry - stop) +
    ((entry + stop) * totalFeeAndSlipPct) / 100 +
    (entry * funding) / 100;
  if (
    capital <= 0 ||
    riskPct < 0 ||
    entry <= 0 ||
    stop <= 0 ||
    entry === stop ||
    riskPerUnit <= 0
  )
    return null;
  const units = Math.min(
    riskBudget / riskPerUnit,
    capital / (entry * (1 + totalFeeAndSlipPct / 100))
  );
  const notional = units * entry;
  const maxLoss = units * riskPerUnit;

  let rewardRiskRatio: number | null = null;
  let expectedProfit: number | null = null;
  if (options.takeProfit && options.takeProfit > 0) {
    const isLong = entry > stop;
    const validTarget = isLong
      ? options.takeProfit > entry
      : options.takeProfit < entry;
    if (validTarget) {
      const netGainPerUnit =
        Math.abs(options.takeProfit - entry) -
        ((entry + options.takeProfit) * totalFeeAndSlipPct) / 100 -
        (entry * funding) / 100;
      expectedProfit = units * netGainPerUnit;
      rewardRiskRatio = maxLoss > 0 && netGainPerUnit > 0 ? (units * netGainPerUnit) / maxLoss : 0;
    }
  }

  return {
    units,
    notional,
    maxLoss,
    riskBudget,
    exposurePct: capital > 0 ? (notional / capital) * 100 : 0,
    rewardRiskRatio,
    expectedProfit,
  };
}
