'use client';

import { Sparkles } from 'lucide-react';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { getEffectiveSkuMetrics } from '@/lib/calculations';
import type {
  PriceTier,
  RegionCode,
  SearchScope,
  SkuItem,
} from '@/types/mmo';

export interface DeepDiveStats {
  avgScore: number;
  avgTrend: number;
  avgMargin: number;
  avgLtv: number;
  avgWeight: number;
  lowCompPct: number;
  topPlats: [string, number][];
  topKws: string[];
  catsMatchedCount: number;
  repSku: SkuItem;
}

const SCOPE_BADGE_MAP: Record<SearchScope, string> = {
  all: 'PHÂN TÍCH TOÀN DIỆN 360°',
  category: 'PHÂN TÍCH CHUYÊN SÂU NGÀNH HÀNG',
  niche: 'PHÂN TÍCH NGÁCH & TỪ KHÓA',
  product: 'PHÂN TÍCH SẢN PHẨM (SKU)',
};

interface DeepDiveCardProps {
  searchScope: SearchScope;
  filteredSkus: SkuItem[];
  deepDiveStats: DeepDiveStats | null;
  region: RegionCode;
  regionName: string;
  deepDiveTitle: string;
  search: string;
  priceTiers: PriceTier[];
  onReanalyzeFocus: () => void;
  onSimulateTopSku: (sku: SkuItem) => void;
  onGotoSkus: () => void;
}

export function DeepDiveCard({
  searchScope,
  filteredSkus,
  deepDiveStats,
  region,
  regionName,
  deepDiveTitle,
  search,
  priceTiers,
  onReanalyzeFocus,
  onSimulateTopSku,
  onGotoSkus,
}: DeepDiveCardProps) {
  return (
    <div className="bg-white rounded-2xl border-2 border-teal-500/40 p-5 shadow-sm space-y-4">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 mono">
              {SCOPE_BADGE_MAP[searchScope]}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              {filteredSkus.length} SKU khớp ·{' '}
              {deepDiveStats ? deepDiveStats.catsMatchedCount : 0} ngành hàng ·
              Khu vực {regionName}
            </span>
          </div>
          <SectionTitle
            as="h3"
            icon="radar"
            className="text-base sm:text-lg font-extrabold text-slate-900 mt-1"
          >
            {deepDiveTitle}
          </SectionTitle>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onReanalyzeFocus}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Phân tích lại ngách này
          </button>
          {filteredSkus.length > 0 && (
            <button
              type="button"
              onClick={() => onSimulateTopSku(filteredSkus[0])}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-700 text-white hover:bg-teal-800 transition cursor-pointer"
            >
              Mô phỏng P&amp;L Top 1
            </button>
          )}
          <button
            type="button"
            onClick={onGotoSkus}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer"
          >
            Xem danh sách SKU →
          </button>
        </div>
      </div>

      {!deepDiveStats ? (
        <div className="text-xs text-slate-500 py-3">
          Không tìm thấy SKU nào khớp &quot;{search}&quot;. Hãy thử từ khóa rộng
          hơn (VD: &quot;Thú cưng&quot;, &quot;Cà phê&quot;,
          &quot;Pilates&quot;, &quot;Gia dụng&quot;), đổi chế độ nguồn dữ liệu
          hoặc bấm &quot;Phân tích lại ngách này&quot;.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                Điểm Nhu cầu TB
              </div>
              <div className="text-base font-extrabold text-teal-700 mono mt-0.5">
                {deepDiveStats.avgScore}/100
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                Tăng trưởng YoY
              </div>
              <div className="text-base font-extrabold text-indigo-700 mono mt-0.5">
                +{deepDiveStats.avgTrend}%
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                Biên đóng góp TB
              </div>
              <div
                className={`text-base font-extrabold mono mt-0.5 ${
                  deepDiveStats.avgMargin >= 15
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }`}
              >
                {deepDiveStats.avgMargin.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                Ngách Cạnh tranh Thấp
              </div>
              <div className="text-base font-extrabold text-slate-900 mono mt-0.5">
                {deepDiveStats.lowCompPct}%
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[10px] font-semibold text-slate-500 uppercase">
                LTV Mult / Trọng lượng
              </div>
              <div className="text-base font-extrabold text-slate-900 mono mt-0.5">
                {deepDiveStats.avgLtv.toFixed(1)}x ·{' '}
                {deepDiveStats.avgWeight.toFixed(2)}kg
              </div>
            </div>
          </div>

          <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5">
            <div className="text-[11px] font-bold text-slate-700 uppercase mono mb-2">
              Hiệu quả Lãi ròng dự kiến theo từng Mức giá Tệp Khách hàng:
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {priceTiers.map((t) => {
                const m = getEffectiveSkuMetrics(
                  deepDiveStats.repSku,
                  region,
                  t
                );
                const good = m.marginPct >= 18;
                return (
                  <div
                    key={t.id}
                    className={`rounded-lg bg-white border ${
                      good ? 'border-teal-200' : 'border-slate-200'
                    } p-2 text-center`}
                  >
                    <div className="mono text-xs font-bold text-slate-900">
                      ${Number(t.price).toFixed(2)}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {t.label}
                    </div>
                    <div
                      className={`mono text-[11px] font-bold mt-1 ${
                        good
                          ? 'text-teal-700'
                          : m.marginPct >= 8
                            ? 'text-amber-700'
                            : 'text-rose-600'
                      }`}
                    >
                      ${m.profit.toFixed(1)} ({m.marginPct.toFixed(0)}%)
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
              <div className="font-bold text-teal-800 mono text-[11px] uppercase mb-1.5">
                Kênh mạnh &amp; Từ khóa SEO/Ads
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1">
                  {deepDiveStats.topPlats.map(([p, c]) => (
                    <span
                      key={p}
                      className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 font-semibold"
                    >
                      {p} ({c})
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {deepDiveStats.topKws.map((k) => (
                    <span
                      key={k}
                      className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 mono text-[10px]"
                    >
                      #{k}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
              <div className="font-bold text-indigo-800 mono text-[11px] uppercase mb-1.5">
                Góc đánh Marketing &amp; Bằng chứng
              </div>
              <ul className="space-y-1.5 text-slate-700 list-disc pl-4">
                {filteredSkus.slice(0, 3).map((x) => (
                  <li key={String(x.id)}>
                    <strong className="text-slate-900">
                      {x.name.split('(')[0].trim()}:
                    </strong>{' '}
                    {x.angle}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-amber-200 p-3.5 bg-amber-50/50">
              <div className="font-bold text-amber-900 mono text-[11px] uppercase mb-1.5">
                Rào cản &amp; Lưu ý Vận hành
              </div>
              <ul className="space-y-1.5 text-amber-900 list-disc pl-4">
                {filteredSkus.slice(0, 3).map((x) => (
                  <li key={String(x.id)}>{x.barrier}</li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
