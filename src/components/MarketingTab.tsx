'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { MarketingFunnel } from '@/components/workspace/MarketingFunnel';
import { ChartCanvas } from '@/components/ChartCanvas';
import { CustomSlider } from '@/components/ui/CustomControls';
import { AD_BENCHMARK_ROWS, CREATIVE_BENCHMARKS } from '@/lib/market-data';
import type { ImportedAdsSummary } from '@/types/mmo';

interface MarketingTabProps {
  importedAdsSummary: ImportedAdsSummary | null;
}

export function MarketingTab({ importedAdsSummary }: MarketingTabProps) {
  const [beAov, setBeAov] = useState(49.99);
  const [beCm, setBeCm] = useState(56);
  const [beRet, setBeRet] = useState(5);

  // Multi-channel MER Budget Allocator
  const [monthlyBudget, setMonthlyBudget] = useState(15000);
  const [pctTikTokShop, setPctTikTokShop] = useState(40);
  const [pctMeta, setPctMeta] = useState(30);
  const [pctGooglePmax, setPctGooglePmax] = useState(20);
  const [pctSpark, setPctSpark] = useState(10);

  const totalWeight = pctTikTokShop + pctMeta + pctGooglePmax + pctSpark || 1;
  const chStats = [
    {
      name: 'TikTok Shop Native',
      w: pctTikTokShop / totalWeight,
      roas: 3.8,
      cpa: 16.5,
    },
    {
      name: 'Meta Ads (FB/IG)',
      w: pctMeta / totalWeight,
      roas: 1.88,
      cpa: 31.0,
    },
    {
      name: 'Google PMax',
      w: pctGooglePmax / totalWeight,
      roas: 3.27,
      cpa: 28.14,
    },
    {
      name: 'TikTok Spark Ads',
      w: pctSpark / totalWeight,
      roas: 3.2,
      cpa: 19.5,
    },
  ];
  const projectedAdRev = chStats.reduce(
    (a, c) => a + monthlyBudget * c.w * c.roas,
    0
  );
  const projectedOrders = Math.round(
    chStats.reduce((a, c) => a + (monthlyBudget * c.w) / c.cpa, 0)
  );
  const blendedRoas = monthlyBudget > 0 ? projectedAdRev / monthlyBudget : 0;
  const blendedCpa = projectedOrders > 0 ? monthlyBudget / projectedOrders : 0;

  const cmRatio = (beCm || 0) / 100;
  const retRatio = (beRet || 0) / 100;
  const effectiveCm = (1 - retRatio) * cmRatio;
  const beCpa = (beAov || 0) * effectiveCm;
  const beRoas = effectiveCm > 0 ? 1 / effectiveCm : 0;
  const targetCpa = Math.max(
    0,
    (beAov || 0) * ((1 - retRatio) * cmRatio - 0.2)
  );

  const adsChartConfig = useMemo<ChartConfiguration>(
    () => ({
      type: 'bar',
      data: {
        labels: [
          'TikTok DPA',
          'TikTok Shop',
          'Google PMax',
          'TikTok Spark',
          'Bing Ads',
          'Meta Ads',
          'TikTok Web',
        ],
        datasets: [
          {
            label: 'ROAS trung vị (x)',
            data: [4.8, 3.8, 3.27, 3.2, 2.5, 1.88, 1.51],
            backgroundColor: '#0D9488',
            borderRadius: 6,
            yAxisID: 'y',
          },
          {
            label: 'CPA ước tính ($)',
            data: [14.0, 16.5, 28.14, 19.5, 38.5, 31.0, 17.07],
            backgroundColor: '#4F46E5',
            borderRadius: 6,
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
            title: { display: true, text: 'ROAS (x)' },
          },
          y1: {
            type: 'linear',
            position: 'right',
            beginAtZero: true,
            grid: { drawOnChartArea: false },
            title: { display: true, text: 'CPA ($)' },
          },
        },
        plugins: { legend: { position: 'bottom' } },
      },
    }),
    []
  );

  return (
    <div className="space-y-6">
      <MarketingFunnel imported={importedAdsSummary} />
      {importedAdsSummary && (
        <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-bold text-teal-900 mono uppercase">
              DỮ LIỆU QUẢNG CÁO THỰC TẾ ĐÃ NẠP (ADS MANAGER)
            </span>
            <span className="text-xs text-teal-700 font-medium">
              Nguồn: {importedAdsSummary.source} ({importedAdsSummary.rows}{' '}
              chiến dịch)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <div className="bg-white rounded-xl p-2.5 border border-teal-200">
              <div className="text-[11px] text-slate-500">Tổng Chi tiêu</div>
              <div className="font-bold mono text-slate-900">
                ${importedAdsSummary.spend.toFixed(2)}
              </div>
            </div>
            <div className="bg-white rounded-xl p-2.5 border border-teal-200">
              <div className="text-[11px] text-slate-500">Đơn hàng</div>
              <div className="font-bold mono text-slate-900">
                {importedAdsSummary.availableMetrics &&
                !importedAdsSummary.availableMetrics.includes('purchases')
                  ? 'N/A'
                  : importedAdsSummary.purchases}
              </div>
            </div>
            <div className="bg-white rounded-xl p-2.5 border border-teal-200">
              <div className="text-[11px] text-slate-500">CPA từ tệp nhập</div>
              <div className="font-bold mono text-teal-800">
                {importedAdsSummary.purchases > 0 &&
                (!importedAdsSummary.availableMetrics ||
                  importedAdsSummary.availableMetrics.includes('purchases'))
                  ? `$${importedAdsSummary.cpa.toFixed(2)}`
                  : 'N/A'}
              </div>
            </div>
            <div className="bg-white rounded-xl p-2.5 border border-teal-200">
              <div className="text-[11px] text-slate-500">ROAS từ tệp nhập</div>
              <div className="font-bold mono text-teal-800">
                {importedAdsSummary.spend > 0 &&
                (!importedAdsSummary.availableMetrics ||
                  importedAdsSummary.availableMetrics.includes('revenue'))
                  ? `${importedAdsSummary.roas.toFixed(2)}x`
                  : 'N/A'}
              </div>
            </div>
            <div className="bg-white rounded-xl p-2.5 border border-teal-200">
              <div className="text-[11px] text-slate-500">CPC trung bình</div>
              <div className="font-bold mono text-slate-900">
                {(importedAdsSummary.clicks ?? 0) > 0
                  ? `$${importedAdsSummary.cpc.toFixed(2)}`
                  : 'N/A'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Funnel Cost Chain */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <SectionTitle
              as="h2"
              icon="marketing"
              className="text-sm sm:text-base font-bold text-slate-900"
            >
              Chuỗi Chi phí Toàn Phễu TMĐT 2026 (Full-Funnel Cost Chain)
            </SectionTitle>
            <p className="text-xs text-slate-500">
              Tham chiếu ngành bên ngoài (Statista Mobile Share, Baymard Cart
              Abandonment 70.22%, NRF Returns ~19.3%, CHEQ IVT) — chỉ dùng làm
              ngưỡng đối chiếu, không phải số đo trực tiếp từ cửa hàng của bạn.
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 mono">
            CAC tăng +40–60% (2023–2025)
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              1. Mobile Traffic
            </div>
            <div className="text-lg font-extrabold text-slate-900 mono mt-0.5">
              84.4%
            </div>
            <div className="text-[11px] text-slate-600 mt-1">
              CVR 1.8–2.87% (Desktop 3.2–4.51%)
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              2. TikTok Shop CVR
            </div>
            <div className="text-lg font-extrabold text-teal-700 mono mt-0.5">
              4.2%
            </div>
            <div className="text-[11px] text-slate-600 mt-1">
              Gấp 2.3x so với off-platform (1.8%)
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              3. Bỏ giỏ (Cart)
            </div>
            <div className="text-lg font-extrabold text-amber-700 mono mt-0.5">
              70.22%
            </div>
            <div className="text-[11px] text-slate-600 mt-1">
              40% bỏ do phí ship/thuế ẩn
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              4. SMS Recovery
            </div>
            <div className="text-lg font-extrabold text-teal-700 mono mt-0.5">
              24.6–39.4%
            </div>
            <div className="text-[11px] text-slate-600 mt-1">
              Vượt trội Email (5–10%); Flow = 41% DT
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              5. Hoàn hàng TB
            </div>
            <div className="text-lg font-extrabold text-rose-700 mono mt-0.5">
              19.3%
            </div>
            <div className="text-[11px] text-slate-600 mt-1">
              Luôn trích 5–10% quỹ hoàn khi chạy
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              6. Click ảo (IVT)
            </div>
            <div className="text-lg font-extrabold text-rose-700 mono mt-0.5">
              8.44%
            </div>
            <div className="text-[11px] text-slate-600 mt-1">
              TikTok US · Luôn chạy tối ưu Purchase
            </div>
          </div>
        </div>
      </div>

      {/* ROAS vs CPA Chart + Break-Even Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <SectionTitle
            as="h2"
            icon="marketing"
            className="text-sm sm:text-base font-bold text-slate-900"
          >
            So sánh Hiệu quả Kênh Ads TMĐT 2026 (ROAS vs CPA)
          </SectionTitle>
          <p className="text-xs text-slate-500 mb-3">
            Nguồn: Triple Whale (Aug 2025–Jul 2026), Benchmarketing,
            AdAdvisor/WordStream (Oct 2026)
          </p>
          <ChartCanvas
            config={adsChartConfig}
            className="h-72"
            ariaLabel="Biểu đồ so sánh ROAS và CPA các kênh quảng cáo 2026"
          />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div>
            <SectionTitle
              as="h2"
              icon="marketing"
              className="text-sm sm:text-base font-bold text-slate-900"
            >
              Máy tính Break-Even CPA &amp; ROAS Nhanh (Media Buyer)
            </SectionTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Kiểm tra ngay ngưỡng tắt/scale camp theo từng mức AOV
            </p>

            <div className="grid grid-cols-3 gap-3 mt-4 text-xs">
              <div>
                <label
                  htmlFor="be-aov"
                  className="block font-semibold text-slate-600 mb-1"
                >
                  AOV ($)
                </label>
                <input
                  type="number"
                  id="be-aov"
                  value={beAov}
                  min={5}
                  step={1}
                  onChange={(e) => setBeAov(parseFloat(e.target.value) || 0)}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono font-semibold"
                />
              </div>
              <div>
                <label
                  htmlFor="be-cm"
                  className="block font-semibold text-slate-600 mb-1"
                >
                  Biên trước Ads (%)
                </label>
                <input
                  type="number"
                  id="be-cm"
                  value={beCm}
                  min={10}
                  max={90}
                  step={1}
                  onChange={(e) => setBeCm(parseFloat(e.target.value) || 0)}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono font-semibold"
                />
              </div>
              <div>
                <label
                  htmlFor="be-ret"
                  className="block font-semibold text-slate-600 mb-1"
                >
                  Tỷ lệ hoàn (%)
                </label>
                <input
                  type="number"
                  id="be-ret"
                  value={beRet}
                  min={0}
                  max={30}
                  step={1}
                  onChange={(e) => setBeRet(parseFloat(e.target.value) || 0)}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 mono font-semibold"
                />
              </div>
            </div>

            <div className="mt-4 bg-slate-900 text-slate-100 rounded-xl p-4 grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-[11px] text-slate-400">CPA Hòa vốn</div>
                <div className="text-lg font-extrabold text-teal-400 mono mt-0.5">
                  ${beCpa.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">ROAS Hòa vốn</div>
                <div className="text-lg font-extrabold text-amber-300 mono mt-0.5">
                  {beRoas > 0 ? `${beRoas.toFixed(2)}x` : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  Target CPA (Lãi 20%)
                </div>
                <div className="text-lg font-extrabold text-emerald-400 mono mt-0.5">
                  ${targetCpa.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-teal-50/70 border border-teal-200">
              <div className="font-bold text-teal-900">Hook 2 giây đầu</div>
              <p className="text-slate-600 mt-0.5">
                Giảm 30% CPM &amp; gấp 2x tỷ lệ xem hết; mở bằng sản phẩm đang
                hoạt động.
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200">
              <div className="font-bold text-indigo-900">
                UGC &amp; Spark Ads
              </div>
              <p className="text-slate-600 mt-0.5">
                UGC tăng 1.8x CVR so với studio; Spark Ads giảm 10–15% CPM (ROAS
                ~3.2x).
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 7-Channel Ad Benchmark Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <SectionTitle
          as="h2"
          icon="marketing"
          className="text-sm sm:text-base font-bold text-slate-900 mb-3"
        >
          Bảng Chuẩn Chỉ số 7 Kênh &amp; Định dạng Quảng cáo TMĐT 2026
        </SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500 uppercase mono">
                <th className="py-2 pr-3">Kênh / Định dạng</th>
                <th className="py-2 pr-3">CPM trung vị</th>
                <th className="py-2 pr-3">CPC</th>
                <th className="py-2 pr-3">CTR</th>
                <th className="py-2 pr-3">CVR</th>
                <th className="py-2 pr-3">CPA</th>
                <th className="py-2 pr-3">ROAS</th>
                <th className="py-2">Vai trò &amp; Lưu ý 2026</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {AD_BENCHMARK_ROWS.map((row) => (
                <tr key={row.channel}>
                  <td className="py-2.5 pr-3 font-semibold">{row.channel}</td>
                  <td className="mono pr-3">{row.cpm}</td>
                  <td className="mono pr-3">{row.cpc}</td>
                  <td className="mono pr-3">{row.ctr}</td>
                  <td className={`mono pr-3 ${row.cvrTone}`}>{row.cvr}</td>
                  <td className="mono pr-3">{row.cpa}</td>
                  <td className={`mono pr-3 ${row.roasTone}`}>{row.roas}</td>
                  <td className="text-slate-600">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Multi-Channel Budget Allocator & Blended MER */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 enterprise-card rounded-2xl p-5 space-y-4">
          <div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 mono">
              MEDIA MIX MODELING
            </span>
            <SectionTitle
              as="h2"
              icon="marketing"
              className="text-sm sm:text-base font-bold text-slate-900 mt-1"
            >
              Phân bổ Ngân sách Đa kênh &amp; Mô phỏng Blended MER
            </SectionTitle>
            <p className="text-xs text-slate-500">
              Cân bằng tỷ trọng giữa các kênh kéo chuyển đổi nhanh (TikTok Shop)
              và kênh nuôi phễu bền vững (Meta / Google PMax)
            </p>
          </div>

          <CustomSlider
            label="Tổng Ngân sách Ads / Tháng"
            value={monthlyBudget}
            min={2000}
            max={100000}
            step={1000}
            displayValue={`$${monthlyBudget.toLocaleString()}`}
            onChange={setMonthlyBudget}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <CustomSlider
              label="TikTok Shop Native (3.8x)"
              value={pctTikTokShop}
              min={0}
              max={100}
              step={5}
              displayValue={`${Math.round((pctTikTokShop / totalWeight) * 100)}%`}
              onChange={setPctTikTokShop}
            />
            <CustomSlider
              label="Meta Ads FB/IG (1.88x)"
              value={pctMeta}
              min={0}
              max={100}
              step={5}
              displayValue={`${Math.round((pctMeta / totalWeight) * 100)}%`}
              onChange={setPctMeta}
              accent="indigo"
            />
            <CustomSlider
              label="Google PMax (3.27x)"
              value={pctGooglePmax}
              min={0}
              max={100}
              step={5}
              displayValue={`${Math.round((pctGooglePmax / totalWeight) * 100)}%`}
              onChange={setPctGooglePmax}
              accent="amber"
            />
            <CustomSlider
              label="TikTok Spark Ads (3.20x)"
              value={pctSpark}
              min={0}
              max={100}
              step={5}
              displayValue={`${Math.round((pctSpark / totalWeight) * 100)}%`}
              onChange={setPctSpark}
              accent="rose"
            />
          </div>

          <div className="rounded-xl bg-slate-900 text-white p-4 grid grid-cols-3 gap-3 text-center">
            <div>
              <div className="text-[11px] text-slate-400">Blended ROAS</div>
              <div className="text-lg font-extrabold text-teal-400 mono">
                {blendedRoas.toFixed(2)}x
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Blended CPA</div>
              <div className="text-lg font-extrabold text-amber-300 mono">
                ${blendedCpa.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Doanh thu Ads</div>
              <div className="text-lg font-extrabold text-emerald-400 mono">
                ${Math.round(projectedAdRev).toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        {/* Creative Testing Matrix */}
        <div className="lg:col-span-6 enterprise-card rounded-2xl p-5 space-y-3">
          <div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 mono">
              CREATIVE VELOCITY 2026
            </span>
            <SectionTitle
              as="h2"
              icon="marketing"
              className="text-sm sm:text-base font-bold text-slate-900 mt-1"
            >
              Ma trận Định dạng Creative &amp; Chỉ số Chuẩn (Thumbstop / CTR)
            </SectionTitle>
          </div>
          <div className="space-y-2.5">
            {CREATIVE_BENCHMARKS.map((c) => (
              <div
                key={c.format}
                className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    {c.format}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-teal-700 mono">
                    {c.bestChannel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] mono text-slate-600">
                  <span>
                    Hook:{' '}
                    <strong className="text-slate-900">{c.hookWindow}</strong>
                  </span>
                  <span>
                    CTR:{' '}
                    <strong className="text-indigo-700">{c.targetCtr}</strong>
                  </span>
                  <span>
                    Thumbstop:{' '}
                    <strong className="text-emerald-700">
                      {c.thumbstopRate}
                    </strong>
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">{c.angleTip}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
