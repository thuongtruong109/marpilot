'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useState } from 'react';
import { CustomCheckbox, CustomSelect } from '@/components/ui/CustomControls';
import { StorageStatus } from './StorageStatus';
import { MAX_RECORDS } from '@/lib/validation';
import { Pagination, usePagedItems } from '@/components/ui/Pagination';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import {
  cashTotals,
  isCashLedger,
  positionSize,
  type CashLedger,
  type CashEntry,
} from '@/lib/finance';
import { csvCell } from '@/lib/csv';
import { downloadFile } from '@/lib/workspace-storage';

const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export function FinanceWorkspace() {
  const [ledger, setLedger, error, storage] = useLocalWorkspace<CashLedger>(
    'marpilot_ledger_v1',
    { openingBalance: 0, entries: [] },
    isCashLedger
  );
  const [month, setMonth] = useState('');
  const [project, setProject] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [entryProject, setEntryProject] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('income');
  const [message, setMessage] = useState('');
  const [deleted, setDeleted] = useState<CashEntry | null>(null);
  const [capital, setCapital] = useState(10000);
  const [risk, setRisk] = useState(1);
  const [entryPrice, setEntryPrice] = useState(100);
  const [stop, setStop] = useState(95);
  const [fee, setFee] = useState(0.1);
  const sizing = positionSize(capital, risk, entryPrice, stop, fee);
  const totals = cashTotals(ledger, month, project);
  const projects = [...new Set(ledger.entries.map((e) => e.project))];
  const sortedEntries = [...totals.entries].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const paging = usePagedItems(sortedEntries, `${month}:${project}`);
  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    const entry: CashEntry = {
      id: crypto.randomUUID(),
      date,
      description: description.trim(),
      project: entryProject.trim(),
      amount: Number(amount),
      type,
      reconciled: false,
    };
    if (
      !entry.description ||
      !entry.project ||
      !isCashLedger({ openingBalance: 0, entries: [entry] })
    ) {
      setMessage('Nhập ngày, dự án, mô tả và số tiền dương hợp lệ.');
      return;
    }
    if (
      !(await setLedger(
        (prev) => ({
          ...prev,
          entries: [entry, ...prev.entries],
        }),
        { optimistic: false }
      ))
    )
      return;
    setAmount('');
    setDescription('');
    setMessage('Đã ghi giao dịch vào sổ thu chi.');
  }
  return (
    <div className="space-y-5">
      <div>
        <SectionTitle as="h2" icon="wallet" className="text-xl font-bold">
          Financial Intelligence
        </SectionTitle>
        <p className="mt-1 text-sm text-slate-600">
          Sổ thu chi theo dự án · USD · Người dùng nhập. Dữ liệu lưu trong trình
          duyệt này; xuất sao lưu ở Data & AI.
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ['Tổng số dư tiền (mọi kỳ)', totals.balance],
          ['Tiền vào trong bộ lọc', totals.income],
          ['Tiền ra trong bộ lọc', totals.expenses],
          ['Dòng tiền thuần trong bộ lọc', totals.net],
        ].map(([label, value]) => (
          <div className="enterprise-card rounded-xl p-4" key={label}>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-2 font-bold text-lg mono">
              {money(Number(value))}
            </p>
          </div>
        ))}
      </div>
      <section className="enterprise-card p-5 rounded-2xl space-y-4">
        <SectionTitle as="h3" icon="wallet" className="text-sm font-bold">
          Ghi nhận giao dịch
        </SectionTitle>
        <form
          aria-busy={storage.saving}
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
              onChange={(val) => setType(val as typeof type)}
              options={[
                { value: 'income', label: 'Thu tiền' },
                { value: 'expense', label: 'Chi tiền' },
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
          <label className="workspace-label sm:col-span-2 lg:col-span-3">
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
          <button
            className="workspace-button self-end"
            type="submit"
            disabled={
              !storage.ready ||
              storage.saving ||
              !!error ||
              ledger.entries.length >= MAX_RECORDS
            }
          >
            Thêm giao dịch
          </button>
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
                  setLedger((prev) => ({ ...prev, openingBalance: v }));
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
          <button
            className="workspace-button"
            onClick={() => {
              setMonth('');
              setProject('');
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
                    'Project',
                    'Description',
                    'Type',
                    'Amount_USD',
                    'Reconciled',
                  ]
                    .map(csvCell)
                    .join(','),
                  ...totals.entries.map((e) =>
                    [
                      e.date,
                      e.project,
                      e.description,
                      e.type,
                      e.amount,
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
              {paging.items.map((e) => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="p-2 whitespace-nowrap">{e.date}</td>
                  <td className="p-2">
                    <strong>{e.project}</strong>
                    <div className="text-slate-500">{e.description}</div>
                  </td>
                  <td className="p-2">{e.type === 'income' ? 'Thu' : 'Chi'}</td>
                  <td
                    className={`p-2 mono ${e.type === 'income' ? 'text-teal-700' : 'text-rose-700'}`}
                  >
                    {money(e.amount)}
                  </td>
                  <td className="p-2">
                    <CustomCheckbox
                      ariaLabel={`Đã đối soát ${e.description}`}
                      checked={e.reconciled}
                      onChange={() =>
                        setLedger((prev) => ({
                          ...prev,
                          entries: prev.entries.map((x) =>
                            x.id === e.id
                              ? { ...x, reconciled: !x.reconciled }
                              : x
                          ),
                        }))
                      }
                    />
                  </td>
                  <td className="p-2">
                    <button
                      type="button"
                      className="text-rose-700"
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
                  </td>
                </tr>
              ))}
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
          Đây là báo cáo dòng tiền theo cơ sở tiền mặt. Chưa phải báo cáo lãi lỗ
          dồn tích; không cộng doanh thu đơn hàng với payout để tránh ghi nhận
          trùng.
        </p>
      </section>
      <section className="enterprise-card p-5 rounded-2xl space-y-4">
        <SectionTitle as="h3" icon="wallet" className="font-bold text-sm">
          Quản trị vốn · Mô phỏng khối lượng vị thế
        </SectionTitle>
        <p className="text-xs text-slate-500">
          Tính rủi ro theo điểm dừng và phí hai chiều, giới hạn giá trị vị thế
          bằng vốn hiện có. Chưa tính gap hoặc trượt giá; không đặt lệnh.
        </p>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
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
            { label: 'Phí mỗi chiều %', value: fee, set: setFee, max: 100 },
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
            ? `${sizing.units.toFixed(4)} đơn vị · Giá trị ${money(sizing.notional)} · Rủi ro dự tính ${money(sizing.maxLoss)}`
            : 'Cần vốn và giá dương, điểm dừng khác giá vào.'}
        </p>
      </section>
    </div>
  );
}
