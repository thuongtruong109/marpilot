'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useMemo } from 'react';
import type { ChartConfiguration } from 'chart.js';
import {
  Download,
  TrendingUp,
  Wallet,
  ShieldAlert,
  Layers,
} from 'lucide-react';
import { ChartCanvas } from '@/components/ChartCanvas';
import { CustomSlider, SegmentedControl } from '@/components/ui/CustomControls';
import {
  buildTwelveMonthForecast,
  getEffectiveSkuMetrics,
} from '@/lib/calculations';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import {
  DEFAULT_FORECAST,
  isForecastSettings,
} from '@/lib/simulation-settings';
import { StorageStatus } from './workspace/StorageStatus';
import { buildScenarioMatrix } from '@/domain/risk/tax-compliance';
import { REGION_INFO } from '@/lib/market-data';
import type { PriceTier, RegionCode, SkuItem } from '@/types/mmo';

interface ForecastTabProps {
  filteredSkus: SkuItem[];
  region: RegionCode;
  activeTier: PriceTier | null;
}

export function ForecastTab({
  filteredSkus,
  region,
  activeTier,
}: ForecastTabProps) {
  const [settings, saveSettings, error, storage] = useLocalWorkspace(
    'marpilot_forecast_v1',
    DEFAULT_FORECAST,
    isForecastSettings
  );
  const {
    startOrders,
    monthlyGrowthPct,
    aov,
    cogsPct,
    fulfillPerOrder,
    adsPct,
    platformFeePct,
    returnPct,
    gatewayReservePct,
    fixedOpexMonthly,
    dutyPct,
    initialCash,
    reserveMonths,
    scenario,
  } = settings;
  const setStartOrders = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      startOrders: value,
      scenario: 'custom',
    }));
  const setMonthlyGrowthPct = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      monthlyGrowthPct: value,
      scenario: 'custom',
    }));
  const setAov = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      aov: value,
      scenario: 'custom',
    }));
  const setCogsPct = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      cogsPct: value,
      scenario: 'custom',
    }));
  const setFulfillPerOrder = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      fulfillPerOrder: value,
      scenario: 'custom',
    }));
  const setAdsPct = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      adsPct: value,
      scenario: 'custom',
    }));
  const setPlatformFeePct = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      platformFeePct: value,
      scenario: 'custom',
    }));
  const setReturnPct = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      returnPct: value,
      scenario: 'custom',
    }));
  const setGatewayReservePct = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      gatewayReservePct: value,
      scenario: 'custom',
    }));
  const setFixedOpexMonthly = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      fixedOpexMonthly: value,
      scenario: 'custom',
    }));
  const setDutyPct = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      dutyPct: value,
      scenario: 'custom',
    }));
  const setInitialCash = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      initialCash: value,
      scenario: 'custom',
    }));
  const setReserveMonths = (value: number) =>
    saveSettings((previous) => ({
      ...previous,
      reserveMonths: value,
      scenario: 'custom',
    }));
  function applyScenario(
    next: 'base' | 'aggressive' | 'conservative' | 'custom'
  ) {
    if (next === 'custom') return;
    const values =
      next === 'aggressive'
        ? {
            startOrders: 800,
            monthlyGrowthPct: 20,
            adsPct: 24,
            gatewayReservePct: 10,
          }
        : next === 'conservative'
          ? {
              startOrders: 250,
              monthlyGrowthPct: 8,
              adsPct: 19,
              gatewayReservePct: 5,
            }
          : {
              startOrders: 450,
              monthlyGrowthPct: 14,
              adsPct: 22,
              gatewayReservePct: 8,
            };
    void saveSettings((previous) => ({
      ...previous,
      ...values,
      scenario: next,
    }));
  }

  const rows = useMemo(
    () =>
      buildTwelveMonthForecast({
        dutyPct,
        initialCash,
        reserveMonths,
        startOrders,
        monthlyGrowthPct,
        aov,
        cogsPct,
        fulfillPerOrder,
        adsPct,
        region,
        platformFeePct,
        returnPct,
        gatewayReservePct,
        fixedOpexMonthly,
      }),
    [
      dutyPct,
      initialCash,
      reserveMonths,
      startOrders,
      monthlyGrowthPct,
      aov,
      cogsPct,
      fulfillPerOrder,
      adsPct,
      region,
      platformFeePct,
      returnPct,
      gatewayReservePct,
      fixedOpexMonthly,
    ]
  );

  const scenarioMatrix = useMemo(
    () =>
      buildScenarioMatrix({
        dutyPct,
        initialCash,
        reserveMonths,
        startOrders,
        monthlyGrowthPct,
        aov,
        cogsPct,
        fulfillPerOrder,
        adsPct,
        region,
        platformFeePct,
        returnPct,
        gatewayReservePct,
        fixedOpexMonthly,
      }),
    [
      dutyPct,
      initialCash,
      reserveMonths,
      startOrders,
      monthlyGrowthPct,
      aov,
      cogsPct,
      fulfillPerOrder,
      adsPct,
      region,
      platformFeePct,
      returnPct,
      gatewayReservePct,
      fixedOpexMonthly,
    ]
  );

  const totals = useMemo(() => {
    const rev = rows.reduce((a, r) => a + r.grossRevenue, 0);
    const ebitda = rows.reduce((a, r) => a + r.operatingProfit, 0);
    const ads = rows.reduce((a, r) => a + r.adSpend, 0);
    const orders = rows.reduce((a, r) => a + r.orders, 0);
    const peakWorkingCap = Math.max(...rows.map((r) => r.workingCapitalNeeded));
    // DAT-4: Ending cash at M12 includes initialCash (closingCash), not just cumulative net cashflow
    const endCash = rows[rows.length - 1]?.closingCash ?? initialCash;
    const netMarginPct = rev > 0 ? (ebitda / rev) * 100 : 0;
    const blendedMer = ads > 0 ? rev / ads : 0;
    return {
      rev,
      ebitda,
      ads,
      orders,
      peakWorkingCap,
      endCash,
      netMarginPct,
      blendedMer,
    };
  }, [rows, initialCash]);

  const minimumCash = Math.min(
    initialCash,
    ...rows.map((row) => row.closingCash)
  );
  const additionalCapital = Math.max(0, -minimumCash);
  const firstShortfall =
    initialCash < 0 ? 0 : rows.findIndex((row) => row.closingCash < 0);
  const runway =
    firstShortfall === -1
      ? 'Ít nhất 12 tháng'
      : `${firstShortfall} tháng trọn vẹn`;
  const portfolioBenchmark = useMemo(() => {
    if (!filteredSkus.length) return null;
    const avgM =
      filteredSkus.reduce(
        (a, s) => a + getEffectiveSkuMetrics(s, region, activeTier).marginPct,
        0
      ) / filteredSkus.length;
    const avgP =
      filteredSkus.reduce(
        (a, s) => a + getEffectiveSkuMetrics(s, region, activeTier).price,
        0
      ) / filteredSkus.length;
    return { avgM, avgP };
  }, [filteredSkus, region, activeTier]);

  const forecastChartConfig = useMemo<ChartConfiguration>(
    () => ({
      type: 'bar',
      data: {
        labels: rows.map((r) => r.label),
        datasets: [
          {
            label: 'Doanh thu gộp ($)',
            data: rows.map((r) => Math.round(r.grossRevenue)),
            backgroundColor: 'rgba(13, 148, 136, 0.22)',
            borderColor: '#0D9488',
            borderWidth: 1.5,
            borderRadius: 6,
            yAxisID: 'y',
          },
          {
            label: 'Lợi nhuận hoạt động EBITDA ($)',
            data: rows.map((r) => Math.round(r.operatingProfit)),
            type: 'line',
            borderColor: '#4F46E5',
            backgroundColor: 'rgba(79, 70, 229, 0.12)',
            borderWidth: 2.5,
            tension: 0.35,
            pointRadius: 3,
            yAxisID: 'y1',
          },
          {
            label: 'Dòng tiền lũy kế ($)',
            data: rows.map((r) => Math.round(r.cumulativeCashflow)),
            type: 'line',
            borderColor: '#059669',
            borderDash: [5, 4],
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 2.5,
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom' },
        },
        scales: {
          y: {
            type: 'linear',
            position: 'left',
            title: { display: true, text: 'Doanh thu ($)' },
            ticks: { callback: (v) => `$${Number(v).toLocaleString()}` },
          },
          y1: {
            type: 'linear',
            position: 'right',
            grid: { drawOnChartArea: false },
            title: { display: true, text: 'Lợi nhuận & Cashflow ($)' },
            ticks: { callback: (v) => `$${Number(v).toLocaleString()}` },
          },
        },
      },
    }),
    [rows]
  );

  function exportForecastCsv() {
    const header = [
      'Month',
      'Orders',
      'GrossRevenue_USD',
      'LandedCOGS_USD',
      'AdSpend_USD',
      'DutyPlatformFixed_USD',
      'OperatingProfit_USD',
      'NetCashflow_USD',
      'CumulativeCashflow_USD',
      'ClosingCash_USD',
      'WorkingCapitalPeak_USD',
    ];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.label,
          r.orders,
          r.grossRevenue.toFixed(2),
          r.landedCogs.toFixed(2),
          r.adSpend.toFixed(2),
          r.platformAndTax.toFixed(2),
          r.operatingProfit.toFixed(2),
          r.netCashflow.toFixed(2),
          r.cumulativeCashflow.toFixed(2),
          r.closingCash.toFixed(2),
          r.workingCapitalNeeded.toFixed(2),
        ].join(',')
      ),
    ];
    const blob = new Blob(['\ufeff' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `enterprise_pnl_12m_${region}_2026.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <StorageStatus
        error={error}
        ready={storage.ready}
        saving={storage.saving}
        onRetry={storage.retry}
      />
      <div className="enterprise-card rounded-2xl p-4 grid sm:grid-cols-2 gap-3">
        <label className="workspace-label">
          Tiền mặt đầu kỳ USD
          <input
            type="number"
            className="workspace-input"
            step="0.01"
            value={initialCash}
            onChange={(event) => setInitialCash(Number(event.target.value))}
          />
        </label>
        <label className="workspace-label">
          Tháng giữ dự phòng thanh toán
          <input
            type="number"
            className="workspace-input"
            min={0}
            max={12}
            step={1}
            value={reserveMonths}
            onChange={(event) =>
              setReserveMonths(
                Math.min(
                  12,
                  Math.max(0, Math.round(Number(event.target.value)))
                )
              )
            }
          />
        </label>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ['Tiền mặt thấp nhất', `$${minimumCash.toFixed(2)}`],
          [
            'Vốn bổ sung tối thiểu để không âm tiền',
            `$${additionalCapital.toFixed(2)}`,
          ],
          ['Runway theo kịch bản', runway],
          [
            'Dự phòng còn bị giữ cuối kỳ',
            `$${(rows.at(-1)?.reserveBalance ?? 0).toFixed(2)}`,
          ],
        ].map(([label, value]) => (
          <div key={label} className="enterprise-card rounded-xl p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-2 text-sm font-bold mono">{value}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        Vốn bổ sung đo thiếu hụt tiền tích lũy; buffer vốn lưu động là chỉ số
        riêng. Mô hình chưa bao gồm công nợ và lịch tồn kho thực tế. Số dư tiền
        phản ánh tiền đầu kỳ và dự phòng thanh toán.
      </p>
      <label className="workspace-label">
        Thuế NK giả định (% giá vốn; chưa gồm VAT/GST)
        <input
          className="workspace-input max-w-40"
          type="number"
          min={0}
          max={100}
          step={0.1}
          value={dutyPct}
          onChange={(e) =>
            setDutyPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
          }
        />
      </label>
      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="enterprise-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase mono">
            <span>Doanh thu 12 tháng</span>
            <TrendingUp className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 mono mt-1">
            ${Math.round(totals.rev).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {totals.orders.toLocaleString()} đơn · MER{' '}
            {totals.blendedMer.toFixed(2)}x
          </div>
        </div>

        <div className="enterprise-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase mono">
            <span>EBITDA (Lãi ròng 12T)</span>
            <Layers className="w-4 h-4 text-indigo-600" />
          </div>
          <div
            className={`text-xl sm:text-2xl font-extrabold mono mt-1 ${
              totals.ebitda >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            ${Math.round(totals.ebitda).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Biên EBITDA:{' '}
            <strong className="mono">{totals.netMarginPct.toFixed(1)}%</strong>{' '}
            · Thuế NK giả định {dutyPct}% giá vốn
          </div>
        </div>

        <div className="enterprise-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase mono">
            <span>Đỉnh Vốn Lưu Động</span>
            <Wallet className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-amber-700 mono mt-1">
            ${Math.round(totals.peakWorkingCap).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Đã tính Rolling Reserve {gatewayReservePct}% ({reserveMonths} tháng)
          </div>
        </div>

        <div className="enterprise-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase mono">
            <span>Tiền mặt cuối kỳ (T12)</span>
            <ShieldAlert className="w-4 h-4 text-emerald-600" />
          </div>
          <div
            className={`text-xl sm:text-2xl font-extrabold mono mt-1 ${
              totals.endCash >= 0 ? 'text-teal-700' : 'text-rose-700'
            }`}
          >
            ${Math.round(totals.endCash).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {portfolioBenchmark
              ? `SKU lọc hiện tại: AOV TB $${portfolioBenchmark.avgP.toFixed(2)} · Biên ${portfolioBenchmark.avgM.toFixed(1)}%`
              : 'Mô phỏng dòng tiền sau giữ quỹ'}
          </div>
        </div>
      </div>

      {/* Controls + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 enterprise-card rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 mono">
                CFO P&amp;L ENGINE
              </span>
              <SectionTitle
                as="h2"
                icon="sliders"
                className="text-sm sm:text-base font-bold text-slate-900 mt-1"
              >
                Tham số Vận hành &amp; Quy mô
              </SectionTitle>
            </div>
            <SegmentedControl
              value={scenario}
              onChange={applyScenario}
              layoutId="forecast-scenario"
              options={[
                { value: 'conservative', label: 'An toàn' },
                { value: 'base', label: 'Chuẩn' },
                { value: 'aggressive', label: 'Scale' },
                { value: 'custom', label: 'Tùy chỉnh' },
              ]}
            />
          </div>

          <div className="space-y-3.5">
            <CustomSlider
              label="Đơn hàng tháng đầu (T1)"
              value={startOrders}
              min={0}
              max={3000}
              step={50}
              displayValue={`${startOrders} đơn`}
              onChange={setStartOrders}
            />
            <CustomSlider
              label="Tăng trưởng đơn/tháng"
              value={monthlyGrowthPct}
              min={-100}
              max={35}
              step={1}
              displayValue={`${monthlyGrowthPct >= 0 ? '+' : ''}${monthlyGrowthPct}%/tháng`}
              onChange={setMonthlyGrowthPct}
              accent="indigo"
            />
            <CustomSlider
              label="Giá trị đơn TB (AOV)"
              value={aov}
              min={19.99}
              max={179.99}
              step={5}
              displayValue={`$${aov.toFixed(2)}`}
              onChange={setAov}
            />
            <CustomSlider
              label="Giá vốn COGS (%)"
              value={cogsPct}
              min={12}
              max={40}
              step={1}
              displayValue={`${cogsPct}%`}
              onChange={setCogsPct}
              accent="amber"
            />
            <CustomSlider
              label="Chi phí Ads (% Doanh thu)"
              value={adsPct}
              min={10}
              max={40}
              step={1}
              displayValue={`${adsPct}%`}
              onChange={setAdsPct}
              accent="rose"
            />
            <CustomSlider
              label="Phí Fulfillment 3PL ($/đơn)"
              value={fulfillPerOrder}
              min={2.5}
              max={15}
              step={0.5}
              displayValue={`$${fulfillPerOrder.toFixed(2)}`}
              onChange={setFulfillPerOrder}
            />
            <div className="grid grid-cols-2 gap-3 pt-1">
              <CustomSlider
                label="Phí sàn (%)"
                value={platformFeePct}
                min={0}
                max={30}
                step={0.5}
                displayValue={`${platformFeePct}%`}
                onChange={setPlatformFeePct}
              />
              <CustomSlider
                label="Tỷ lệ hoàn trả (%)"
                value={returnPct}
                min={0}
                max={30}
                step={0.5}
                displayValue={`${returnPct}%`}
                onChange={setReturnPct}
                accent="rose"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <CustomSlider
                label="Rolling Reserve (%)"
                value={gatewayReservePct}
                min={0}
                max={20}
                step={1}
                displayValue={`${gatewayReservePct}%`}
                onChange={setGatewayReservePct}
                accent="amber"
              />
              <CustomSlider
                label="OPEX cố định ($/T)"
                value={fixedOpexMonthly}
                min={500}
                max={15000}
                step={500}
                displayValue={`$${fixedOpexMonthly.toLocaleString()}`}
                onChange={setFixedOpexMonthly}
                accent="indigo"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 enterprise-card rounded-2xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <SectionTitle
                as="h2"
                icon="calculator"
                className="text-sm sm:text-base font-bold text-slate-900"
              >
                Dự phóng Doanh thu, EBITDA &amp; Dòng tiền 12 Tháng ({region})
              </SectionTitle>
              <p className="text-xs text-slate-500">
                Đã khấu trừ thuế NK giả định {dutyPct}% trên giá vốn, Phí sàn{' '}
                {platformFeePct}%, Hoàn trả {returnPct}% &amp; OPEX cố định
              </p>
            </div>
            <button
              type="button"
              onClick={exportForecastCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-teal-700 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Xuất P&amp;L CSV
            </button>
          </div>
          <div className="flex-1 min-h-[340px]">
            <ChartCanvas config={forecastChartConfig} />
          </div>
        </div>
      </div>

      <section className="enterprise-card rounded-2xl p-5 space-y-3">
        <SectionTitle
          as="h3"
          icon="layers"
          className="text-sm sm:text-base font-bold text-slate-900"
        >
          Ma trận 4 Kịch bản (Stress · Conservative · Base · Optimistic)
        </SectionTitle>
        <p className="text-xs text-slate-500">
          Tính xác định từ cùng tham số đang chọn; mỗi kịch bản chỉ điều chỉnh
          đơn hàng, tăng trưởng, giá vốn, Ads và hoàn trả theo quy tắc cố định.
          Đây là mô phỏng, không phải dự báo đã kiểm chứng.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] text-slate-500 uppercase mono">
                <th className="py-2 pr-3">Kịch bản</th>
                <th className="py-2 pr-3">Đơn 12T</th>
                <th className="py-2 pr-3">Doanh thu</th>
                <th className="py-2 pr-3">EBITDA</th>
                <th className="py-2 pr-3">Tiền mặt T12</th>
                <th className="py-2 pr-3">Tiền thấp nhất</th>
                <th className="py-2">Vốn bổ sung</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 mono">
              {scenarioMatrix.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 pr-3 font-sans font-semibold">
                    {s.label}
                  </td>
                  <td className="py-2 pr-3">{s.orders12m.toLocaleString()}</td>
                  <td className="py-2 pr-3">
                    ${Math.round(s.revenue12m).toLocaleString()}
                  </td>
                  <td
                    className={`py-2 pr-3 font-bold ${s.operatingProfit12m >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}
                  >
                    ${Math.round(s.operatingProfit12m).toLocaleString()}
                  </td>
                  <td className="py-2 pr-3">
                    ${Math.round(s.closingCashM12).toLocaleString()}
                  </td>
                  <td className="py-2 pr-3">
                    ${Math.round(s.minimumCash).toLocaleString()}
                  </td>
                  <td className="py-2 text-amber-700 font-semibold">
                    ${Math.round(s.additionalCapitalNeeded).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 12-Month P&L Ledger Table */}
      <div className="enterprise-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <SectionTitle
              as="h3"
              icon="calculator"
              className="text-sm sm:text-base font-bold text-slate-900"
            >
              Sổ cái P&amp;L &amp; Dòng tiền Chi tiết theo Tháng
            </SectionTitle>
            <p className="text-xs text-slate-500">
              Theo dõi điểm hòa vốn dòng tiền và nhu cầu vốn lưu động khi tăng
              tốc quy mô
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] text-slate-500 uppercase mono">
                <th className="py-2.5 pr-3">Tháng</th>
                <th className="py-2.5 pr-3">Đơn hàng</th>
                <th className="py-2.5 pr-3">Doanh thu gộp</th>
                <th className="py-2.5 pr-3">COGS + 3PL</th>
                <th className="py-2.5 pr-3">Ngân sách Ads</th>
                <th className="py-2.5 pr-3">Thuế, Sàn &amp; OPEX</th>
                <th className="py-2.5 pr-3">EBITDA</th>
                <th className="py-2.5 pr-3">Cashflow ròng</th>
                <th className="py-2.5">Vốn lưu động cần</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 mono">
              {rows.map((r) => (
                <tr
                  key={r.month}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-2.5 pr-3 font-bold text-slate-900">
                    {r.label}
                  </td>
                  <td className="py-2.5 pr-3">{r.orders.toLocaleString()}</td>
                  <td className="py-2.5 pr-3 font-semibold text-slate-900">
                    ${Math.round(r.grossRevenue).toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    ${Math.round(r.landedCogs).toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-3 text-indigo-700">
                    ${Math.round(r.adSpend).toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    ${Math.round(r.platformAndTax).toLocaleString()}
                  </td>
                  <td
                    className={`py-2.5 pr-3 font-bold ${
                      r.operatingProfit >= 0
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    ${Math.round(r.operatingProfit).toLocaleString()}
                  </td>
                  <td
                    className={`py-2.5 pr-3 font-semibold ${
                      r.netCashflow >= 0 ? 'text-teal-700' : 'text-rose-600'
                    }`}
                  >
                    ${Math.round(r.netCashflow).toLocaleString()}
                  </td>
                  <td className="py-2.5 text-amber-700 font-semibold">
                    ${Math.round(r.workingCapitalNeeded).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
