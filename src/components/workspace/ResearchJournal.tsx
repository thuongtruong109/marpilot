'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { CustomSelect } from '@/components/ui/CustomControls';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import {
  isResearch,
  publicSourceUrl,
  type ResearchRecord,
} from '@/lib/research';

export function ResearchJournal({
  skuId,
  region,
  retailPrice,
  dutyPct,
}: {
  skuId: string;
  region: string;
  retailPrice: number;
  dutyPct: number;
}) {
  const [records, setRecords, error] = useLocalWorkspace<ResearchRecord[]>(
    'marpilot_research_v1',
    [],
    isResearch
  );
  const [kind, setKind] = useState<'supplier' | 'competitor'>('supplier');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [price, setPrice] = useState('');
  const [shipping, setShipping] = useState('0');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const list = records.filter((r) => r.skuId === skuId && r.region === region);
  const money = (n: number) => `$${n.toFixed(2)}`;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const source = publicSourceUrl(url.trim());
    const record: ResearchRecord = {
      id: crypto.randomUUID(),
      skuId,
      region,
      kind,
      name: name.trim(),
      url: source ?? '',
      price: Number(price),
      shipping: Number(shipping),
      note: note.trim(),
      collectedAt: new Date().toISOString(),
    };
    if (
      !record.name ||
      price === '' ||
      source === null ||
      !isResearch([record])
    ) {
      setMessage('Kiểm tra tên, giá không âm và URL http(s) hợp lệ.');
      return;
    }
    if (!(await setRecords((prev) => [record, ...prev]))) return;
    setName('');
    setUrl('');
    setPrice('');
    setNote('');
    setMessage('Đã lưu bản ghi nghiên cứu do người dùng cung cấp.');
  }
  return (
    <details className="group rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">
      <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-bold text-slate-900 uppercase tracking-wide [&::-webkit-details-marker]:hidden">
        <SectionTitle as="span" icon="truck">
          Nguồn hàng & đối thủ · {list.length} bản ghi
        </SectionTitle>
        <ChevronDown className="w-4 h-4 text-slate-400 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-slate-500">
          Gắn báo giá và khảo sát đối thủ với sản phẩm tại {region}. Dữ liệu
          nhập tay, chưa được thu thập hoặc kiểm chứng tự động.
        </p>
        {error && (
          <p role="alert" className="text-xs text-rose-700">
            {error}
          </p>
        )}
        <form onSubmit={save} className="space-y-2">
          <CustomSelect
            ariaLabel="Loại bản ghi nghiên cứu"
            className="w-full"
            size="sm"
            value={kind}
            onChange={(val) => setKind(val as typeof kind)}
            options={[
              { value: 'supplier', label: 'Báo giá nhà cung cấp' },
              { value: 'competitor', label: 'Giá bán đối thủ' },
            ]}
          />
          <input
            aria-label="Tên nhà cung cấp hoặc đối thủ"
            required
            maxLength={150}
            className="workspace-input w-full"
            placeholder="Tên nhà cung cấp / đối thủ"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            aria-label="URL nguồn nghiên cứu"
            type="url"
            maxLength={2000}
            className="workspace-input w-full"
            placeholder="https://… (nguồn đối chiếu)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="workspace-label">
              Giá sản phẩm USD
              <input
                required
                className="workspace-input w-full"
                type="number"
                min={0}
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
            <label className="workspace-label">
              Vận chuyển / đơn USD
              <input
                className="workspace-input w-full"
                type="number"
                min={0}
                step="0.01"
                value={shipping}
                onChange={(e) => setShipping(e.target.value)}
              />
            </label>
          </div>
          <textarea
            aria-label="Ghi chú nguồn nghiên cứu"
            maxLength={2000}
            className="workspace-input w-full"
            placeholder="MOQ, lead time, điều kiện giá, ngày báo giá, điều kiện khuyến mãi…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button className="workspace-button" type="submit">
            Lưu bản ghi
          </button>
        </form>
        {message && (
          <p role="status" className="text-xs text-teal-700">
            {message}
          </p>
        )}
        {list.map((r) => (
          <article
            key={r.id}
            className="rounded-xl border border-slate-200 p-3 text-xs space-y-1"
          >
            <div className="flex justify-between gap-2">
              <strong>{r.name}</strong>
              <button
                className="text-rose-700"
                onClick={() =>
                  setRecords((prev) => prev.filter((x) => x.id !== r.id))
                }
              >
                Xóa
              </button>
            </div>
            <p className="text-slate-500">
              {r.kind === 'supplier' ? 'Nhà cung cấp' : 'Đối thủ'} · Người dùng
              nhập · {r.collectedAt.slice(0, 10)}
            </p>
            <p>
              Giá {money(r.price)} + ship {money(r.shipping)}
            </p>
            <p className="font-semibold text-teal-700">
              {r.kind === 'supplier'
                ? `Giá vốn về kho giả định ${money(r.price * (1 + dutyPct / 100) + r.shipping)} (thuế NK ${dutyPct}%; chưa gồm phí khác)`
                : `Giá giao ${money(r.price + r.shipping)}; chênh giá niêm yết ${money(retailPrice - r.price)} so với bạn`}
            </p>
            {r.note && (
              <p className="text-slate-600 whitespace-pre-wrap">{r.note}</p>
            )}
            {r.url && (
              <a
                className="text-teal-700 underline break-all"
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Mở nguồn ↗
              </a>
            )}
          </article>
        ))}
      </div>
    </details>
  );
}
