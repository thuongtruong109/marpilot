'use client';

import { useState } from 'react';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { CustomCheckbox, CustomSelect } from '@/components/ui/CustomControls';
import { StorageStatus } from './StorageStatus';
import { MAX_RECORDS } from '@/lib/validation';
import { Pagination, usePagedItems } from '@/components/ui/Pagination';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import {
  buildReversalEntry,
  canMutateCashEntry,
  CASH_CATEGORIES,
  CASH_CATEGORY_LABELS,
  cashTotals,
  DEFAULT_CASH_ACCOUNTS,
  isCashLedger,
  positionSize,
  type CashCategory,
  type CashEntry,
  type CashEntryType,
  type CashLedger,
} from '@/lib/finance';
import {
  convertToUsd,
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
} from '@/domain/accounting/money';
import { DEFAULT_FX_RATES } from '@/lib/market-data';
import { csvCell } from '@/lib/csv';
import { downloadFile } from '@/lib/workspace-storage';
import type { FxRates } from '@/types/mmo';

const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

const ENTRY_TYPE_LABELS: Record<CashEntryType, string> = {
  income: 'Thu',
  expense: 'Chi',
  transfer: 'Chuyển ví',
  refund: 'Hoàn tiền',
  adjustment: 'Điều chỉnh',
};

export function FinanceWorkspace({
  fxRates = DEFAULT_FX_RATES,
}: {
  fxRates?: FxRates;
}) {
  const [ledger, setLedger, error, storage] = useLocalWorkspace<CashLedger>(
    'marpilot_ledger_v1',
    { openingBalance: 0, entries: [] },
    isCashLedger
  );
  const [month, setMonth] = useState('');
  const [project, setProject] = useState('');
  const [filterAccount, setFilterAccount] = useState('');

  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [entryProject, setEntryProject] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<SupportedCurrency>('USD');
  const [type, setType] = useState<CashEntryType>('income');
  const [accountId, setAccountId] = useState('operating_usd');
  const [targetAccountId, setTargetAccountId] = useState('tax_reserve');
  const [category, setCategory] = useState<CashCategory>('general');
  const [submitting, setSubmitting] = useState(false);

  const [message, setMessage] = useState('');
  const [deleted, setDeleted] = useState<CashEntry | null>(null);

  // Ring-fenced Trading Risk Sandbox state (separate from business cash)
  const [capital, setCapital] = useState(10000);
  const [risk, setRisk] = useState(1);
  const [entryPrice, setEntryPrice] = useState(100);
  const [stop, setStop] = useState(95);
  const [takeProfit, setTakeProfit] = useState(112);
  const [fee, setFee] = useState(0.1);
  const [slippagePct, setSlippagePct] = useState(0.05);
  const [fundingPct, setFundingPct] = useState(0);

  const sizing = positionSize(capital, risk, entryPrice, stop, fee, {
    takeProfit,
    slippagePct,
    fundingPct,
  });

  const accounts = ledger.accounts ?? DEFAULT_CASH_ACCOUNTS;
  const totals = cashTotals(ledger, month, project, filterAccount);
  const projects = [...new Set(ledger.entries.map((e) => e.project))];
  const sortedEntries = [...totals.entries].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const paging = usePagedItems(
    sortedEntries,
    `${month}:${project}:${filterAccount}`
  );

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    if (
      ledger.lockedThroughMonth &&
      date &&
      date.slice(0, 7) <= ledger.lockedThroughMonth
    ) {
      setMessage(
        `Kỳ ${date.slice(0, 7)} đã khóa sổ (khóa đến ${ledger.lockedThroughMonth}). Hãy ghi giao dịch hoặc bút toán điều chỉnh vào kỳ đang mở.`
      );
      return;
    }

    const rawNumeric = Number(amount);
    if (!Number.isFinite(rawNumeric) || rawNumeric <= 0) {
      setMessage('Nhập ngày, dự án, mô tả và số tiền dương hợp lệ.');
      return;
    }

    let settledUsd = rawNumeric;
    let fxRatePerUsd = 1;
    try {
      const converted = convertToUsd({
        amount: rawNumeric,
        currency,
        rates: fxRates,
      });
      settledUsd = converted.amountUsd;
      fxRatePerUsd = converted.ratePerUsd;
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : 'Lỗi quy đổi tỷ giá giao dịch.'
      );
      return;
    }

    const entry: CashEntry = {
      id: crypto.randomUUID(),
      date,
      description: description.trim(),
      project: entryProject.trim(),
      amount: settledUsd,
      type,
      reconciled: false,
      accountId,
      targetAccountId: type === 'transfer' ? targetAccountId : undefined,
      category: type === 'transfer' ? 'transfer' : category,
      ...(currency !== 'USD'
        ? {
            originalAmount: rawNumeric,
            originalCurrency: currency,
            fxRatePerUsd,
          }
        : {}),
    };

    if (
      !entry.description ||
      !entry.project ||
      !isCashLedger({ openingBalance: 0, entries: [entry] })
    ) {
      setMessage(
        type === 'transfer' && targetAccountId === accountId
          ? 'Chuyển khoản nội bộ cần ví nhận khác ví nguồn.'
          : 'Nhập ngày, dự án, mô tả và số tiền dương hợp lệ.'
      );
      return;
    }

    setSubmitting(true);
    try {
      let blockedByLock: string | null = null;
      const ok = await setLedger(
        (prev) => {
          if (
            prev.lockedThroughMonth &&
            date &&
            date.slice(0, 7) <= prev.lockedThroughMonth
          ) {
            blockedByLock = prev.lockedThroughMonth;
            return prev;
          }
          return {
            ...prev,
            entries: [entry, ...prev.entries],
          };
        },
        { optimistic: false }
      );
      if (blockedByLock) {
        setMessage(
          `Kỳ ${date.slice(0, 7)} đã khóa sổ (khóa đến ${blockedByLock}). Hãy ghi giao dịch hoặc bút toán điều chỉnh vào kỳ đang mở.`
        );
        return;
      }
      if (!ok) return;
      setAmount('');
      setDescription('');
      setMessage(
        currency === 'USD'
          ? 'Đã ghi giao dịch vào sổ thu chi.'
          : `Đã ghi giao dịch và quy đổi ${rawNumeric.toLocaleString()} ${currency} → ${money(settledUsd)}.`
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReverseEntry(original: CashEntry) {
    if (submitting) return;
    const today = new Date().toISOString().slice(0, 10);
    const openDate =
      ledger.lockedThroughMonth && today.slice(0, 7) <= ledger.lockedThroughMonth
        ? `${Number(ledger.lockedThroughMonth.slice(0, 4)) + (ledger.lockedThroughMonth.slice(5, 7) === '12' ? 1 : 0)}-${String(((Number(ledger.lockedThroughMonth.slice(5, 7)) % 12) + 1)).padStart(2, '0')}-01`
        : today;

    setSubmitting(true);
    try {
      const reversal = buildReversalEntry(original, openDate);
      if (
        await setLedger(
          (prev) => ({
            ...prev,
            entries: [reversal, ...prev.entries],
          }),
          { optimistic: false }
        )
      ) {
        setMessage(
          `Đã tạo bút toán đảo chiều (Reversal) ngày ${openDate} cho "${original.description}".`
        );
      }
    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message
          : 'Không thể tạo bút toán đảo chiều.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <SectionTitle as="h2" icon="wallet" className="text-xl font-bold">
          Financial Intelligence
        </SectionTitle>
        <p className="mt-1 text-sm text-slate-600">
          Sổ thu chi đa ví &amp; đa tiền tệ quy chuẩn về USD cents · Hỗ trợ khóa
          kỳ kế toán và bút toán đảo chiều (Reversal) chuẩn kiểm toán.
        </p>
      </div>
      <StorageStatus
        error={error}
        ready={storage.ready}
        saving={storage.saving}
        onRetry={storage.retry}
      />
      <p className="text-xs text-slate-500">
        {ledger.entries.length.toLocaleString('vi-VN')} /{' '}
        {MAX_RECORDS.toLocaleString('vi-VN')} giao dịch. Vượt giới hạn sẽ được
        từ chối và giữ nguyên sổ.
      </p>
      {deleted && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-teal-200 p-3 text-xs"
        >
          Đã xóa {deleted.description}.{' '}
          <button
            className="workspace-button"
            onClick={async () => {
              if (
                await setLedger(
                  (prev) => ({
                    ...prev,
                    entries: prev.entries.some((e) => e.id === deleted.id)
                      ? prev.entries
                      : [deleted, ...prev.entries],
                  }),
                  { optimistic: false }
                )
              )
                setDeleted(null);
            }}
          >
            Hoàn tác
          </button>
        </div>
      )}

      {/* 6 Canonical Cash Metrics distinguishing Period vs All-Time */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          ['Số dư đầu kỳ lọc', totals.periodOpeningBalance],
          ['Tiền vào trong bộ lọc', totals.income],
          ['Tiền ra trong bộ lọc', totals.expenses],
          ['Dòng tiền thuần trong bộ lọc', totals.net],
          ['Số dư cuối kỳ lọc', totals.periodClosingBalance],
          ['Tổng số dư tiền (mọi kỳ)', totals.balance],
        ].map(([label, value]) => (
          <div className="enterprise-card rounded-xl p-3.5" key={String(label)}>
            <p className="text-[11px] text-slate-500">{label}</p>
            <p className="mt-1.5 font-bold text-base sm:text-lg mono">
              {money(Number(value))}
            </p>
          </div>
        ))}
      </div>

      {/* Multi-Account Balances Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        {accounts.map((acc) => (
          <div
            key={acc.id}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2"
          >
            <span className="font-medium text-slate-600 truncate">
              {acc.name}
            </span>
            <span className="mono font-bold text-slate-900 shrink-0">
              {money(totals.accountBalances[acc.id] ?? 0)}
            </span>
          </div>
        ))}
      </div>

      <section className="enterprise-card p-5 rounded-2xl space-y-4">
        <SectionTitle as="h3" icon="wallet" className="text-sm font-bold">
          Ghi nhận giao dịch
        </SectionTitle>
        <form
          aria-busy={storage.saving || submitting}
          onSubmit={addEntry}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <label className="workspace-label">
            Ngày
            <input
              required
              type="date"
              className="workspace-input w-full"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="workspace-label">
            Dự án / cửa hàng
            <input
              required
              maxLength={100}
              className="workspace-input w-full"
              value={entryProject}
              onChange={(e) => setEntryProject(e.target.value)}
              placeholder="Shopify US / Affiliate…"
            />
          </label>
          <label className="workspace-label">
            Loại
            <CustomSelect
              className="w-full"
              size="sm"
              ariaLabel="Loại giao dịch"
              value={type}
              onChange={(val) => setType(val as CashEntryType)}
              options={[
                { value: 'income', label: 'Thu tiền' },
                { value: 'expense', label: 'Chi tiền' },
                { value: 'transfer', label: 'Chuyển khoản nội bộ giữa ví' },
                { value: 'refund', label: 'Hoàn tiền khách hàng (Refund)' },
                { value: 'adjustment', label: 'Điều chỉnh tăng (+)' },
              ]}
            />
          </label>
          <label className="workspace-label">
            Số tiền USD
            <input
              required
              type="number"
              min="0.01"
              max="1000000000"
              step="0.01"
              className="workspace-input w-full"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>

          <label className="workspace-label">
            Tiền tệ gốc
            <CustomSelect
              className="w-full"
              size="sm"
              ariaLabel="Tiền tệ giao dịch"
              value={currency}
              onChange={(val) => setCurrency(val as SupportedCurrency)}
              options={SUPPORTED_CURRENCIES.map((c) => ({
                value: c,
                label:
                  c === 'USD'
                    ? 'USD (Ghi trực tiếp)'
                    : `${c} (Quy đổi → USD)`,
              }))}
            />
          </label>

          <label className="workspace-label">
            Ví / Tài khoản nguồn
            <CustomSelect
              className="w-full"
              size="sm"
              ariaLabel="Tài khoản nguồn"
              value={accountId}
              onChange={setAccountId}
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            />
          </label>

          {type === 'transfer' ? (
            <label className="workspace-label">
              Ví / Tài khoản nhận
              <CustomSelect
                className="w-full"
                size="sm"
                ariaLabel="Tài khoản nhận"
                value={targetAccountId}
                onChange={setTargetAccountId}
                options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              />
            </label>
          ) : (
            <label className="workspace-label">
              Danh mục kế toán
              <CustomSelect
                className="w-full"
                size="sm"
                ariaLabel="Danh mục kế toán"
                value={category}
                onChange={(val) => setCategory(val as CashCategory)}
                options={CASH_CATEGORIES.filter((c) => c !== 'transfer').map(
                  (c) => ({
                    value: c,
                    label: CASH_CATEGORY_LABELS[c],
                  })
                )}
              />
            </label>
          )}

          <label className="workspace-label">
            Mô tả
            <input
              required
              maxLength={300}
              className="workspace-input w-full"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Thanh toán đơn hàng, ngân sách quảng cáo, phí phần mềm…"
            />
          </label>

          <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
            <button
              className="workspace-button"
              type="submit"
              disabled={
                !storage.ready ||
                storage.saving ||
                submitting ||
                !!error ||
                ledger.entries.length >= MAX_RECORDS
              }
            >
              Thêm giao dịch
            </button>
          </div>
        </form>
        {message && (
          <p role="status" className="text-xs text-teal-700">
            {message}
          </p>
        )}
      </section>

      <section className="enterprise-card p-5 rounded-2xl space-y-4">
        <div className="flex flex-wrap gap-3 items-end">
          <label className="workspace-label">
            Số dư mở sổ (USD)
            <input
              type="number"
              step="0.01"
              className="workspace-input"
              value={ledger.openingBalance}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v))
                  setLedger((prev) => ({
                    ...prev,
                    openingBalance: Math.round(v * 100) / 100,
                  }));
              }}
            />
          </label>
          <label className="workspace-label">
            Khóa sổ đến hết tháng
            <input
              type="month"
              aria-label="Khóa sổ đến hết tháng"
              disabled={!storage.ready}
              className="workspace-input disabled:opacity-60"
              value={ledger.lockedThroughMonth ?? ''}
              onChange={(e) => {
                const val = e.target.value.trim();
                void setLedger((prev) => ({
                  ...prev,
                  lockedThroughMonth: val || null,
                }));
              }}
            />
          </label>
          <label className="workspace-label">
            Tháng
            <input
              type="month"
              className="workspace-input"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </label>
          <label className="workspace-label">
            Dự án
            <CustomSelect
              size="sm"
              ariaLabel="Lọc theo dự án"
              value={project}
              onChange={setProject}
              options={[
                { value: '', label: 'Tất cả dự án' },
                ...projects.map((p) => ({ value: p, label: p })),
              ]}
            />
          </label>
          <label className="workspace-label">
            Ví lọc
            <CustomSelect
              size="sm"
              ariaLabel="Lọc theo ví"
              value={filterAccount}
              onChange={setFilterAccount}
              options={[
                { value: '', label: 'Tất cả ví' },
                ...accounts.map((a) => ({ value: a.id, label: a.name })),
              ]}
            />
          </label>
          <button
            className="workspace-button"
            onClick={() => {
              setMonth('');
              setProject('');
              setFilterAccount('');
            }}
          >
            Bỏ lọc
          </button>
          <button
            className="workspace-button"
            onClick={() =>
              downloadFile(
                'marpilot-cash-ledger.csv',
                [
                  [
                    'Date',
                    'Account',
                    'TargetAccount',
                    'Category',
                    'Project',
                    'Description',
                    'Type',
                    'Amount_USD',
                    'Original_Amount',
                    'Original_Currency',
                    'Reconciled',
                  ]
                    .map(csvCell)
                    .join(','),
                  ...totals.entries.map((e) =>
                    [
                      e.date,
                      e.accountId ?? 'operating_usd',
                      e.targetAccountId ?? '',
                      e.category ?? 'general',
                      e.project,
                      e.description,
                      e.type,
                      e.amount,
                      e.originalAmount ?? e.amount,
                      e.originalCurrency ?? 'USD',
                      e.reconciled,
                    ]
                      .map(csvCell)
                      .join(',')
                  ),
                ].join('\r\n')
              )
            }
          >
            Xuất CSV
          </button>
        </div>

        <div className="overflow-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500">
                {[
                  'Ngày',
                  'Dự án / mô tả',
                  'Ví / Danh mục',
                  'Thu / chi',
                  'Số tiền',
                  'Đối soát',
                  '',
                ].map((h, i) => (
                  <th className="p-2" key={i}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paging.items.map((e) => {
                const isPeriodLocked = Boolean(
                  ledger.lockedThroughMonth &&
                    e.date.slice(0, 7) <= ledger.lockedThroughMonth
                );
                const mutationGuard = canMutateCashEntry(ledger, e);
                const accName =
                  accounts.find(
                    (a) => a.id === (e.accountId ?? 'operating_usd')
                  )?.name ?? 'Tài khoản Vận hành';

                return (
                  <tr key={e.id} className="border-t border-slate-100">
                    <td className="p-2 whitespace-nowrap">
                      <div>{e.date}</div>
                      {isPeriodLocked && (
                        <span className="text-[10px] font-bold text-amber-700 mono">
                          ĐÃ KHÓA SỔ
                        </span>
                      )}
                    </td>
                    <td className="p-2">
                      <strong>{e.project}</strong>
                      <div className="text-slate-500">{e.description}</div>
                      {e.originalCurrency && e.originalCurrency !== 'USD' && (
                        <div className="text-[10px] text-slate-400 mono">
                          Gốc: {e.originalAmount?.toLocaleString()}{' '}
                          {e.originalCurrency}
                        </div>
                      )}
                    </td>
                    <td className="p-2 text-[11px] text-slate-600">
                      <div>{accName}</div>
                      <div className="text-slate-400">
                        {e.type === 'transfer' && e.targetAccountId
                          ? `→ ${accounts.find((a) => a.id === e.targetAccountId)?.name ?? e.targetAccountId}`
                          : CASH_CATEGORY_LABELS[e.category ?? 'general']}
                      </div>
                    </td>
                    <td className="p-2">{ENTRY_TYPE_LABELS[e.type]}</td>
                    <td
                      className={`p-2 mono ${
                        e.type === 'transfer'
                          ? 'text-indigo-700'
                          : e.type === 'income' || e.type === 'adjustment'
                            ? 'text-teal-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {money(e.amount)}
                    </td>
                    <td className="p-2">
                      <CustomCheckbox
                        ariaLabel={`Đã đối soát ${e.description}`}
                        checked={e.reconciled}
                        disabled={isPeriodLocked && e.reconciled}
                        onChange={() => {
                          if (isPeriodLocked && e.reconciled) {
                            setMessage(
                              'Không thể bỏ đối soát giao dịch trong kỳ đã khóa sổ.'
                            );
                            return;
                          }
                          void setLedger((prev) => ({
                            ...prev,
                            entries: prev.entries.map((x) =>
                              x.id === e.id
                                ? { ...x, reconciled: !x.reconciled }
                                : x
                            ),
                          }));
                        }}
                      />
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {mutationGuard.allowed ? (
                        <button
                          type="button"
                          className="text-rose-700 cursor-pointer"
                          onClick={async () => {
                            let removed: CashEntry | undefined;
                            if (
                              (await setLedger(
                                (prev) => {
                                  removed = prev.entries.find(
                                    (item) => item.id === e.id
                                  );
                                  return {
                                    ...prev,
                                    entries: prev.entries.filter(
                                      (item) => item.id !== e.id
                                    ),
                                  };
                                },
                                { optimistic: false }
                              )) &&
                              removed
                            )
                              setDeleted(removed);
                          }}
                        >
                          Xóa
                        </button>
                      ) : (
                        <button
                          type="button"
                          title={mutationGuard.reason}
                          className="text-indigo-700 font-semibold cursor-pointer"
                          onClick={() => handleReverseEntry(e)}
                        >
                          Đảo chiều
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!totals.entries.length && (
            <p className="text-center p-6 text-sm text-slate-500">
              Chưa có giao dịch trong phạm vi này.
            </p>
          )}
        </div>
        <Pagination {...paging} />
        <p className="text-xs text-slate-500">
          Đây là báo cáo dòng tiền theo cơ sở tiền mặt. Chuyển khoản nội bộ giữa
          các ví không làm tăng thu nhập hoặc chi phí. Giao dịch đã đối soát
          hoặc thuộc kỳ khóa sổ được bảo vệ khỏi xóa trực tiếp và chỉ điều chỉnh
          bằng bút toán đảo chiều (Reversal).
        </p>
      </section>

      {/* Ring-Fenced Trading Risk Sandbox (AUD-04) */}
      <section className="enterprise-card p-5 rounded-2xl space-y-4 border-dashed">
        <div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 mono uppercase">
            SANDBOX ĐỘC LẬP · TÁCH BIỆT HOÀN TOÀN KHỎI SỔ TIỀN DOANH NGHIỆP
          </span>
          <SectionTitle
            as="h3"
            icon="calculator"
            className="font-bold text-sm mt-1.5"
          >
            Sandbox Quản trị Rủi ro Vị thế (Position Sizing Calculator)
          </SectionTitle>
          <p className="text-xs text-slate-500 mt-1">
            Công cụ tính khối lượng vị thế độc lập, có tính phí hai chiều, trượt
            giá (slippage), phí giữ lệnh (funding) và tỷ lệ R:R. Không kết nối
            sàn giao dịch và không ảnh hưởng số dư tiền mặt vận hành TMĐT.
          </p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: 'Vốn USD',
              value: capital,
              set: setCapital,
              max: 1000000000,
            },
            { label: 'Rủi ro % vốn', value: risk, set: setRisk, max: 100 },
            {
              label: 'Giá vào',
              value: entryPrice,
              set: setEntryPrice,
              max: 1000000000,
            },
            { label: 'Giá dừng', value: stop, set: setStop, max: 1000000000 },
            {
              label: 'Giá chốt lời (TP)',
              value: takeProfit,
              set: setTakeProfit,
              max: 1000000000,
            },
            { label: 'Phí mỗi chiều %', value: fee, set: setFee, max: 100 },
            {
              label: 'Trượt giá dự phòng %',
              value: slippagePct,
              set: setSlippagePct,
              max: 50,
            },
            {
              label: 'Phí Funding %',
              value: fundingPct,
              set: setFundingPct,
              max: 50,
            },
          ].map((f) => (
            <label className="workspace-label" key={f.label}>
              {f.label}
              <input
                className="workspace-input w-full"
                type="number"
                min={0}
                max={f.max}
                step="any"
                value={f.value}
                onChange={(e) =>
                  f.set(
                    Math.min(f.max, Math.max(0, Number(e.target.value) || 0))
                  )
                }
              />
            </label>
          ))}
        </div>
        <p className="text-sm font-semibold text-teal-700">
          {sizing
            ? `${sizing.units.toFixed(4)} đơn vị · Giá trị ${money(sizing.notional)} (${sizing.exposurePct.toFixed(1)}% vốn) · Rủi ro dự tính ${money(sizing.maxLoss)}${sizing.rewardRiskRatio !== null && sizing.expectedProfit !== null ? ` · Lãi mục tiêu ${money(sizing.expectedProfit)} (R:R ${sizing.rewardRiskRatio.toFixed(2)}:1)` : ''}`
            : 'Cần vốn và giá dương, điểm dừng khác giá vào.'}
        </p>
      </section>
    </div>
  );
}
