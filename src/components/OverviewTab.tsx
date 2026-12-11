'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useMemo } from 'react';
import type { ChartConfiguration } from 'chart.js';
import {
  BarChart3,
  Coffee,
  Compass,
  Flame,
  Gift,
  Globe2,
  HeartPulse,
  Home,
  Layers,
  PawPrint,
  TrendingUp,
} from 'lucide-react';
import { CompetitionBadge } from './ui/CompetitionBadge';
import { ChartCanvas } from '@/components/ChartCanvas';
import { CATEGORIES, MACRO_VERTICALS, REGION_INFO } from '@/lib/market-data';
import {
  getActiveQuarter,
  getEffectiveSkuMetrics,
  getSkuScore,
  MARKET_PROFILES,
} from '@/lib/calculations';
import type {
  CompetitionLevel,
  PriceTier,
  QuarterCode,
  RegionCode,
  SkuItem,
  TimeMode,
} from '@/types/mmo';

interface OverviewTabProps {
  allSkus: SkuItem[];
  filteredSkus: SkuItem[];
  region: RegionCode;
  timeMode: TimeMode;
  quarter: QuarterCode;
  month: number;
  vertical: string;
  category: string;
  priceTiers: PriceTier[];
  activeTier: PriceTier | null;
  onSelectVertical: (verticalId: string) => void;
  onOpenTierModal: () => void;
  onOpenCalcModal: (sku: SkuItem) => void;
  onGotoSkus: () => void;
  onGotoTax: () => void;
}

function VerticalIcon({ icon }: { icon: string }) {
  switch (icon) {
    case 'heart-pulse':
      return <HeartPulse className="w-4 h-4" />;
    case 'home':
      return <Home className="w-4 h-4" />;
    case 'gift':
      return <Gift className="w-4 h-4" />;
    case 'paw-print':
      return <PawPrint className="w-4 h-4" />;
    default:
      return <Coffee className="w-4 h-4" />;
  }
}

export function OverviewTab({
  allSkus,
  filteredSkus,
  region,
  timeMode,
  quarter,
  month,
  vertical,
  category,
  priceTiers,
  activeTier,
  onSelectVertical,
  onOpenTierModal,
  onOpenCalcModal,
  onGotoSkus,
  onGotoTax,
}: OverviewTabProps) {
  const reg = REGION_INFO[region];
  const activeQ = getActiveQuarter(timeMode, quarter, month);

  const priceTierChartConfig = useMemo<ChartConfiguration>(() => {
    const sampleSku = {
      price: 29.99,
      cogs: 6,
      fulfill: 5,
      adsPct: 16,
      refPct: 12,
      returnEst: 5,
    };
    const labels = priceTiers.map((t) => `$${Number(t.price).toFixed(2)}`);
    const profits = priceTiers.map((t) =>
      Number(getEffectiveSkuMetrics(sampleSku, region, t).profit.toFixed(2))
    );
    const margins = priceTiers.map((t) =>
      Number(getEffectiveSkuMetrics(sampleSku, region, t).marginPct.toFixed(1))
    );

    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Lãi ròng ($ / đơn)',
            data: profits,
            backgroundColor: '#0D9488',
            borderRadius: 6,
            yAxisID: 'y',
          },
          {
            label: 'Biên đóng góp (%)',
            data: margins,
            type: 'line',
            borderColor: '#4F46E5',
            backgroundColor: '#4F46E5',
            tension: 0.3,
            borderWidth: 2.5,
            pointRadius: 4,
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            type: 'linear',
            position: 'left',
            beginAtZero: true,
            ticks: { callback: (v) => '$' + v },
            title: { display: true, text: 'Lãi ($)' },
          },
          y1: {
            type: 'linear',
            position: 'right',
            beginAtZero: true,
            grid: { drawOnChartArea: false },
            ticks: { callback: (v) => v + '%' },
            title: { display: true, text: 'Biên (%)' },
          },
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 10, font: { size: 11 } },
          },
        },
      },
    };
  }, [priceTiers, region]);

  const categoryChartConfig = useMemo<ChartConfiguration>(() => {
    const catObjs = CATEGORIES.filter((c) => c.id !== 'all');
    const scores = catObjs.map((c) => {
      const items = allSkus.filter((s) => s.category === c.id);
      return items.length
        ? Math.round(
            items.reduce(
              (a, s) => a + getSkuScore(s, region, timeMode, quarter, month),
              0
            ) / items.length
          )
        : 75;
    });
    const activeVert =
      vertical !== 'all'
        ? MACRO_VERTICALS.find((v) => v.id === vertical)
        : null;
    const colors = catObjs.map((c) => {
      if (category !== 'all') return category === c.id ? '#0D9488' : '#CBD5E1';
      if (activeVert)
        return activeVert.categories.includes(c.id) ? '#0D9488' : '#CBD5E1';
      return '#0D9488';
    });

    return {
      type: 'bar',
      data: {
        labels: catObjs.map((c) => c.name),
        datasets: [
          {
            label: 'Điểm nhu cầu (/100)',
            data: scores,
            backgroundColor: colors,
            borderRadius: 4,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { min: 60, max: 102 },
          y: { ticks: { font: { size: 10 } } },
        },
      },
    };
  }, [allSkus, region, timeMode, quarter, month, vertical, category]);

  const macroChartConfig = useMemo<ChartConfiguration>(() => {
    const qLabels = [
      'Q2 2025',
      'Q3 2025',
      'Q4 2025',
      'Q1 2026',
      'Q2 2026',
      'Q3 2026',
      'Q4 2026 (Lễ)',
    ];
    const qValues = [303.3, 310.8, 318.0, 327.9, 340.2, 347.3, 275.1];
    const qColors = qLabels.map((lbl) =>
      activeQ !== 'all' && lbl.startsWith(activeQ + ' 2026')
        ? '#0F766E'
        : lbl.includes('2026')
          ? '#334155'
          : '#CBD5E1'
    );

    return {
      type: 'bar',
      data: {
        labels: qLabels,
        datasets: [
          {
            label: 'Doanh số TMĐT Mỹ (Tỷ USD)',
            data: qValues,
            backgroundColor: qColors,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { callback: (v) => '$' + v + 'B' } },
        },
      },
    };
  }, [activeQ]);

  const feeChartConfig = useMemo<ChartConfiguration>(
    () => ({
      type: 'bar',
      data: {
        labels: [
          'Amazon ($35)',
          'TikTok ($25)',
          'Etsy Off ($35)',
          'Shopify ($35)',
        ],
        datasets: [
          {
            label: 'Phí sàn/Cổng',
            data: [5.45, 2.0, 3.85, 1.84],
            backgroundColor: '#334155',
          },
          {
            label: 'Fulfillment',
            data: [4.56, 4.7, 6.0, 6.0],
            backgroundColor: '#0D9488',
          },
          {
            label: 'Ads/Affiliate',
            data: [4.38, 5.0, 5.25, 6.0],
            backgroundColor: '#94A3B8',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true },
          y: { stacked: true, ticks: { callback: (v) => '$' + v } },
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 10, font: { size: 11 } },
          },
        },
      },
    }),
    []
  );

  const topSkus = filteredSkus.slice(0, 7);

  return (
    <div className="space-y-4">
      {/* 1. 5 Macro Verticals */}
      <section className="space-y-3">
        {vertical !== 'all' && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onSelectVertical('all')}
              className="text-xs font-bold text-teal-700 hover:underline shrink-0 cursor-pointer"
            >
              Xem lại cả 5 khối lĩnh vực
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {MACRO_VERTICALS.map((v) => {
            const skus = allSkus.filter((s) =>
              v.categories.includes(s.category)
            );
            const avgMargin = skus.length
              ? skus.reduce(
                  (a, s) =>
                    a + getEffectiveSkuMetrics(s, region, activeTier).marginPct,
                  0
                ) / skus.length
              : 0;
            const trendSkus = skus.filter(
              (s) => typeof s.trendYoY === 'number' && s.trendYoY !== 0
            );
            const avgTrend = trendSkus.length
              ? Math.round(
                  trendSkus.reduce((a, s) => a + (s.trendYoY ?? 0), 0) /
                    trendSkus.length
                )
              : null;
            const active = vertical === v.id;

            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectVertical(active ? 'all' : v.id)}
                className={`text-left bg-white rounded-2xl border p-4 card-hover flex flex-col justify-between gap-2.5 cursor-pointer ${
                  active
                    ? 'border-teal-600 ring-2 ring-teal-500/30 bg-teal-50/30'
                    : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`inline-flex items-center justify-center h-8 w-8 rounded-xl border ${v.accent}`}
                    >
                      <VerticalIcon icon={v.icon} />
                    </span>
                    <span className="mono text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                      {skus.length} SKU
                    </span>
                  </div>
                  <SectionTitle
                    as="h3"
                    icon="layers"
                    className="text-xs sm:text-sm font-bold text-slate-900 leading-snug"
                  >
                    {v.name}
                  </SectionTitle>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {v.note}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] mono">
                  <span
                    className={`font-bold ${
                      avgMargin >= 15 ? 'text-teal-700' : 'text-amber-700'
                    }`}
                  >
                    {avgMargin.toFixed(1)}% ròng
                  </span>
                  <span className="font-semibold text-indigo-700">
                    {avgTrend !== null
                      ? `${avgTrend > 0 ? '+' : ''}${avgTrend}% YoY`
                      : 'N/A'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Regional Executive Brief */}
      <div className="enterprise-card rounded-2xl border-l-4 border-l-teal-600 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-800 uppercase tracking-wide mono">
            <Compass className="w-3.5 h-3.5 text-teal-600" />
            NHẬN ĐỊNH CHIẾN LƯỢC KHU VỰC ({reg.name})
          </div>
          <p className="text-xs sm:text-sm text-slate-700 mt-1 leading-relaxed">
            {reg.brief}
          </p>
        </div>
        <button
          type="button"
          onClick={onGotoTax}
          className="shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer"
        >
          Xem Thuế &amp; Tỷ giá →
        </button>
      </div>

      {/* 3. Core Visual Pair */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="enterprise-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900">
              <Layers className="w-4 h-4 text-teal-600 shrink-0" />
              Hiệu quả Kinh tế theo Tệp Giá bán ($19.99 → $149.99+)
            </h2>
            <button
              type="button"
              onClick={onOpenTierModal}
              className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
            >
              Tùy chỉnh giá
            </button>
          </div>
          <p className="text-xs text-slate-500 mb-3">
            So sánh Lãi ròng ($/đơn) và Biên đóng góp (%) sau Thuế, Ship &amp;
            Ads cho từng tệp khách hàng
          </p>
          <ChartCanvas
            config={priceTierChartConfig}
            className="h-64"
            ariaLabel="Biểu đồ hiệu quả kinh tế theo phân khúc giá bán"
          />
        </div>

        <div className="enterprise-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900">
              <Flame className="w-4 h-4 text-indigo-600 shrink-0" />
              Chỉ số Nhu cầu Mùa vụ theo 15 Ngành hàng
            </h2>
            <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full mono">
              Điểm /100
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-3">
            Tự động điều chỉnh theo Khu vực, Quý/Tháng và dữ liệu Phân tích lại
          </p>
          <ChartCanvas
            config={categoryChartConfig}
            className="h-64"
            ariaLabel="Biểu đồ chỉ số nhu cầu mùa vụ theo 15 ngành hàng"
          />
        </div>
      </div>

      {/* 4. Top Priority SKUs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-3 gap-2">
          <div>
            <SectionTitle
              as="h2"
              icon="layers"
              className="text-sm sm:text-base font-bold text-slate-900"
            >
              Top SKU Ưu tiên Triển khai (
              <span className="text-teal-700">
                {activeTier
                  ? `Tệp $${Number(activeTier.price).toFixed(2)} · ${activeTier.label}`
                  : 'Theo giá gốc SKU'}
              </span>
              )
            </SectionTitle>
            <p className="text-xs text-slate-500">
              Bấm &quot;P&amp;L&quot; trên từng sản phẩm để kiểm tra lãi ròng
              chi tiết trên mọi mức giá ($19.99, $49.99, $79.99, $99.99,
              $119.99+)
            </p>
          </div>
          <button
            type="button"
            onClick={onGotoSkus}
            className="text-xs font-bold text-teal-700 hover:underline shrink-0 cursor-pointer"
          >
            Mở toàn bộ {allSkus.length} SKU →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500 uppercase mono">
                <th className="py-2.5 pr-3">Sản phẩm (SKU)</th>
                <th className="py-2.5 pr-3">Ngành hàng</th>
                <th className="py-2.5 pr-3">Giá / Lãi ròng</th>
                <th className="py-2.5 pr-3">Cạnh tranh</th>
                <th className="py-2.5 pr-3">Điểm mùa</th>
                <th className="py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topSkus.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    Không có SKU nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                topSkus.map((sku) => {
                  const score = getSkuScore(
                    sku,
                    region,
                    timeMode,
                    quarter,
                    month
                  );
                  const m = getEffectiveSkuMetrics(sku, region, activeTier);
                  return (
                    <tr key={String(sku.id)} className="hover:bg-slate-50/80">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900 leading-snug">
                          {sku.name}
                          {sku.isCustom && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 mono">
                              {sku.tag || 'IMPORTED'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {sku.source} · {(sku.platforms || []).join(', ')}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-700">
                        {sku.category}
                      </td>
                      <td className="py-2.5 pr-3 mono text-xs whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          ${m.price.toFixed(2)}
                        </div>
                        <div
                          className={`${
                            m.marginPct >= 15
                              ? 'text-teal-700'
                              : 'text-amber-700'
                          } text-[11px] font-semibold`}
                        >
                          {m.marginPct.toFixed(1)}% (${m.profit.toFixed(2)})
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <CompetitionBadge
                          level={sku.competition || 'Trung bình'}
                        />
                      </td>
                      <td className="py-2.5 pr-3 mono text-xs font-bold text-teal-700">
                        {score}/100
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenCalcModal(sku)}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 whitespace-nowrap cursor-pointer"
                        >
                          P&amp;L
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Macro Trend & Platform Fee Benchmark Pair */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="enterprise-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900">
              <TrendingUp className="w-4 h-4 text-teal-600 shrink-0" />
              Quy mô &amp; Tăng trưởng TMĐT Mỹ theo Quý (2025–2026)
            </h2>
            <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full mono">
              Tham chiếu US: +10.4% YoY (Q3/2026)
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-3">
            Nguồn: U.S. Census Bureau (Q1–Q3/2026) &amp; Adobe Holiday Forecast
            (Q4)
          </p>
          <ChartCanvas
            config={macroChartConfig}
            className="h-60"
            ariaLabel="Biểu đồ tăng trưởng TMĐT Mỹ theo quý 2025-2026"
          />
        </div>

        <div className="enterprise-card rounded-2xl p-4 sm:p-5">
          <h2 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 mb-1">
            <BarChart3 className="w-4 h-4 text-indigo-600 shrink-0" />
            Cấu trúc Chi phí Sàn (Đơn $25–$35 USD)
          </h2>
          <p className="text-xs text-slate-500 mb-3">
            So sánh Phí sàn, Fulfillment và Ads/Affiliate giữa các kênh chủ lực
          </p>
          <ChartCanvas
            config={feeChartConfig}
            className="h-60"
            ariaLabel="Biểu đồ cấu trúc chi phí sàn TMĐT"
          />
        </div>
      </div>

      {/* 6. Enterprise 5-Region Side-by-Side Readiness Matrix */}
      <div className="enterprise-card rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 mono">
              MULTI-MARKET BENCHMARK
            </span>
            <h2 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 mt-1">
              <Globe2 className="w-4 h-4 text-indigo-600 shrink-0" />
              So sánh Hiệu quả 5 Thị trường Trọng điểm (trên{' '}
              {filteredSkus.length} SKU đang lọc)
            </h2>
            <p className="text-xs text-slate-500">
              Đánh giá biên đóng góp, thuế nhập khẩu &amp; mức độ sẵn sàng mở
              rộng đa quốc gia
            </p>
          </div>
          <button
            type="button"
            onClick={onGotoTax}
            className="text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
          >
            Mở ma trận Thuế &amp; Tỷ giá →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {(['US', 'EU', 'UK', 'CA', 'AU'] as RegionCode[]).map((rCode) => {
            const info = REGION_INFO[rCode];
            const avgM = filteredSkus.length
              ? filteredSkus.reduce(
                  (a, s) =>
                    a + getEffectiveSkuMetrics(s, rCode, activeTier).marginPct,
                  0
                ) / filteredSkus.length
              : 0;
            const avgP = filteredSkus.length
              ? filteredSkus.reduce(
                  (a, s) =>
                    a + getEffectiveSkuMetrics(s, rCode, activeTier).profit,
                  0
                ) / filteredSkus.length
              : 0;
            const isCurrent = rCode === region;
            return (
              <div
                key={rCode}
                className={`rounded-xl border p-3.5 transition ${
                  isCurrent
                    ? 'border-teal-500 bg-teal-50/40 shadow-xs'
                    : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="text-xs font-extrabold text-slate-900 mono">
                    {info.name}
                  </span>
                  {isCurrent && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-700 text-white mono">
                      ACTIVE
                    </span>
                  )}
                </div>
                <div className="text-lg font-extrabold mono text-slate-900">
                  {avgM.toFixed(1)}%
                </div>
                <div className="text-xs text-slate-600 mono">
                  +${avgP.toFixed(2)}/đơn · Thuế NK giả định{' '}
                  {MARKET_PROFILES[rCode].defaultDutyPct}%
                  {MARKET_PROFILES[rCode].vatGstPct > 0
                    ? ` · VAT/GST ${MARKET_PROFILES[rCode].vatGstPct}%`
                    : ''}
                </div>
                <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      avgM >= 18
                        ? 'bg-emerald-500'
                        : avgM >= 12
                          ? 'bg-teal-500'
                          : 'bg-amber-500'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(10, avgM * 2.5))}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
