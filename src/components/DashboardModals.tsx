'use client';
import { AiAccessPanel } from './workspace/AiAccessPanel';
import { unitEconomics } from '@/lib/economics';

import { useEffect, useState } from 'react';
import { Moon, Play, Settings, Sun, Zap } from 'lucide-react';
import { CompetitionBadge } from '@/components/ui/CompetitionBadge';
import {
  CustomSelect,
  CustomSlider,
  SegmentedControl,
} from '@/components/ui/CustomControls';
import { getEffectiveSkuMetrics, getSkuScore } from '@/lib/calculations';
import type {
  PriceTier,
  QuarterCode,
  RegionCode,
  SkuItem,
  TimeMode,
} from '@/types/mmo';

/* ========================================================= */
/* MODAL 1: RE-ANALYZE LIVE ENGINE                           */
/* ========================================================= */
interface ReanalyzeModalProps {
  open: boolean;
  initialFocus: string;
  running: boolean;
  progressPct: number;
  stepLabel: string;
  logs: string[];
  onClose: () => void;
  onStart: (mode: 'instant' | 'ai' | 'csv', focus: string) => void;
}

export function ReanalyzeModal({
  open,
  initialFocus,
  running,
  progressPct,
  stepLabel,
  logs,
  onClose,
  onStart,
}: ReanalyzeModalProps) {
  const [mode, setMode] = useState<'instant' | 'ai' | 'csv'>('instant');
  const [focus, setFocus] = useState(initialFocus);

  useEffect(() => {
    if (open) setFocus(initialFocus);
  }, [open, initialFocus]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reanalyze-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !running) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
          <div>
            <span className="text-[11px] font-bold text-teal-700 mono uppercase">
              LIVE REFRESH ENGINE
            </span>
            <h3
              id="reanalyze-title"
              className="text-base sm:text-lg font-bold text-slate-900 mt-0.5"
            >
              Phân tích lại &amp; Cập nhật Dữ liệu Mới nhất
            </h3>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg text-lg font-bold leading-none cursor-pointer"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <span className="block font-semibold text-slate-700 mb-1">
              Chế độ lấy dữ liệu &amp; phân tích
            </span>
            <CustomSelect
              value={mode}
              size="sm"
              className="w-full"
              ariaLabel="Chế độ lấy dữ liệu và phân tích"
              onChange={(val) => setMode(val as 'instant' | 'ai' | 'csv')}
              options={[
                {
                  value: 'instant',
                  label:
                    '1. Đồng bộ Tỷ giá FX Trực tuyến + Tái chấm điểm 15 ngành (Tức thì)',
                },
                {
                  value: 'ai',
                  label:
                    '2. Gọi AI Engine phía Máy chủ lấy SKU & Insight mới + Cập nhật FX',
                },
                {
                  value: 'csv',
                  label:
                    '3. Nạp tệp CSV mới (Kalodata / FastMoss / Helium 10 / Ads) & Phân tích lại',
                },
              ]}
            />
          </div>

          <div>
            <label
              htmlFor="reanalyze-focus"
              className="block font-semibold text-slate-700 mb-1"
            >
              Ngách / Từ khóa trọng tâm cần đào sâu (tùy chọn)
            </label>
            <input
              type="text"
              id="reanalyze-focus"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="VD: Quà tặng thú cưng Q4, Phụ kiện cà phê pour-over, Đồ lưu trữ bếp..."
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
            />
          </div>

          {(running || logs.length > 0) && (
            <div className="rounded-xl bg-slate-900 text-slate-100 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-teal-300 mono">
                  {stepLabel}
                </span>
                <span className="mono font-bold">{progressPct}%</span>
              </div>
              <div className="w-full h-2 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-400 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <ul className="space-y-1 text-[11px] text-slate-300 mono">
                {logs.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => onStart(mode, focus)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60 transition cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" /> Bắt đầu Phân tích lại
          </button>
        </div>
      </div>
    </div>
  );
}

/* ========================================================= */
/* MODAL 2: PRICE TIER MANAGER                               */
/* ========================================================= */
interface PriceTierModalProps {
  open: boolean;
  priceTiers: PriceTier[];
  onClose: () => void;
  onUpdateTier: (
    index: number,
    field: keyof PriceTier,
    value: string | number
  ) => void;
  onDeleteTier: (index: number) => void;
  onAddTier: (tier: Omit<PriceTier, 'id'>) => void;
  onResetTiers: () => void;
  onSaveAndClose: () => void;
}

export function PriceTierModal({
  open,
  priceTiers,
  onClose,
  onUpdateTier,
  onDeleteTier,
  onAddTier,
  onResetTiers,
  onSaveAndClose,
}: PriceTierModalProps) {
  const [newPrice, setNewPrice] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newCogs, setNewCogs] = useState('18');
  const [newFulfill, setNewFulfill] = useState('9.50');

  if (!open) return null;

  function handleAdd() {
    const p = parseFloat(newPrice);
    if (!p || p < 5) return;
    onAddTier({
      price: Number(p.toFixed(2)),
      label: newLabel.trim() || `Tệp $${p.toFixed(2)}`,
      cogsPct: parseFloat(newCogs) || 18,
      fulfill: parseFloat(newFulfill) || 9.5,
      adsPct: p >= 100 ? 13 : 16,
    });
    setNewPrice('');
    setNewLabel('');
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tier-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
          <div>
            <span className="text-[11px] font-bold text-teal-700 mono uppercase">
              CUSTOMER SEGMENT PRICING ENGINE
            </span>
            <h3
              id="tier-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 mt-0.5"
            >
              Quản lý &amp; Tùy chỉnh Mức giá theo Tệp Khách hàng
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mặc định: $19.99, $49.99, $79.99, $99.99, $119.99, $149.99+ — Bạn
              có thể chỉnh sửa trực tiếp hoặc thêm mức giá lớn hơn nữa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg text-lg font-bold leading-none cursor-pointer"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500 uppercase mono">
                <th className="py-2 pr-2">Giá bán ($)</th>
                <th className="py-2 pr-2">Tên tệp khách hàng</th>
                <th className="py-2 pr-2">COGS (%)</th>
                <th className="py-2 pr-2">Ship / 3PL ($)</th>
                <th className="py-2 pr-2">Ads (%)</th>
                <th className="py-2 text-right">Xóa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {priceTiers.map((t, idx) => (
                <tr key={t.id}>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      value={t.price}
                      step={0.01}
                      min={5}
                      onChange={(e) =>
                        onUpdateTier(
                          idx,
                          'price',
                          parseFloat(e.target.value) || 0
                        )
                      }
                      className="w-24 border border-slate-300 rounded-lg px-2 py-1 mono font-bold"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="text"
                      value={t.label}
                      onChange={(e) =>
                        onUpdateTier(idx, 'label', e.target.value)
                      }
                      className="w-full min-w-[140px] border border-slate-300 rounded-lg px-2 py-1"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      value={t.cogsPct}
                      min={5}
                      max={60}
                      onChange={(e) =>
                        onUpdateTier(
                          idx,
                          'cogsPct',
                          parseFloat(e.target.value) || 0
                        )
                      }
                      className="w-16 border border-slate-300 rounded-lg px-2 py-1 mono"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      value={t.fulfill}
                      step={0.5}
                      min={0}
                      onChange={(e) =>
                        onUpdateTier(
                          idx,
                          'fulfill',
                          parseFloat(e.target.value) || 0
                        )
                      }
                      className="w-20 border border-slate-300 rounded-lg px-2 py-1 mono"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      value={t.adsPct}
                      min={0}
                      max={45}
                      onChange={(e) =>
                        onUpdateTier(
                          idx,
                          'adsPct',
                          parseFloat(e.target.value) || 0
                        )
                      }
                      className="w-16 border border-slate-300 rounded-lg px-2 py-1 mono"
                    />
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      disabled={priceTiers.length <= 2}
                      onClick={() => onDeleteTier(idx)}
                      className="text-rose-600 hover:text-rose-800 disabled:opacity-40 font-bold px-2 py-1 rounded hover:bg-rose-50 cursor-pointer"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="text-xs font-bold text-slate-900">
            Thêm mức giá mới (VD: $179.99, $199.99, $249.99 cho gói VIP / B2B):
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
            <div>
              <label
                htmlFor="new-tier-price"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Giá ($)
              </label>
              <input
                type="number"
                id="new-tier-price"
                placeholder="199.99"
                min={5}
                step={0.01}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div className="col-span-2">
              <label
                htmlFor="new-tier-label"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Tệp khách hàng
              </label>
              <input
                type="text"
                id="new-tier-label"
                placeholder="VD: Super VIP / B2B Combo"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5"
              />
            </div>
            <div>
              <label
                htmlFor="new-tier-cogs"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                COGS %
              </label>
              <input
                type="number"
                id="new-tier-cogs"
                min={5}
                max={60}
                value={newCogs}
                onChange={(e) => setNewCogs(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="new-tier-fulfill"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Ship ($)
              </label>
              <input
                type="number"
                id="new-tier-fulfill"
                min={0}
                step={0.5}
                value={newFulfill}
                onChange={(e) => setNewFulfill(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleAdd}
                className="w-full py-1.5 px-3 rounded-lg text-xs font-bold bg-teal-700 text-white hover:bg-teal-800 transition cursor-pointer"
              >
                + Thêm giá
              </button>
            </div>
          </div>
        </div>

        {/* AI Default Niche Focus */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
          <label
            htmlFor="price-modal-ai-focus"
            className="block font-bold text-slate-800 mb-1"
          >
            Ngách mặc định khi AI Research
          </label>
          <input
            id="price-modal-ai-focus"
            type="text"
            defaultValue={
              typeof window !== 'undefined'
                ? localStorage.getItem('mmo_ai_default_focus') ||
                  'Đồ gia dụng thông minh <1kg'
                : 'Đồ gia dụng thông minh <1kg'
            }
            onChange={(e) => {
              try {
                localStorage.setItem('mmo_ai_default_focus', e.target.value);
              } catch {
                // ignore
              }
            }}
            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onResetTiers}
            className="text-xs font-semibold text-slate-600 hover:text-rose-700 transition cursor-pointer"
          >
            Khôi phục 6 mức giá mặc định
          </button>
          <button
            type="button"
            onClick={onSaveAndClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-teal-700 transition cursor-pointer"
          >
            Áp dụng &amp; Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

/* ========================================================= */
/* MODAL 3: UNIT ECONOMICS P&L + MULTI-TIER + AI HOOKS       */
/* ========================================================= */
interface UnitEconomicsModalProps {
  sku: SkuItem | null;
  region: RegionCode;
  priceTiers: PriceTier[];
  activeTier: PriceTier | null;
  onClose: () => void;
}

export function UnitEconomicsModal({
  sku,
  region,
  priceTiers,
  activeTier,
  onClose,
}: UnitEconomicsModalProps) {
  const [price, setPrice] = useState(29.99);
  const [cogs, setCogs] = useState(6);
  const [customsValue, setCustomsValue] = useState(6);
  const [fulfill, setFulfill] = useState(5);
  const [dutyPct, setDutyPct] = useState(12);
  const [refPct, setRefPct] = useState(12);
  const [returnPct, setReturnPct] = useState(5);
  const [adsPct, setAdsPct] = useState(18);
  const [hookText, setHookText] = useState('');
  const [hookLoading, setHookLoading] = useState(false);

  useEffect(() => {
    if (!sku) return;
    const m = getEffectiveSkuMetrics(sku, region, activeTier);
    setPrice(m.price);
    setCogs(m.cogs);
    setCustomsValue(activeTier ? m.cogs : (sku.customsValue ?? m.cogs));
    setFulfill(m.fulfill);
    setDutyPct(m.dutyPct);
    setRefPct(m.refPct);
    setReturnPct(m.retPct);
    setAdsPct(m.adsPct);
    setHookText('');
  }, [sku, region, activeTier]);

  if (!sku) return null;

  const result = unitEconomics({
    price,
    cogs,
    customsValue,
    shipping: fulfill,
    dutyPct,
    platformPct: refPct,
    returnPct,
    adCost: (price * adsPct) / 100,
  });
  const { profit, totalCost } = result;
  const margin = result.marginPct;
  const breakEvenRoas = result.breakEvenRoas ?? 0;

  function applyTierPreset(tier: PriceTier | null) {
    if (!sku) return;
    const m = getEffectiveSkuMetrics(sku, region, tier);
    setPrice(m.price);
    setCogs(m.cogs);
    setCustomsValue(tier ? m.cogs : (sku.customsValue ?? m.cogs));
    setFulfill(m.fulfill);
    setAdsPct(m.adsPct);
  }

  async function handleGenerateHooks() {
    if (!sku || hookLoading) return;
    setHookLoading(true);
    setHookText('Đang nhờ AI phía máy chủ viết 3 Hook video 2 giây đầu...');
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ad_hooks',
          skuTitle: sku.name,
          price: price.toFixed(2),
          region,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setHookText(data.text || 'Không nhận được nội dung từ AI.');
    } catch (err) {
      setHookText(
        `Lỗi gọi AI: ${err instanceof Error ? err.message : 'Không thể kết nối /api/ai.'}`
      );
    } finally {
      setHookLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
          <div>
            <span className="text-[11px] font-bold text-teal-700 mono">
              {sku.category.toUpperCase()} · {region} · {sku.weightKg || 0.5}KG
            </span>
            <h3
              id="modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 mt-0.5"
            >
              {sku.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg text-lg font-bold leading-none cursor-pointer"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs sm:text-sm">
          {/* Quick Price Tier Switcher */}
          <div>
            <div className="text-[11px] font-bold text-slate-600 uppercase mono mb-1.5">
              Chọn nhanh mức giá theo tệp khách hàng:
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyTierPreset(null)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 bg-white hover:border-teal-600 hover:bg-teal-50 text-slate-800 mono transition cursor-pointer"
              >
                Gốc (${Number(sku.price).toFixed(2)})
              </button>
              {priceTiers.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyTierPreset(t)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 bg-white hover:border-teal-600 hover:bg-teal-50 text-slate-800 mono transition cursor-pointer"
                >
                  ${Number(t.price).toFixed(2)}
                </button>
              ))}
            </div>
          </div>

          {/* 6 Inputs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="calc-price"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Giá bán lẻ ($)
              </label>
              <input
                type="number"
                id="calc-price"
                step={0.5}
                min={1}
                value={price}
                onChange={(e) => setPrice(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="calc-cogs"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Giá nhập gốc ($)
              </label>
              <input
                type="number"
                id="calc-cogs"
                step={0.5}
                min={0}
                value={cogs}
                onChange={(e) => setCogs(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="calc-fulfill"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Ship / 3PL / FBA ($)
              </label>
              <input
                type="number"
                id="calc-fulfill"
                step={0.25}
                min={0}
                value={fulfill}
                onChange={(e) => setFulfill(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="calc-customs-value"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Trị giá hải quan giả định (USD)
              </label>
              <input
                id="calc-customs-value"
                type="number"
                step="0.01"
                min={0}
                value={customsValue}
                onChange={(e) =>
                  setCustomsValue(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="calc-duty"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Thuế NK giả định (% giá vốn)
              </label>
              <input
                type="number"
                id="calc-duty"
                step={1}
                min={0}
                max={40}
                value={dutyPct}
                onChange={(e) => setDutyPct(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="calc-ref"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Phí sàn / Cổng (%)
              </label>
              <input
                type="number"
                id="calc-ref"
                step={0.5}
                min={0}
                max={40}
                value={refPct}
                onChange={(e) => setRefPct(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="calc-return"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Dự phòng hoàn (%)
              </label>
              <input
                type="number"
                id="calc-return"
                step={1}
                min={0}
                max={25}
                value={returnPct}
                onChange={(e) => setReturnPct(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
          </div>

          <CustomSlider
            label="Chi phí Ads / Affiliate (% doanh thu)"
            value={adsPct}
            min={0}
            max={45}
            step={1}
            displayValue={`${adsPct}%`}
            onChange={(val) => setAdsPct(val)}
          />

          {/* Results */}
          <div
            data-testid="unit-economics-results"
            className="bg-slate-50 rounded-xl border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center"
          >
            <div>
              <div className="text-[11px] text-slate-500">Tổng chi phí</div>
              <div className="text-base font-bold text-slate-900 mono">
                ${totalCost.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Đóng góp / đơn</div>
              <div
                className={`text-base font-bold mono ${
                  profit >= 0 ? 'text-teal-700' : 'text-rose-600'
                }`}
              >
                {profit >= 0 ? '$' : '-$'}
                {Math.abs(profit).toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">
                Biên đóng góp (%)
              </div>
              <div
                className={`text-base font-bold mono ${
                  margin >= 15
                    ? 'text-teal-700'
                    : margin >= 0
                      ? 'text-amber-600'
                      : 'text-rose-600'
                }`}
              >
                {margin.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">ROAS hòa vốn</div>
              <div className="text-base font-bold text-indigo-700 mono">
                {breakEvenRoas > 0 ? `${breakEvenRoas.toFixed(2)}x` : 'N/A'}
              </div>
            </div>
          </div>

          <div
            className={`text-xs font-semibold px-3 py-2 rounded-xl text-center border ${
              margin >= 15
                ? 'bg-teal-50 text-teal-900 border-teal-200'
                : margin > 0
                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            {margin >= 15
              ? `MÔ PHỎNG: Biên đóng góp ${margin.toFixed(1)}% ($${profit.toFixed(2)}/đơn) trong kịch bản hiện tại; cần kiểm chứng trước khi test Ads (ROAS hòa vốn ${breakEvenRoas.toFixed(2)}x).`
              : margin > 0
                ? `CẨN TRỌNG: Lãi mỏng (${margin.toFixed(1)}%). Hãy thử nâng lên mức giá $49.99–$79.99 bằng cách ghép combo.`
                : 'NO-GO: Đang lỗ trên mỗi đơn hàng. Hãy chọn mức giá cao hơn ở thanh phía trên hoặc giảm giá nhập.'}
          </div>

          {/* Multi-Tier Comparison */}
          <div className="border-t border-slate-200 pt-3">
            <div className="text-xs font-bold text-slate-800 mb-2">
              So sánh Lãi ròng SKU này trên toàn bộ các Phân khúc Giá:
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px] mono">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2">Mức giá</th>
                    <th className="py-1.5 pr-2">Tệp khách</th>
                    <th className="py-1.5 pr-2">Lãi ròng ($)</th>
                    <th className="py-1.5 pr-2">Biên (%)</th>
                    <th className="py-1.5 text-right">ROAS hòa vốn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {priceTiers.map((t) => {
                    const m = getEffectiveSkuMetrics(sku, region, t);
                    const cls =
                      m.marginPct >= 18
                        ? 'text-teal-700 font-bold'
                        : m.marginPct >= 8
                          ? 'text-amber-700 font-semibold'
                          : 'text-rose-600 font-bold';
                    return (
                      <tr key={t.id}>
                        <td className="py-1.5 pr-2 font-bold text-slate-900">
                          ${Number(t.price).toFixed(2)}
                        </td>
                        <td className="py-1.5 pr-2 font-sans text-slate-600">
                          {t.label}
                        </td>
                        <td className={`py-1.5 pr-2 ${cls}`}>
                          {m.profit >= 0 ? '$' : '-$'}
                          {Math.abs(m.profit).toFixed(2)}
                        </td>
                        <td className={`py-1.5 pr-2 ${cls}`}>
                          {m.marginPct.toFixed(1)}%
                        </td>
                        <td className="py-1.5 text-right text-indigo-700 font-semibold">
                          {m.breakEvenRoas > 0
                            ? `${m.breakEvenRoas.toFixed(2)}x`
                            : 'N/A'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* AI Hook Generator */}
          <div className="border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                Gợi ý 3 Hook Video Ads (2 giây đầu — TikTok / Meta)
              </span>
              <button
                type="button"
                disabled={hookLoading}
                onClick={handleGenerateHooks}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-60 transition cursor-pointer"
              >
                {hookLoading ? 'Đang viết...' : 'Viết 3 Hook Ads'}
              </button>
            </div>
            {hookText && (
              <div className="mt-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-700 whitespace-pre-line leading-relaxed">
                {hookText}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ========================================================= */
/* MODAL 4: SIDE-BY-SIDE SKU COMPARISON                      */
/* ========================================================= */
interface CompareModalProps {
  open: boolean;
  items: SkuItem[];
  region: RegionCode;
  timeMode: TimeMode;
  quarter: QuarterCode;
  month: number;
  activeTier: PriceTier | null;
  onClose: () => void;
}

export function CompareModal({
  open,
  items,
  region,
  timeMode,
  quarter,
  month,
  activeTier,
  onClose,
}: CompareModalProps) {
  if (!open || items.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3 mb-4">
          <h3
            id="compare-title"
            className="text-base sm:text-lg font-bold text-slate-900"
          >
            So sánh Chuyên sâu các SKU đã chọn
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg text-lg font-bold leading-none cursor-pointer"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-slate-200">
                <th className="py-2 pr-3 text-slate-500 uppercase mono w-40">
                  Tiêu chí
                </th>
                {items.map((s) => (
                  <th
                    key={String(s.id)}
                    className="py-2 px-3 font-bold text-slate-900 text-sm"
                  >
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Ngành hàng
                </td>
                {items.map((s) => (
                  <td key={String(s.id)} className="py-2.5 px-3 text-slate-800">
                    {s.category}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Giá bán áp dụng
                </td>
                {items.map((s) => (
                  <td
                    key={String(s.id)}
                    className="py-2.5 px-3 mono font-bold text-slate-900"
                  >
                    $
                    {getEffectiveSkuMetrics(
                      s,
                      region,
                      activeTier
                    ).price.toFixed(2)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Giá nhập (COGS)
                </td>
                {items.map((s) => {
                  const m = getEffectiveSkuMetrics(s, region, activeTier);
                  return (
                    <td key={String(s.id)} className="py-2.5 px-3 mono">
                      ${m.cogs.toFixed(2)} (
                      {((m.cogs / m.price) * 100).toFixed(0)}%)
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Trọng lượng
                </td>
                {items.map((s) => (
                  <td key={String(s.id)} className="py-2.5 px-3 mono">
                    {s.weightKg || 0.5} kg
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Biên đóng góp tại {region}
                </td>
                {items.map((s) => {
                  const m = getEffectiveSkuMetrics(s, region, activeTier);
                  return (
                    <td
                      key={String(s.id)}
                      className={`py-2.5 px-3 mono font-bold ${
                        m.marginPct >= 15 ? 'text-teal-700' : 'text-amber-700'
                      }`}
                    >
                      {m.marginPct.toFixed(1)}% (${m.profit.toFixed(2)})
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Điểm mùa vụ
                </td>
                {items.map((s) => (
                  <td
                    key={String(s.id)}
                    className="py-2.5 px-3 mono font-bold text-teal-700"
                  >
                    {getSkuScore(s, region, timeMode, quarter, month)}/100
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Tăng trưởng YoY
                </td>
                {items.map((s) => (
                  <td
                    key={String(s.id)}
                    className="py-2.5 px-3 mono text-indigo-700"
                  >
                    +{s.trendYoY || 20}%
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Cạnh tranh
                </td>
                {items.map((s) => (
                  <td key={String(s.id)} className="py-2.5 px-3">
                    <CompetitionBadge level={s.competition || 'Trung bình'} />
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Hệ số LTV tái mua
                </td>
                {items.map((s) => (
                  <td key={String(s.id)} className="py-2.5 px-3 mono">
                    {(s.ltvMult || 1.5).toFixed(1)}x
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Kênh mạnh nhất
                </td>
                {items.map((s) => (
                  <td key={String(s.id)} className="py-2.5 px-3 text-slate-800">
                    {(s.platforms || []).join(', ')}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Góc đánh Marketing
                </td>
                {items.map((s) => (
                  <td key={String(s.id)} className="py-2.5 px-3 text-slate-800">
                    {s.angle}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold text-slate-600">
                  Rào cản / Lưu ý
                </td>
                {items.map((s) => (
                  <td key={String(s.id)} className="py-2.5 px-3 text-amber-800">
                    {s.barrier}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ========================================================= */
/* MODAL 5: SERVER-SIDE AI ENGINE STATUS & DIAGNOSTIC TEST   */
/* ========================================================= */
interface AiStatusModalProps {
  open: boolean;
  aiConfigured: boolean;
  onClose: () => void;
}

export function AiStatusModal({
  open,
  aiConfigured,
  onClose,
}: AiStatusModalProps) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  if (!open) return null;

  async function runConnectionTest() {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setResult({
        ok: true,
        message: `Kết nối thành công tới Server-Side AI (${data.model || 'gemini-4-hydrogen'})! Phản hồi: ${data.text}`,
      });
    } catch (err) {
      setResult({
        ok: false,
        message: `Chưa kết nối được: ${err instanceof Error ? err.message : 'Lỗi máy chủ.'}`,
      });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-setup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
          <div>
            <span className="text-[11px] font-bold text-indigo-700 mono uppercase">
              SERVER-SIDE AI ENGINE
            </span>
            <h3
              id="ai-setup-title"
              className="text-base sm:text-lg font-bold text-slate-900 mt-0.5"
            >
              Trạng thái Kết nối AI phía Máy chủ
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Toàn bộ yêu cầu <strong>Phân tích lại</strong>,{' '}
              <strong>AI Lấy SKU mới</strong> và{' '}
              <strong>Viết 3 Hook Ads</strong> được xử lý trực tiếp qua Next.js
              Server API (<span className="mono">/api/ai</span>).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg text-lg font-bold leading-none cursor-pointer"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-600">
              Kiến trúc thực thi
            </span>
            <span className="mono font-bold text-indigo-700">
              Next.js App Router API (/api/ai)
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-600">
              Trạng thái dịch vụ
            </span>
            <span
              className={`font-bold ${aiConfigured ? 'text-emerald-700' : 'text-amber-700'}`}
            >
              {aiConfigured
                ? 'Đã kết nối sẵn sàng'
                : 'Chưa kích hoạt Secret máy chủ'}
            </span>
          </div>
        </div>

        {result && (
          <div
            className={`rounded-xl p-3 text-xs font-medium border ${
              result.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {result.message}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            disabled={testing}
            onClick={runConnectionTest}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-60 transition cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            {testing ? 'Đang kiểm tra...' : 'Test kết nối AI'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-teal-700 transition cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  open: boolean;
  aiConfigured: boolean;
  theme: 'light' | 'dark';
  onChangeTheme: (theme: 'light' | 'dark') => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  aiConfigured,
  theme,
  onChangeTheme,
  onClose,
}: SettingsModalProps) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  if (!open) return null;

  async function runConnectionTest() {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch('/api/ai');
      const data = (await res.json()) as {
        configured?: boolean;
        message?: string;
      };
      setResult({
        ok: Boolean(data.configured),
        message:
          data.message ||
          (data.configured
            ? 'Cấu hình kiểm soát AI đã sẵn sàng. Đăng nhập quyền AI để gửi yêu cầu.'
            : 'AI chưa đủ cấu hình khóa, mật khẩu, phiên hoặc hạn mức máy chủ.'),
      });
    } catch (err) {
      setResult({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Không kiểm tra được kết nối.',
      });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
              <Settings className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3
                id="settings-modal-title"
                className="text-base font-bold text-slate-900"
              >
                Cài đặt Hệ thống &amp; AI Engine
              </h3>
              <p className="text-xs text-slate-500">
                Giao diện, cấu hình AI Server-side &amp; đồng bộ tỷ giá trực
                tuyến
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg text-lg font-bold leading-none cursor-pointer"
            aria-label="Đóng"
          >
            ✕
          </button>
        </div>

        {/* Theme Section */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-slate-900">
              Giao diện hiển thị (Theme)
            </div>
            <div className="text-[11px] text-slate-500">
              Chuyển đổi giữa chế độ Sáng thanh lịch và Tối chuyên sâu
            </div>
          </div>
          <SegmentedControl
            value={theme}
            onChange={(v) => onChangeTheme(v as 'light' | 'dark')}
            layoutId="settings-theme"
            className="shrink-0 !flex-nowrap"
            options={[
              {
                value: 'light',
                label: (
                  <>
                    <Sun className="w-3.5 h-3.5" /> Sáng
                  </>
                ),
              },
              {
                value: 'dark',
                label: (
                  <>
                    <Moon className="w-3.5 h-3.5" /> Tối
                  </>
                ),
              },
            ]}
          />
        </div>

        {/* AI Config Section */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900">
              Cấu hình AI Engine (Gemini)
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold mono border ${
                aiConfigured
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {aiConfigured ? 'CẤU HÌNH SẴN SÀNG' : 'AI ĐANG KHÓA'}
            </span>
          </div>
          <AiAccessPanel />
          {result && (
            <div
              className={`rounded-lg p-2.5 text-xs font-medium border ${
                result.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {result.message}
            </div>
          )}
          <button
            type="button"
            disabled={testing}
            onClick={runConnectionTest}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-60 transition cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            {testing ? 'Đang kiểm tra...' : 'Kiểm tra cấu hình AI'}
          </button>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-teal-700 transition cursor-pointer"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
}
