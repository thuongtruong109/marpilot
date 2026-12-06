'use client';

import { useState } from 'react';
import { Coins, Globe2, RefreshCw } from 'lucide-react';
import type { FxRates } from '@/types/mmo';

interface TaxTabProps {
  fxRates: FxRates;
  fxIsLive: boolean;
  fxUpdatedAt: string;
  onSyncFxNow: () => Promise<void>;
}

export function TaxTab({ fxRates, fxIsLive, fxUpdatedAt, onSyncFxNow }: TaxTabProps) {
  const [usdAmount, setUsdAmount] = useState(49.99);
  const [syncingFx, setSyncingFx] = useState(false);

  const fxCards = [
    { code: 'EUR' as const, sym: '€', label: 'Châu Âu (EU)', val: usdAmount * fxRates.EUR, isVnd: false },
    { code: 'GBP' as const, sym: '£', label: 'Anh (UK)', val: usdAmount * fxRates.GBP, isVnd: false },
    { code: 'CAD' as const, sym: 'C$', label: 'Canada (CA)', val: usdAmount * fxRates.CAD, isVnd: false },
    { code: 'AUD' as const, sym: 'A$', label: 'Úc (AU)', val: usdAmount * fxRates.AUD, isVnd: false },
    { code: 'VND' as const, sym: '₫', label: 'Việt Nam (VND)', val: usdAmount * fxRates.VND, isVnd: true },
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
              <RefreshCw className={`w-3.5 h-3.5 ${syncingFx ? 'spin-icon' : ''}`} />
              {syncingFx ? 'Đang tải...' : 'Lấy tỷ giá mới'}
            </button>
            <label htmlFor="fx-usd-input" className="font-semibold text-slate-600 ml-1">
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
            <div key={item.code} className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] font-semibold text-slate-500">{item.label}</div>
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

      {/* 5-Region Tax Matrix */}
      <div className="enterprise-card rounded-2xl p-4 sm:p-5">
        <h2 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 mb-1">
          <Globe2 className="w-4 h-4 text-indigo-600 shrink-0" />
          Ma trận Thuế, Hải quan &amp; Quy định Cross-Border 2026 (5 Khu vực)
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Cơ sở tính Landed Cost cho Finance, BA và Operations trước khi mở rộng quốc gia
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500 uppercase mono">
                <th className="py-2 pr-3">Khu vực</th>
                <th className="py-2 pr-3">Ngưỡng Miễn thuế (De Minimis)</th>
                <th className="py-2 pr-3">Thuế VAT / GST / Nhập khẩu</th>
                <th className="py-2 pr-3">Yêu cầu Hải quan</th>
                <th className="py-2">Chiến lược Dropship 2026</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3 pr-3 font-bold">🇺🇸 Hoa Kỳ (US)</td>
                <td className="pr-3 text-rose-700 font-semibold">Đã đình chỉ ($0) từ 8/2025</td>
                <td className="pr-3">MFN + Section 301 (hàng TQ) + Sales Tax.</td>
                <td className="pr-3">Mã HS, xuất xứ mọi đơn.</td>
                <td>Bán gói $49.99–$119.99+, đẩy lô 1688 vào 3PL/WFS/FBA.</td>
              </tr>
              <tr>
                <td className="py-3 pr-3 font-bold">🇪🇺 EU (27 nước)</td>
                <td className="pr-3 text-rose-700 font-semibold">Bỏ miễn thuế €150 từ 1/7/2026</td>
                <td className="pr-3">
                  <strong>€3 / dòng mã HS</strong> (≤€150) + <strong>VAT 17%–27%</strong>.
                </td>
                <td className="pr-3">IOSS + mã PID từ 1/11/2026.</td>
                <td>Gộp cùng mã HS; bản địa hóa ngôn ngữ (76% chuộng).</td>
              </tr>
              <tr>
                <td className="py-3 pr-3 font-bold">🇬🇧 Anh (UK)</td>
                <td className="pr-3 text-amber-700 font-semibold">£135 (dự kiến bỏ 3/2029)</td>
                <td className="pr-3">
                  Đơn ≤£135: miễn thuế NK, thu <strong>20% UK VAT</strong>.
                </td>
                <td className="pr-3">Đăng ký UK VAT khi bán Shopify.</td>
                <td>Tối ưu các gói $49.99–$119.99 (≤£135) tại thị trường £118B/năm.</td>
              </tr>
              <tr>
                <td className="py-3 pr-3 font-bold">🇨🇦 Canada (CA)</td>
                <td className="pr-3 font-medium">CAD $150 (NK) · CAD $40 (VAT)</td>
                <td className="pr-3">GST/HST 5%–15% tùy tỉnh bang.</td>
                <td className="pr-3">Khai DDP tránh thu thêm khi giao.</td>
                <td>Chạy chung creative tiếng Anh với Mỹ.</td>
              </tr>
              <tr>
                <td className="py-3 pr-3 font-bold">🇦🇺 Úc (AU)</td>
                <td className="pr-3 text-amber-700 font-semibold">Bỏ miễn GST AU$1,000</td>
                <td className="pr-3">
                  <strong>10% GST</strong> mọi hàng nhập giá trị thấp.
                </td>
                <td className="pr-3">Đăng ký GST khi DT &gt; AU$75k/năm.</td>
                <td>Đảo ngược mùa vụ (T12 là mùa hè → mạnh đồ ngoài trời).</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Hidden Costs & US Marketplace Fees */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 mb-3">
            Danh mục Chi phí Ẩn hay bị bỏ sót trong Dropshipping
          </h2>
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
              <span className="mono font-semibold text-rose-700">5.0%–10.0%</span>
            </li>
            <li className="flex justify-between border-b border-slate-100 pb-2">
              <span>Gửi mẫu KOC TikTok (100 creators/tháng)</span>
              <span className="mono font-semibold">$500–$1,500/tháng</span>
            </li>
            <li className="flex justify-between pb-1">
              <span>Phí lưu kho tồn lâu ngày (Amazon FBA &gt;181 ngày)</span>
              <span className="mono font-semibold text-amber-700">$6.90/cu ft</span>
            </li>
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 mb-3">
            So sánh Phí Sàn &amp; Lưu kho Mỹ 2026
          </h2>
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
