'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useMemo, useState } from 'react';
import { Coins, Globe2, RefreshCw } from 'lucide-react';
import { CustomSelect } from '@/components/ui/CustomControls';
import { evaluateShipmentTax } from '@/domain/risk/tax-compliance';
import type { FxRates, RegionCode } from '@/types/mmo';

interface TaxTabProps {
  fxRates: FxRates;
  fxIsLive: boolean;
  fxUpdatedAt: string;
  onSyncFxNow: () => Promise<void>;
}

export function TaxTab({
  fxRates,
  fxIsLive,
  fxUpdatedAt,
  onSyncFxNow,
}: TaxTabProps) {
  const [usdAmount, setUsdAmount] = useState(49.99);
  const [syncingFx, setSyncingFx] = useState(false);
  const [shipMarket, setShipMarket] = useState<RegionCode>('US');
  const [hsCode, setHsCode] = useState('');
  const [origin, setOrigin] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [customsValue, setCustomsValue] = useState(20);
  const [shippingUsd, setShippingUsd] = useState(5);
  const shipment = useMemo(
    () =>
      evaluateShipmentTax({
        market: shipMarket,
        hsCode,
        originCountry: origin,
        effectiveDate,
        customsValueUsd: customsValue,
        shippingUsd,
      }),
    [shipMarket, hsCode, origin, effectiveDate, customsValue, shippingUsd]
  );

  const fxCards = [
    {
      code: 'EUR' as const,
      sym: '€',
      label: 'Châu Âu (EU)',
      val: usdAmount * fxRates.EUR,
      isVnd: false,
    },
    {
      code: 'GBP' as const,
      sym: '£',
      label: 'Anh (UK)',
      val: usdAmount * fxRates.GBP,
      isVnd: false,
    },
    {
      code: 'CAD' as const,
      sym: 'C$',
      label: 'Canada (CA)',
      val: usdAmount * fxRates.CAD,
      isVnd: false,
    },
    {
      code: 'AUD' as const,
      sym: 'A$',
      label: 'Úc (AU)',
      val: usdAmount * fxRates.AUD,
      isVnd: false,
    },
    {
      code: 'VND' as const,
      sym: '₫',
      label: 'Việt Nam (VND)',
      val: usdAmount * fxRates.VND,
      isVnd: true,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Live FX Converter */}
      <div className="enterprise-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900">
              <Coins className="w-4 h-4 text-teal-600 shrink-0" />
              Quy đổi Tỷ giá &amp; Giá vốn Nhập khẩu (Live FX Sync)
            </h2>
            <p className="text-xs text-slate-500">
              {fxIsLive
                ? `Đã đồng bộ tỷ giá Live phía máy chủ (${fxUpdatedAt}).`
                : 'Tỷ giá tham chiếu 2026 — Bấm "Phân tích lại" để đồng bộ tỷ giá trực tuyến mới nhất.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              disabled={syncingFx}
              onClick={async () => {
                setSyncingFx(true);
                await onSyncFxNow();
                setSyncingFx(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100 transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncingFx ? 'spin-icon' : ''}`}
              />
              {syncingFx ? 'Đang tải...' : 'Lấy tỷ giá mới'}
            </button>
            <label
              htmlFor="fx-usd-input"
              className="font-semibold text-slate-600 ml-1"
            >
              Nhập USD ($):
            </label>
            <input
              type="number"
              id="fx-usd-input"
              value={usdAmount}
              min={1}
              step={1}
              onChange={(e) => setUsdAmount(parseFloat(e.target.value) || 0)}
              className="w-24 border border-slate-300 rounded-lg px-2.5 py-1.5 mono font-bold text-slate-900"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {fxCards.map((item) => (
            <div
              key={item.code}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3"
            >
              <div className="text-[11px] font-semibold text-slate-500">
                {item.label}
              </div>
              <div className="text-base font-extrabold text-slate-900 mono mt-0.5">
                {item.isVnd
                  ? `${Math.round(item.val).toLocaleString()}₫`
                  : `${item.sym}${item.val.toFixed(2)}`}
              </div>
              <div className="text-[10px] text-slate-500 mono mt-0.5">
                1 USD ={' '}
                {item.isVnd
                  ? Math.round(fxRates[item.code]).toLocaleString()
                  : fxRates[item.code].toFixed(3)}{' '}
                {item.code}
              </div>
            </div>
          ))}
        </div>
      </div>

      <section className="enterprise-card rounded-2xl p-5 space-y-4">
        <SectionTitle as="h2" icon="globe" className="text-base font-bold">
          Thuế & hải quan · Kiểm tra theo từng lô hàng
        </SectionTitle>
        <p className="text-sm text-slate-600">
          Thuế nhập khẩu, VAT/GST và thuế bán hàng có cơ sở tính khác nhau.
          MarPilot không suy ra nghĩa vụ thuế từ một tỷ lệ chung cho quốc gia.
          Mức 12% trong công cụ P&L là giả định trên trị giá hải quan (mặc định
          bằng giá vốn), có thể thay đổi trong mô phỏng.
        </p>
        <div className="overflow-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="text-slate-500">
                <th className="p-2">Thị trường</th>
                <th className="p-2">Cần đối chiếu</th>
                <th className="p-2">Nguồn chính thức</th>
              </tr>
            </thead>
            <tbody>
              {[
                [
                  'US',
                  'Mã HTS, xuất xứ, trị giá, biện pháp bổ sung và thời điểm nhập.',
                  'U.S. CBP',
                  'https://www.cbp.gov/trade/basic-import-export',
                ],
                [
                  'EU',
                  'Mã TARIC, nước thành viên, VAT, điều kiện IOSS và loại lô hàng.',
                  'European Commission',
                  'https://taxation-customs.ec.europa.eu/',
                ],
                [
                  'UK',
                  'Commodity code, xuất xứ, trị giá lô hàng và cách thu VAT.',
                  'GOV.UK Trade Tariff',
                  'https://www.gov.uk/trade-tariff',
                ],
                [
                  'CA',
                  'Xuất xứ, tuyến vận chuyển, loại hàng, GST/HST và điều kiện ưu đãi.',
                  'Canada Border Services Agency',
                  'https://www.cbsa-asfc.gc.ca/import/menu-eng.html',
                ],
                [
                  'AU',
                  'Loại hàng, trị giá, điều kiện GST, đăng ký và phương thức nhập.',
                  'Australian Border Force',
                  'https://www.abf.gov.au/importing-exporting-and-manufacturing/importing',
                ],
              ].map(([market, checks, title, url]) => (
                <tr key={market} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{market}</td>
                  <td className="p-2 text-slate-600">{checks}</td>
                  <td className="p-2">
                    <a
                      className="text-teal-700 underline"
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {title} ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-amber-700">
          Chưa kết nối biểu thuế tự động. Cần xác nhận mã HS/HTS, nước xuất xứ,
          Incoterms, trị giá tính thuế, ngày hiệu lực và chứng từ trước khi ra
          quyết định.
        </p>
      </section>

      <section className="enterprise-card rounded-2xl p-5 space-y-4">
        <SectionTitle as="h3" icon="calculator" className="text-sm font-bold">
          Bộ đánh giá thuế lô hàng · Estimate hoặc Unknown
        </SectionTitle>
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <label className="workspace-label">
            Thị trường
            <CustomSelect
              size="sm"
              className="w-full"
              ariaLabel="Thị trường lô hàng"
              value={shipMarket}
              onChange={(v) => setShipMarket(v as RegionCode)}
              options={['US', 'EU', 'UK', 'CA', 'AU'].map((m) => ({
                value: m,
                label: m,
              }))}
            />
          </label>
          <label className="workspace-label">
            Mã HS / HTS
            <input
              className="workspace-input w-full"
              value={hsCode}
              onChange={(e) => setHsCode(e.target.value)}
              placeholder="3924.10"
            />
          </label>
          <label className="workspace-label">
            Xuất xứ (ISO)
            <input
              className="workspace-input w-full"
              maxLength={2}
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="CN"
            />
          </label>
          <label className="workspace-label">
            Ngày hiệu lực
            <input
              type="date"
              className="workspace-input w-full"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
            />
          </label>
          <label className="workspace-label">
            Trị giá hải quan (USD)
            <input
              type="number"
              min={0}
              step="0.01"
              className="workspace-input w-full"
              value={customsValue}
              onChange={(e) =>
                setCustomsValue(Math.max(0, Number(e.target.value) || 0))
              }
            />
          </label>
          <label className="workspace-label">
            Cước vận chuyển (USD)
            <input
              type="number"
              min={0}
              step="0.01"
              className="workspace-input w-full"
              value={shippingUsd}
              onChange={(e) =>
                setShippingUsd(Math.max(0, Number(e.target.value) || 0))
              }
            />
          </label>
        </div>
        <div
          className={`rounded-xl border p-3 text-xs space-y-1.5 ${
            shipment.determination === 'Estimate'
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}
        >
          <div className="font-bold mono">
            Kết luận: {shipment.determination.toUpperCase()}
          </div>
          {shipment.determination === 'Estimate' ? (
            <p>
              Thuế NK ước tính {shipment.estimatedDutyPct}% ≈ $
              {shipment.estimatedDutyUsd}; thuế gián thu nhập khẩu{' '}
              {shipment.estimatedImportIndirectTaxPct}% ≈ $
              {shipment.estimatedImportIndirectTaxUsd}.
            </p>
          ) : (
            <p>
              Thiếu đầu vào bắt buộc: {shipment.missingInputs.join('; ')}.
            </p>
          )}
          <p>{shipment.taxBaseDescription}</p>
          {shipment.complianceFlags.map((f) => (
            <p key={f} className="text-rose-700">
              ⚠ {f}
            </p>
          ))}
          <p className="text-slate-600">{shipment.disclaimer}</p>
          <a
            className="text-teal-700 underline"
            href={shipment.officialSource.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {shipment.officialSource.authority} ↗
          </a>
        </div>
      </section>

      {/* Hidden Costs & US Marketplace Fees */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <SectionTitle
            as="h2"
            icon="globe"
            className="text-sm sm:text-base font-bold text-slate-900 mb-3"
          >
            Chi phí cần khảo sát · mức minh họa chưa xác thực
          </SectionTitle>
          <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
            <li className="flex justify-between border-b border-slate-100 pb-2">
              <span>Phí cổng thanh toán (Shopify / Stripe / PayPal)</span>
              <span className="mono font-semibold">2.9%–3.5% + $0.30</span>
            </li>
            <li className="flex justify-between border-b border-slate-100 pb-2">
              <span>Phí chuyển đổi ngoại tệ (FX fee)</span>
              <span className="mono font-semibold">1.5%–2.0%</span>
            </li>
            <li className="flex justify-between border-b border-slate-100 pb-2">
              <span>Quỹ dự phòng hoàn hàng (Return Reserve)</span>
              <span className="mono font-semibold text-rose-700">
                5.0%–10.0%
              </span>
            </li>
            <li className="flex justify-between border-b border-slate-100 pb-2">
              <span>Gửi mẫu KOC TikTok (100 creators/tháng)</span>
              <span className="mono font-semibold">$500–$1,500/tháng</span>
            </li>
            <li className="flex justify-between pb-1">
              <span>Phí lưu kho tồn lâu ngày (Amazon FBA &gt;181 ngày)</span>
              <span className="mono font-semibold text-amber-700">
                $6.90/cu ft
              </span>
            </li>
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <SectionTitle
            as="h2"
            icon="globe"
            className="text-sm sm:text-base font-bold text-slate-900 mb-3"
          >
            Phí sàn &amp; lưu kho · ví dụ giả định
          </SectionTitle>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500 uppercase mono">
                  <th className="py-2 pr-2">Sàn</th>
                  <th className="py-2 pr-2">Hoa hồng</th>
                  <th className="py-2 pr-2">Fulfillment</th>
                  <th className="py-2">Tổng chi phí</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 font-semibold">Walmart WFS</td>
                  <td className="mono">6%–20%</td>
                  <td className="mono">$3.45+ ($0.75/cu ft)</td>
                  <td className="mono text-teal-700 font-semibold">8%–18%</td>
                </tr>
                <tr>
                  <td className="py-2 font-semibold">TikTok FBT</td>
                  <td className="mono">8% (3% 30d)</td>
                  <td className="mono">$4.70 (8–12oz)</td>
                  <td className="mono">25%–35% (+Aff)</td>
                </tr>
                <tr>
                  <td className="py-2 font-semibold">Amazon FBA</td>
                  <td className="mono">8%–15%</td>
                  <td className="mono">$3.22–$5.40 (+3.5%)</td>
                  <td className="mono text-amber-700 font-semibold">30%–40%</td>
                </tr>
                <tr>
                  <td className="py-2 font-semibold">Etsy</td>
                  <td className="mono">6.5% + 3%+$0.25</td>
                  <td className="mono">Tự ship / POD</td>
                  <td className="mono">11% (26% Offsite)</td>
                </tr>
                <tr>
                  <td className="py-2 font-semibold">Shopify Basic</td>
                  <td className="mono">2.9%+$0.30</td>
                  <td className="mono">3PL / DDP</td>
                  <td className="mono">5% + Ads 20–30%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
