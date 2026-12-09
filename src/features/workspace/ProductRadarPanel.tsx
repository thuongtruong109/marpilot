'use client';

import { useEffect, useMemo, useState } from 'react';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { CustomSelect } from '@/components/ui/CustomControls';
import {
  CHANNEL_POLICY_GUARDRAILS,
  computeRadarQuickScenario,
  DATA_READING_DISCLAIMER,
  normalizeProductUrl,
  type ProductRadarItem,
  type RadarStatus,
} from '@/domain/research/product-radar';
import type { RegionCode } from '@/types/mmo';

const RADAR_STORAGE_KEY = 'marpilot_product_radar_v1';

const STATUS_LABELS: Record<RadarStatus, string> = {
  pending: 'Chờ thẩm định',
  researching: 'Đang thẩm định',
  go: 'GO · Thử nghiệm',
  no_go: 'NO-GO · Loại',
};

export function ProductRadarPanel() {
  const [items, setItems] = useState<ProductRadarItem[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [marketInput, setMarketInput] = useState<RegionCode>('US');
  const [variantInput, setVariantInput] = useState('');
  const [urlError, setUrlError] = useState('');

  // Quick CPA ceiling & Go/No-Go simulator state
  const [simPrice, setSimPrice] = useState(29.99);
  const [simCogs, setSimCogs] = useState(7.5);
  const [simShip, setSimShip] = useState(5.2);
  const [simPlatformPct, setSimPlatformPct] = useState(15);
  const [simDutyPct, setSimDutyPct] = useState(12);
  const [simReturnPct, setSimReturnPct] = useState(5);
  const [simTargetMargin, setSimTargetMargin] = useState(20);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RADAR_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setItems(parsed as ProductRadarItem[]);
      }
    } catch {
      // ignore corrupt local state
    }
  }, []);

  function persist(next: ProductRadarItem[]) {
    setItems(next);
    try {
      localStorage.setItem(RADAR_STORAGE_KEY, JSON.stringify(next.slice(0, 100)));
    } catch {
      // ignore storage quota errors
    }
  }

  function handleAddLink(e: React.FormEvent) {
    e.preventDefault();
    setUrlError('');
    try {
      const norm = normalizeProductUrl(urlInput);
      const nextItem: ProductRadarItem = {
        id: `rad_${crypto.randomUUID()}`,
        url: urlInput.trim(),
        canonicalUrl: norm.canonicalUrl,
        platform: norm.platform,
        productId: norm.productId,
        market: marketInput || norm.inferredMarket,
        variantNote: variantInput.trim() || 'Biến thể mặc định trên listing',
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      persist([nextItem, ...items]);
      setUrlInput('');
      setVariantInput('');
    } catch (err) {
      setUrlError(
        err instanceof Error ? err.message : 'URL sản phẩm không hợp lệ.'
      );
    }
  }

  function updateStatus(id: string, status: RadarStatus) {
    persist(items.map((item) => (item.id === id ? { ...item, status } : item)));
  }

  function removeItem(id: string) {
    persist(items.filter((item) => item.id !== id));
  }

  const scenario = useMemo(
    () =>
      computeRadarQuickScenario({
        price: simPrice,
        cogs: simCogs,
        shipping: simShip,
        platformFeePct: simPlatformPct,
        dutyPct: simDutyPct,
        returnPct: simReturnPct,
        targetNetMarginPct: simTargetMargin,
      }),
    [
      simPrice,
      simCogs,
      simShip,
      simPlatformPct,
      simDutyPct,
      simReturnPct,
      simTargetMargin,
    ]
  );

  return (
    <section
      data-testid="product-radar-panel"
      className="enterprise-card rounded-2xl p-5 space-y-5 text-xs"
    >
      <div>
        <span className="text-[11px] font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 mono">
          PRODUCT RADAR · URL INTAKE &amp; CHANNEL GUARDRAILS
        </span>
        <SectionTitle
          as="h3"
          icon="radar"
          className="text-base font-bold text-slate-900 mt-1.5"
        >
          Hàng chờ Thẩm định Link Sản phẩm &amp; CPA Trần (Go / No-Go)
        </SectionTitle>
        <p className="text-slate-600 mt-1">
          Dán URL Amazon, AliExpress, eBay hoặc Shopify — hệ thống tự rút gọn
          tham số theo dõi về link chuẩn (VD: <code>amazon.com/dp/ASIN</code>),
          tính CPA trần và đối chiếu quy tắc chính sách sàn.
        </p>
      </div>

      {/* URL Intake Form */}
      <form
        onSubmit={handleAddLink}
        className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
      >
        <label className="workspace-label md:col-span-6">
          Link sản phẩm công khai (Amazon / AliExpress / eBay / Shopify)
          <input
            required
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://www.amazon.com/.../dp/B0FDGDK8M8/..."
            className="workspace-input w-full"
          />
        </label>
        <label className="workspace-label md:col-span-2">
          Thị trường đích
          <CustomSelect
            size="sm"
            className="w-full"
            ariaLabel="Thị trường đích Radar"
            value={marketInput}
            onChange={(v) => setMarketInput(v as RegionCode)}
            options={[
              { value: 'US', label: 'Hoa Kỳ (US)' },
              { value: 'UK', label: 'Anh (UK)' },
              { value: 'EU', label: 'Châu Âu (EU)' },
              { value: 'CA', label: 'Canada (CA)' },
              { value: 'AU', label: 'Úc (AU)' },
            ]}
          />
        </label>
        <label className="workspace-label md:col-span-2">
          Biến thể / Ghi chú
          <input
            type="text"
            value={variantInput}
            onChange={(e) => setVariantInput(e.target.value)}
            placeholder="Size M / Màu đen…"
            className="workspace-input w-full"
          />
        </label>
        <div className="md:col-span-2">
          <button type="submit" className="workspace-button w-full">
            + Lưu vào Radar
          </button>
        </div>
        {urlError && (
          <p role="alert" className="md:col-span-12 text-rose-700 font-semibold">
            {urlError}
          </p>
        )}
      </form>

      {/* Saved Product Links Table */}
      {items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] text-slate-500 uppercase mono">
                <th className="py-2 pr-3">Link chuẩn hóa</th>
                <th className="py-2 pr-3">Sàn / Mã</th>
                <th className="py-2 pr-3">Thị trường</th>
                <th className="py-2 pr-3">Biến thể</th>
                <th className="py-2 pr-3">Trạng thái</th>
                <th className="py-2 text-right">Xóa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="py-2 pr-3 max-w-[260px] truncate">
                    <a
                      href={item.canonicalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-teal-700 hover:underline font-medium"
                    >
                      {item.canonicalUrl}
                    </a>
                  </td>
                  <td className="py-2 pr-3 mono">
                    <span className="uppercase font-bold">{item.platform}</span>
                    {item.productId ? ` · ${item.productId}` : ''}
                  </td>
                  <td className="py-2 pr-3 mono font-bold">{item.market}</td>
                  <td className="py-2 pr-3 text-slate-600">{item.variantNote}</td>
                  <td className="py-2 pr-3">
                    <CustomSelect
                      size="sm"
                      ariaLabel={`Trạng thái ${item.canonicalUrl}`}
                      value={item.status}
                      onChange={(v) => updateStatus(item.id, v as RadarStatus)}
                      options={Object.entries(STATUS_LABELS).map(([k, l]) => ({
                        value: k,
                        label: l,
                      }))}
                    />
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="text-rose-700 hover:underline font-semibold cursor-pointer"
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Instant CPA Ceiling & Go/No-Go Calculator */}
      <div className="rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-slate-900">
            Mô phỏng nhanh CPA Trần &amp; Điều kiện Go / No-Go (theo giả định
            bạn nhập)
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold mono uppercase ${
              scenario.goNoGo === 'go'
                ? 'bg-emerald-100 text-emerald-800'
                : scenario.goNoGo === 'caution'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-rose-100 text-rose-800'
            }`}
          >
            {scenario.goNoGo === 'go'
              ? 'GO · ĐẠT NGƯỠNG THỬ'
              : scenario.goNoGo === 'caution'
                ? 'THẬN TRỌNG'
                : 'NO-GO'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          <label className="workspace-label">
            Giá bán ($)
            <input
              type="number"
              step="0.5"
              min={1}
              value={simPrice}
              onChange={(e) => setSimPrice(Number(e.target.value) || 0)}
              className="workspace-input w-full"
            />
          </label>
          <label className="workspace-label">
            COGS ($)
            <input
              type="number"
              step="0.5"
              min={0}
              value={simCogs}
              onChange={(e) => setSimCogs(Number(e.target.value) || 0)}
              className="workspace-input w-full"
            />
          </label>
          <label className="workspace-label">
            Ship/3PL ($)
            <input
              type="number"
              step="0.5"
              min={0}
              value={simShip}
              onChange={(e) => setSimShip(Number(e.target.value) || 0)}
              className="workspace-input w-full"
            />
          </label>
          <label className="workspace-label">
            Phí sàn (%)
            <input
              type="number"
              step="0.5"
              min={0}
              max={50}
              value={simPlatformPct}
              onChange={(e) => setSimPlatformPct(Number(e.target.value) || 0)}
              className="workspace-input w-full"
            />
          </label>
          <label className="workspace-label">
            Thuế NK (%)
            <input
              type="number"
              step="0.5"
              min={0}
              max={100}
              value={simDutyPct}
              onChange={(e) => setSimDutyPct(Number(e.target.value) || 0)}
              className="workspace-input w-full"
            />
          </label>
          <label className="workspace-label">
            Hoàn (%)
            <input
              type="number"
              step="0.5"
              min={0}
              max={50}
              value={simReturnPct}
              onChange={(e) => setSimReturnPct(Number(e.target.value) || 0)}
              className="workspace-input w-full"
            />
          </label>
          <label className="workspace-label">
            Lãi ròng mục tiêu (%)
            <input
              type="number"
              step="1"
              min={0}
              max={60}
              value={simTargetMargin}
              onChange={(e) => setSimTargetMargin(Number(e.target.value) || 0)}
              className="workspace-input w-full"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mono">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
            <div className="text-[10px] text-slate-500 font-sans">
              CPA hòa vốn (Break-even)
            </div>
            <div className="text-base font-extrabold text-slate-900">
              ${scenario.breakEvenCpaUsd.toFixed(2)}
            </div>
          </div>
          <div className="rounded-lg bg-teal-50 border border-teal-200 p-2.5">
            <div className="text-[10px] text-teal-800 font-sans">
              CPA trần đạt lãi {simTargetMargin}%
            </div>
            <div className="text-base font-extrabold text-teal-900">
              ${scenario.targetMaxCpaUsd.toFixed(2)}
            </div>
          </div>
          <div className="rounded-lg bg-indigo-50 border border-indigo-200 p-2.5">
            <div className="text-[10px] text-indigo-800 font-sans">
              ROAS hòa vốn
            </div>
            <div className="text-base font-extrabold text-indigo-900">
              {scenario.breakEvenRoas ? `${scenario.breakEvenRoas}x` : 'N/A'}
            </div>
          </div>
        </div>
        <p className="text-slate-600">{scenario.reason}</p>
      </div>

      {/* Channel Policy Guardrails */}
      <div className="space-y-2">
        <div className="font-bold text-slate-900">
          Rào cản Chính sách Sàn (Channel Policy Guardrails)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {CHANNEL_POLICY_GUARDRAILS.map((g) => (
            <div
              key={g.id}
              className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-amber-950">
                  {g.platform} ({g.region})
                </strong>
                <span className="mono text-[10px] text-amber-800">
                  {g.verifiedAt}
                </span>
              </div>
              <p className="text-slate-700 leading-relaxed">{g.rule}</p>
              <p className="text-amber-900 font-medium leading-relaxed">
                Hành động: {g.actionRequired}
              </p>
              <a
                href={g.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-[11px] text-teal-700 hover:underline font-semibold"
              >
                Nguồn chính sách chính thức →
              </a>
            </div>
          ))}
        </div>
      </div>

      <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-2">
        {DATA_READING_DISCLAIMER}
      </p>
    </section>
  );
}
