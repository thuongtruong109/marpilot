'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useMemo, useState } from 'react';
import { PackageCheck, ShieldAlert, Ship, Truck } from 'lucide-react';
import { CustomSlider, SegmentedControl } from '@/components/ui/CustomControls';
import {
  FULFILLMENT_LANES,
  REGION_INFO,
  RISK_MATRIX_ITEMS,
} from '@/lib/market-data';
import type { FxRates, RegionCode } from '@/types/mmo';

interface SupplyChainTabProps {
  region: RegionCode;
  fxRates: FxRates;
}

export function SupplyChainTab({ region, fxRates }: SupplyChainTabProps) {
  const [laneFilter, setLaneFilter] = useState<'all' | 'active'>('all');
  const [moq, setMoq] = useState<number>(500);
  const [unitExwUsd, setUnitExwUsd] = useState<number>(6.8);
  const [unitWeightKg, setUnitWeightKg] = useState<number>(0.45);
  const [freightMode, setFreightMode] = useState<'sea' | 'air'>('sea');
  const [riskFilter, setRiskFilter] = useState<'all' | 'Cao' | 'Trung bình'>(
    'all'
  );

  const visibleLanes = useMemo(() => {
    if (laneFilter === 'active')
      return FULFILLMENT_LANES.filter((l) => l.region === region);
    return FULFILLMENT_LANES;
  }, [laneFilter, region]);

  const visibleRisks = useMemo(() => {
    if (riskFilter === 'all') return RISK_MATRIX_ITEMS;
    return RISK_MATRIX_ITEMS.filter((r) => r.severity === riskFilter);
  }, [riskFilter]);

  const computeBatch = (qty: number) => {
    const reg = REGION_INFO[region] || REGION_INFO.US;
    const dutyPct = reg.defaultDuty / 100;
    const ratePerKg = freightMode === 'sea' ? 3.5 : 9.6;
    const pickPack = freightMode === 'sea' ? 3.65 : 1.4;
    const discount =
      qty >= 5000 ? 0.82 : qty >= 1000 ? 0.88 : qty >= 500 ? 0.93 : 1.0;
    const exw = unitExwUsd * discount;
    const freight = unitWeightKg * ratePerKg;
    const duty = exw * dutyPct;
    const landedPerUnit = exw + freight + duty + pickPack;
    const totalBatchUsd = landedPerUnit * qty;
    return {
      qty,
      discountPct: Math.round((1 - discount) * 100),
      exw,
      freight,
      duty,
      pickPack,
      landedPerUnit,
      totalBatchUsd,
      totalBatchVnd: totalBatchUsd * fxRates.VND,
    };
  };

  const selectedBatch = useMemo(
    () => computeBatch(moq),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moq, region, freightMode, unitExwUsd, unitWeightKg, fxRates.VND]
  );

  const moqTiers = useMemo(
    () => [100, 500, 1000, 5000].map(computeBatch),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [region, freightMode, unitExwUsd, unitWeightKg, fxRates.VND]
  );

  return (
    <div className="space-y-4">
      {/* MOQ & Landed Cost Batch Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 enterprise-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 mono">
                SOURCING &amp; LANDED COST
              </span>
              <SectionTitle
                as="h2"
                icon="truck"
                className="text-sm sm:text-base font-bold text-slate-900 mt-1"
              >
                Mô phỏng Nhập lô 1688 → 3PL ({region})
              </SectionTitle>
            </div>
            <SegmentedControl
              value={freightMode}
              onChange={(v) => setFreightMode(v as 'sea' | 'air')}
              layoutId="freight-mode"
              options={[
                {
                  value: 'sea',
                  label: (
                    <>
                      <Ship className="w-3.5 h-3.5" /> Sea DDP
                    </>
                  ),
                },
                {
                  value: 'air',
                  label: (
                    <>
                      <Truck className="w-3.5 h-3.5" /> Air DDP
                    </>
                  ),
                },
              ]}
            />
          </div>

          <div className="space-y-3.5">
            <CustomSlider
              label="Giá gốc tại xưởng (EXW 1688)"
              value={unitExwUsd}
              min={2}
              max={35}
              step={0.5}
              displayValue={`$${unitExwUsd.toFixed(2)} / sp`}
              onChange={setUnitExwUsd}
            />
            <CustomSlider
              label="Trọng lượng đóng gói (kg)"
              value={unitWeightKg}
              min={0.15}
              max={1.5}
              step={0.05}
              displayValue={`${unitWeightKg.toFixed(2)} kg`}
              onChange={setUnitWeightKg}
              accent="indigo"
            />
            <CustomSlider
              label="Quy mô lô đặt hàng (MOQ)"
              value={moq}
              min={100}
              max={5000}
              step={100}
              displayValue={`${moq.toLocaleString()} sp`}
              onChange={setMoq}
              accent="amber"
            />
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600 space-y-1.5">
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <PackageCheck className="w-4 h-4 text-teal-600" />
              Dự toán chính xác lô {moq.toLocaleString()} sản phẩm (
              {freightMode === 'sea' ? 'Sea DDP + 3PL' : 'Air Express'})
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 mono">
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <div className="text-[10px] text-slate-500 font-sans">Landed/sp</div>
                <div className="font-bold text-teal-700">
                  ${selectedBatch.landedPerUnit.toFixed(2)}
                </div>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <div className="text-[10px] text-slate-500 font-sans">Tổng lô USD</div>
                <div className="font-bold text-slate-900">
                  ${Math.round(selectedBatch.totalBatchUsd).toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2">
                <div className="text-[10px] text-slate-500 font-sans">Quy đổi VND</div>
                <div className="font-bold text-indigo-700">
                  {Math.round(selectedBatch.totalBatchVnd / 1_000_000).toLocaleString()}M ₫
                </div>
              </div>
            </div>
            <p>
              Chiết khấu áp dụng: <strong className="mono">{selectedBatch.discountPct}%</strong> · Thuế NK giả định <strong>{region}</strong>:{' '}
              <strong className="mono">
                {REGION_INFO[region].defaultDuty}%
              </strong>
              .
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 enterprise-card rounded-2xl p-5">
          <SectionTitle
            as="h3"
            icon="truck"
            className="text-sm sm:text-base font-bold text-slate-900 mb-1"
          >
            Bảng So sánh Landed Cost theo Bậc MOQ (USD &amp; VND Live FX)
          </SectionTitle>
          <p className="text-xs text-slate-500 mb-4">
            Đơn giá thực tế về tới tay khách hàng (EXW + Cước quốc tế + Thuế +
            Pick &amp; Pack 3PL)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {moqTiers.map((t) => {
              const isClosest =
                (moq < 300 && t.qty === 100) ||
                (moq >= 300 && moq < 800 && t.qty === 500) ||
                (moq >= 800 && moq < 3000 && t.qty === 1000) ||
                (moq >= 3000 && t.qty === 5000);
              return (
                <div
                  key={t.qty}
                  className={`rounded-xl border p-4 transition ${
                    isClosest
                      ? 'border-teal-500 bg-teal-50/40 shadow-sm'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-extrabold text-slate-900 mono">
                      MOQ {t.qty.toLocaleString()} đơn vị
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 mono">
                      -{t.discountPct}% EXW
                    </span>
                  </div>
                  <div className="text-xl font-extrabold text-teal-800 mono">
                    ${t.landedPerUnit.toFixed(2)}{' '}
                    <span className="text-xs font-medium text-slate-500">
                      / đơn hoàn tất
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1 text-[11px] text-slate-600 mono">
                    <span>EXW: ${t.exw.toFixed(2)}</span>
                    <span>Cước: ${t.freight.toFixed(2)}</span>
                    <span>Thuế: ${t.duty.toFixed(2)}</span>
                    <span>3PL: ${t.pickPack.toFixed(2)}</span>
                  </div>
                  <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Tổng vốn lô:</span>
                    <span className="font-bold text-slate-900 mono">
                      ${Math.round(t.totalBatchUsd).toLocaleString()} (
                      {Math.round(t.totalBatchVnd / 1_000_000).toLocaleString()}
                      M₫)
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3PL Lanes Comparator */}
      <div className="enterprise-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <SectionTitle
              as="h2"
              icon="truck"
              className="text-sm sm:text-base font-bold text-slate-900"
            >
              Ma trận Tuyến Vận chuyển &amp; 3PL Toàn cầu 2026
            </SectionTitle>
            <p className="text-xs text-slate-500">
              So sánh thời gian giao nội địa, cước/kg, rủi ro thông quan và phụ
              phí mùa cao điểm Q4
            </p>
          </div>
          <SegmentedControl
            value={laneFilter}
            onChange={(v) => setLaneFilter(v as 'all' | 'active')}
            layoutId="lane-filter"
            options={[
              { value: 'all', label: 'Tất cả 5 Khu vực' },
              { value: 'active', label: `Chỉ ${region}` },
            ]}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] text-slate-500 uppercase mono">
                <th className="py-2 pr-3">Thị trường</th>
                <th className="py-2 pr-3">Mô hình &amp; Đối tác</th>
                <th className="py-2 pr-3">Thời gian giao</th>
                <th className="py-2 pr-3">Cước / kg</th>
                <th className="py-2 pr-3">Pick &amp; Pack</th>
                <th className="py-2 pr-3">Phụ phí Q4</th>
                <th className="py-2">Khuyến nghị sử dụng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleLanes.map((l) => (
                <tr
                  key={l.id}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-3 pr-3 font-bold mono text-slate-900">
                    {l.region}
                  </td>
                  <td className="py-3 pr-3">
                    <div className="font-semibold text-slate-900">{l.mode}</div>
                    <div className="text-[11px] text-slate-500">
                      {l.provider}
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-xs text-slate-700">
                    {l.transitDays}
                  </td>
                  <td className="py-3 pr-3 mono font-semibold text-teal-700">
                    ${l.costPerKg.toFixed(2)}
                  </td>
                  <td className="py-3 pr-3 mono text-slate-700">
                    ${l.pickPackFee.toFixed(2)}
                  </td>
                  <td className="py-3 pr-3 mono text-amber-700 font-semibold">
                    +{l.q4SurchargePct}%
                  </td>
                  <td className="py-3 text-xs text-slate-600">
                    {l.recommendedFor}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Enterprise Risk & Compliance Matrix */}
      <div className="enterprise-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-600" />
            <div>
              <SectionTitle
                as="h2"
                icon="shield"
                className="text-sm sm:text-base font-bold text-slate-900"
              >
                Quản trị Rủi ro &amp; Tuân thủ Doanh nghiệp (Risk Register 2026)
              </SectionTitle>
              <p className="text-xs text-slate-500">
                Các điểm nghẽn pháp lý, tài khoản quảng cáo, dòng tiền và phương
                án phòng vệ
              </p>
            </div>
          </div>
          <SegmentedControl
            value={riskFilter}
            onChange={(v) => setRiskFilter(v as 'all' | 'Cao' | 'Trung bình')}
            layoutId="risk-filter"
            options={[
              { value: 'all', label: 'Tất cả' },
              { value: 'Cao', label: 'Mức Cao' },
              { value: 'Trung bình', label: 'Trung bình' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleRisks.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-2 card-hover"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 mono">
                  {r.domain}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold mono border ${
                    r.severity === 'Cao'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : r.severity === 'Trung bình'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  Rủi ro: {r.severity}
                </span>
              </div>
              <SectionTitle
                as="h3"
                icon="truck"
                className="text-xs sm:text-sm font-bold text-slate-900"
              >
                {r.title}
              </SectionTitle>
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong className="text-rose-700">Tác động:</strong> {r.impact}
              </p>
              <p className="text-xs text-teal-800 bg-teal-50/70 border border-teal-200/70 rounded-lg p-2.5 leading-relaxed">
                <strong>Phòng vệ:</strong> {r.mitigation}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
