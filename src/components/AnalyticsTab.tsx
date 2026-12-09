'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ChartCanvas } from '@/components/ChartCanvas';
import { CustomSlider, CustomSwitch } from '@/components/ui/CustomControls';
import { REGION_INFO } from '@/lib/market-data';
import { getEffectiveSkuMetrics, getSkuScore } from '@/lib/calculations';
import { SCENARIO_DUTY_PCT, unitEconomics } from '@/lib/economics';
import type {
  PriceTier,
  QuarterCode,
  RegionCode,
  SkuItem,
  TimeMode,
} from '@/types/mmo';

interface AnalyticsTabProps {
  filteredSkus: SkuItem[];
  region: RegionCode;
  timeMode: TimeMode;
  quarter: QuarterCode;
  month: number;
  priceTiers: PriceTier[];
  activeTier: PriceTier | null;
}

export function AnalyticsTab({
  filteredSkus,
  region,
  timeMode,
  quarter,
  month,
  priceTiers,
  activeTier,
}: AnalyticsTabProps) {
  const [simAov, setSimAov] = useState(49.99);
  const [simGm, setSimGm] = useState(60);
  const [simCac, setSimCac] = useState(25);
  const [simFreq, setSimFreq] = useState(2.4);
  const [simLife, setSimLife] = useState(1.5);
  const [useBundle, setUseBundle] = useState(false);
  const [useFreeShip, setUseFreeShip] = useState(false);
  const [useRetention, setUseRetention] = useState(true);

  const reg = REGION_INFO[region];

  let effAov = simAov || 1;
  if (useBundle) effAov *= 1.2;
  if (useFreeShip) effAov *= 1.15;
  const effFreq = useRetention ? (simFreq || 1) * 1.25 : simFreq || 1;
  const gmPct = (simGm || 1) / 100;
  const cac = simCac || 1;
  const life = simLife || 1;

  const ltvGross = effAov * gmPct * effFreq * life;
  const ratio = cac > 0 ? ltvGross / cac : 0;
  const monthlyContrib = effAov * gmPct * (effFreq / 12);
  const paybackMonths = monthlyContrib > 0 ? cac / monthlyContrib : 0;

  const opportunityChartConfig = useMemo<ChartConfiguration>(() => {
    const bubbleData = filteredSkus.map((sku) => {
      const m = getEffectiveSkuMetrics(sku, region, activeTier);
      return {
        x: Number(m.marginPct.toFixed(1)),
        y: getSkuScore(sku, region, timeMode, quarter, month),
        r: Math.max(5, Math.min(18, m.price / 4.5)),
        label: sku.name,
        comp: sku.competition || 'Trung bình',
        price: m.price,
      };
    });

    return {
      type: 'bubble',
      data: {
        datasets: [
          {
            label: 'Cạnh tranh Thấp',
            data: bubbleData.filter((d) => d.comp === 'Thấp'),
            backgroundColor: 'rgba(13, 148, 136, 0.72)',
            borderColor: '#0F766E',
          },
          {
            label: 'Cạnh tranh Trung bình',
            data: bubbleData.filter((d) => d.comp === 'Trung bình'),
            backgroundColor: 'rgba(79, 70, 229, 0.65)',
            borderColor: '#4338CA',
          },
          {
            label: 'Cạnh tranh Cao',
            data: bubbleData.filter((d) => d.comp === 'Cao'),
            backgroundColor: 'rgba(245, 158, 11, 0.70)',
            borderColor: '#D97706',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const p = ctx.raw as {
                  label: string;
                  x: number;
                  y: number;
                  price: number;
                };
                return `${p.label} | Lãi ròng: ${p.x}% | Điểm mùa: ${p.y}/100 | Giá: $${Number(p.price).toFixed(2)}`;
              },
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: 'Biên đóng góp sau Thuế & Ads (%)' },
          },
          y: {
            min: 65,
            max: 102,
            title: { display: true, text: 'Điểm nhu cầu Mùa vụ (/100)' },
          },
        },
      },
    };
  }, [filteredSkus, region, activeTier, timeMode, quarter, month]);

  const cohortChartConfig = useMemo<ChartConfiguration>(() => {
    const months = Array.from({ length: 12 }, (_, i) => 'T' + (i + 1));
    const totalCac100 = cac * 100;
    const cumProfit = months.map((_, idx) => {
      const ordersByMonth = 1 + ((effFreq - 1) / 11) * idx;
      return Math.round(100 * effAov * gmPct * ordersByMonth);
    });
    const cacLine = months.map(() => Math.round(totalCac100));

    return {
      type: 'line',
      data: {
        labels: months,
        datasets: [
          {
            label: 'Lãi gộp tích lũy (100 khách)',
            data: cumProfit,
            borderColor: '#0D9488',
            backgroundColor: 'rgba(13, 148, 136, 0.12)',
            fill: true,
            tension: 0.3,
            borderWidth: 2.5,
          },
          {
            label: 'Tổng chi phí CAC (100 khách)',
            data: cacLine,
            borderColor: '#E11D48',
            borderDash: [6, 4],
            borderWidth: 2,
            pointRadius: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            ticks: { callback: (v) => '$' + Number(v).toLocaleString() },
          },
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 12, font: { size: 11 } },
          },
        },
      },
    };
  }, [cac, effAov, effFreq, gmPct]);

  const adsLevels = [12, 16, 20, 25, 30];

  return (
    <div className="space-y-6">
      {/* Opportunity Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 mono">
              DATA ANALYST · PORTFOLIO MATRIX
            </span>
            <SectionTitle
              as="h2"
              icon="chart"
              className="text-sm sm:text-base font-bold text-slate-900 mt-1"
            >
              Ma trận Cơ hội Ngách hàng: Biên đóng góp (%) vs Điểm nhu cầu Mùa
              vụ
            </SectionTitle>
            <p className="text-xs text-slate-500">
              Kích thước bong bóng = Giá bán (AOV) · Màu sắc = Mức cạnh tranh.
              Vùng góc trên bên phải là &quot;Sweet Spot&quot; ưu tiên scale.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium shrink-0">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600" /> Thấp
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" /> Trung
              bình
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Cao
            </span>
          </div>
        </div>
        <ChartCanvas
          config={opportunityChartConfig}
          className="h-80"
          ariaLabel="Ma trận bong bóng cơ hội ngách hàng"
        />
      </div>

      {/* LTV:CAC & Cohort Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div>
            <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 mono">
              BA / GROWTH · LTV:CAC SIMULATOR
            </span>
            <SectionTitle
              as="h2"
              icon="chart"
              className="text-sm sm:text-base font-bold text-slate-900 mt-1"
            >
              Mô phỏng LTV:CAC &amp; Thời gian hoàn vốn (Payback)
            </SectionTitle>
            <p className="text-xs text-slate-500">
              Chuẩn DTC khỏe mạnh 2026: Margin-Adjusted LTV:CAC ≥ 3:1 &amp;
              Payback &lt; 6–12 tháng.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label
                htmlFor="sim-aov"
                className="block font-semibold text-slate-600 mb-1"
              >
                AOV ban đầu ($)
              </label>
              <input
                type="number"
                id="sim-aov"
                value={simAov}
                min={5}
                step={1}
                onChange={(e) => setSimAov(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="sim-gm"
                className="block font-semibold text-slate-600 mb-1"
              >
                Biên gộp Gross Margin (%)
              </label>
              <input
                type="number"
                id="sim-gm"
                value={simGm}
                min={15}
                max={90}
                step={1}
                onChange={(e) => setSimGm(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="sim-cac"
                className="block font-semibold text-slate-600 mb-1"
              >
                Chi phí CAC ($ / khách)
              </label>
              <input
                type="number"
                id="sim-cac"
                value={simCac}
                min={1}
                step={1}
                onChange={(e) => setSimCac(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div>
              <label
                htmlFor="sim-freq"
                className="block font-semibold text-slate-600 mb-1"
              >
                Số đơn / năm / khách
              </label>
              <input
                type="number"
                id="sim-freq"
                value={simFreq}
                min={1}
                max={12}
                step={0.2}
                onChange={(e) => setSimFreq(parseFloat(e.target.value) || 0)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono"
              />
            </div>
            <div className="col-span-2">
              <CustomSlider
                label="Vòng đời khách hàng (Năm)"
                value={simLife}
                min={0.5}
                max={3}
                step={0.25}
                displayValue={`${simLife} năm`}
                onChange={setSimLife}
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="text-xs font-bold text-slate-800">
              Đòn bẩy tăng trưởng không tốn thêm Ads (2026):
            </div>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <CustomSwitch
                checked={useBundle}
                onChange={setUseBundle}
                label="Bán Combo / Bundle"
              />
              <span className="mono text-xs font-semibold text-teal-700">
                +20% AOV
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <CustomSwitch
                checked={useFreeShip}
                onChange={setUseFreeShip}
                label="Ngưỡng Free Ship (+15% AOV)"
              />
              <span className="mono text-xs font-semibold text-teal-700">
                +15% AOV
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <CustomSwitch
                checked={useRetention}
                onChange={setUseRetention}
                label="Chuỗi Email/SMS 30 ngày"
              />
              <span className="mono text-xs font-semibold text-teal-700">
                +25% Tái mua
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">AOV Sau đòn bẩy</div>
              <div className="text-base font-extrabold text-slate-900 mono mt-0.5">
                ${effAov.toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">
                LTV (Theo Lãi gộp)
              </div>
              <div className="text-base font-extrabold text-teal-700 mono mt-0.5">
                ${ltvGross.toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">Tỷ lệ LTV : CAC</div>
              <div className="text-base font-extrabold text-teal-700 mono mt-0.5">
                {ratio.toFixed(2)} : 1
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] text-slate-500">Hoàn vốn CAC</div>
              <div className="text-base font-extrabold text-indigo-700 mono mt-0.5">
                {paybackMonths.toFixed(1)} tháng
              </div>
            </div>
          </div>

          <div
            className={`text-xs font-semibold px-3.5 py-2.5 rounded-xl border text-center ${
              ratio >= 3
                ? 'bg-teal-50 text-teal-900 border-teal-200'
                : ratio >= 1.5
                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                  : 'bg-rose-50 text-rose-900 border-rose-200'
            }`}
          >
            {ratio >= 3
              ? `KHỎE MẠNH (${ratio.toFixed(2)}:1): Đạt chuẩn DTC ≥ 3:1. Hoàn vốn CAC sau ${paybackMonths.toFixed(1)} tháng — đủ dư địa scale ngân sách Ads.`
              : ratio >= 1.5
                ? `TRUNG BÌNH (${ratio.toFixed(2)}:1): Hãy bật thêm đòn bẩy Combo (+20% AOV) hoặc nâng tệp giá lên $79.99+ để vượt 3:1.`
                : `RỦI RO CẤU TRÚC (${ratio.toFixed(2)}:1): Chi phí CAC quá cao so với lợi nhuận gộp. Cần giảm CAC hoặc tăng AOV ngay.`}
          </div>

          <div>
            <div className="text-xs font-bold text-slate-800 mb-2">
              Biểu đồ Lợi nhuận gộp Tích lũy 12 tháng trên 100 khách hàng mới
              (so với Tổng CAC)
            </div>
            <ChartCanvas
              config={cohortChartConfig}
              className="h-56"
              ariaLabel="Biểu đồ lợi nhuận gộp tích lũy 12 tháng"
            />
          </div>
        </div>
      </div>

      {/* Dynamic Sensitivity Heatmap */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <SectionTitle
              as="h2"
              icon="chart"
              className="text-sm sm:text-base font-bold text-slate-900"
            >
              Bảng Phân tích Độ nhạy Biên đóng góp theo Mức giá Tệp khách hàng
              (Khu vực {reg.name})
            </SectionTitle>
            <p className="text-xs text-slate-500">
              Tự động cập nhật theo toàn bộ các mức giá bạn đã thiết lập
              ($19.99, $49.99, $79.99, $99.99, $119.99, $149.99+ và các mức bạn
              thêm mới).
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-center border-collapse text-xs mono">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="py-2.5 px-3 text-left text-slate-600">
                  Phân khúc Giá (AOV) \ Ads %
                </th>
                {adsLevels.map((a) => (
                  <th key={a} className="py-2.5 px-3 text-slate-700">
                    Ads {a}%
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {priceTiers.map((t) => {
                const aov = Number(t.price) || 19.99;
                const cogs = aov * ((Number(t.cogsPct) || 22) / 100);
                const fulfill = Number(t.fulfill) || 5.0;
                return (
                  <tr key={t.id}>
                    <td className="py-2.5 px-3 text-left font-bold text-slate-900 bg-slate-50 whitespace-nowrap">
                      ${aov.toFixed(2)}{' '}
                      <span className="font-sans font-normal text-[11px] text-slate-500">
                        ({t.label})
                      </span>
                    </td>
                    {adsLevels.map((ads) => {
                      const margin = unitEconomics({
                        price: aov,
                        cogs,
                        shipping: fulfill,
                        dutyPct: SCENARIO_DUTY_PCT,
                        platformPct: 12,
                        returnPct: 5,
                        adCost: (aov * ads) / 100,
                      }).marginPct;
                      const cls =
                        margin >= 18
                          ? 'bg-emerald-50 text-emerald-800 font-bold'
                          : margin >= 5
                            ? 'bg-amber-50 text-amber-800 font-semibold'
                            : 'bg-rose-50 text-rose-700 font-bold';
                      return (
                        <td key={ads} className={`py-2.5 px-3 ${cls}`}>
                          {margin.toFixed(1)}%
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Enterprise Stress-Test Scenarios */}
      <div className="enterprise-card rounded-2xl p-5">
        <div className="mb-4">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 mono">
            STRESS TEST · DOWNSIDE PROTECTION
          </span>
          <SectionTitle
            as="h2"
            icon="chart"
            className="text-sm sm:text-base font-bold text-slate-900 mt-1"
          >
            Kiểm thử Sức bền Danh mục ({filteredSkus.length} SKU tại {reg.name})
          </SectionTitle>
          <p className="text-xs text-slate-500">
            Mô phỏng biên đóng góp trung bình khi thị trường gặp biến động xấu
            (CPM Q4 tăng, Thuế tăng, Tỷ lệ hoàn tăng)
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: 'Kịch bản Chuẩn (Base Case)',
              badge: 'Hiện tại',
              adsDelta: 0,
              costDeltaPct: 0,
              tone: 'border-teal-200 bg-teal-50/40',
            },
            {
              title: 'Bão CPM Q4 (+5% Ads Cost)',
              badge: 'Áp lực Ads',
              adsDelta: 5,
              costDeltaPct: 0,
              tone: 'border-amber-200 bg-amber-50/40',
            },
            {
              title: 'Sốc Thuế + Hoàn trả (+6% Chi phí)',
              badge: 'Stress Cực đại',
              adsDelta: 3,
              costDeltaPct: 3,
              tone: 'border-rose-200 bg-rose-50/40',
            },
          ].map((sc) => {
            const avgMargin = filteredSkus.length
              ? filteredSkus.reduce((acc, s) => {
                  const m = getEffectiveSkuMetrics(s, region, activeTier);
                  return acc + (m.marginPct - sc.adsDelta - sc.costDeltaPct);
                }, 0) / filteredSkus.length
              : 0;
            const profitableCount = filteredSkus.filter((s) => {
              const m = getEffectiveSkuMetrics(s, region, activeTier);
              return m.marginPct - sc.adsDelta - sc.costDeltaPct >= 10;
            }).length;

            return (
              <div
                key={sc.title}
                className={`rounded-xl border p-4 ${sc.tone}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-bold text-slate-900">
                    {sc.title}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 mono">
                    {sc.badge}
                  </span>
                </div>
                <div
                  className={`text-2xl font-extrabold mono ${
                    avgMargin >= 15
                      ? 'text-emerald-700'
                      : avgMargin >= 8
                        ? 'text-amber-700'
                        : 'text-rose-700'
                  }`}
                >
                  {avgMargin.toFixed(1)}%
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  <strong className="mono text-slate-900">
                    {profitableCount}/{filteredSkus.length}
                  </strong>{' '}
                  SKU vẫn giữ được biên đóng góp ≥ 10%
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
