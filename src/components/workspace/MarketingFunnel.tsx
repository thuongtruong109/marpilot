'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useState } from 'react';
import type { ImportedAdsSummary } from '@/types/mmo';

export function MarketingFunnel({
  imported,
}: {
  imported: ImportedAdsSummary | null;
}) {
  const [demo, setDemo] = useState([100000, 3000, 450, 225, 135]);
  const values = imported
    ? [
        imported.impressions,
        imported.clicks,
        imported.addToCart,
        imported.checkouts,
        imported.availableMetrics &&
        !imported.availableMetrics.includes('purchases')
          ? undefined
          : imported.purchases,
      ]
    : demo;
  const cohort = !imported || imported.funnelMode === 'cohort';
  const labels = [
    'Impressions',
    'Clicks',
    'Add to Cart',
    'Checkout',
    'Purchases',
  ];
  const present = values.filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v)
  );
  const valid =
    !cohort || present.every((v, i) => v >= 0 && (!i || v <= present[i - 1]));
  const rate = (
    numerator: number | undefined,
    denominator: number | undefined
  ) =>
    !cohort
      ? 'Chưa có cohort'
      : numerator !== undefined && denominator !== undefined && denominator > 0
        ? `${((numerator / denominator) * 100).toFixed(1)}%`
        : 'Chưa đủ dữ liệu';
  const loss = !cohort
    ? undefined
    : values
        .slice(1)
        .map((v, i) =>
          v !== undefined && values[i] !== undefined && values[i]! > 0
            ? { index: i, pct: 1 - v / values[i]! }
            : null
        )
        .filter((v): v is { index: number; pct: number } => v !== null)
        .sort((a, b) => b.pct - a.pct)[0];
  const max = Math.max(1, ...present);
  return (
    <section className="enterprise-card rounded-2xl p-5 space-y-4">
      <div>
        <SectionTitle as="h2" icon="marketing" className="font-bold text-base">
          Marketing Funnel Analyzer
        </SectionTitle>
        <p className="mt-1 text-xs text-slate-500">
          {imported
            ? `Người dùng nhập · ${imported.source} · ${imported.importedAt ?? 'Chưa ghi thời điểm'}`
            : 'Dữ liệu mô phỏng có thể chỉnh sửa; dùng cùng kỳ báo cáo và cửa sổ attribution.'}
        </p>
      </div>
      {imported && !cohort && (
        <p className="rounded-lg border border-slate-200 p-3 text-xs text-slate-600">
          Đây là sự kiện quảng cáo tổng hợp. Không suy ra tỷ lệ rời bỏ theo hành
          trình hoặc buộc purchases ≤ clicks. Chỉ tính phễu tuần tự khi tệp khai
          báo funnel_mode=cohort và dùng cùng phạm vi đo.
        </p>
      )}
      {imported?.metricCoverage && (
        <p className="text-[11px] text-slate-500">
          Bao phủ dữ liệu:{' '}
          {Object.entries(imported.metricCoverage)
            .map(
              ([metric, coverage]) =>
                `${metric} ${coverage.available}/${coverage.total} dòng`
            )
            .join(' · ')}
          . Chỉ số thiếu ở bất kỳ dòng nào không được dùng để tính tỷ lệ tổng.
        </p>
      )}
      {!imported && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {labels.map((label, i) => (
            <label key={label} className="workspace-label">
              {label}
              <input
                className="workspace-input w-full"
                type="number"
                min={0}
                step={1}
                value={demo[i]}
                onChange={(e) =>
                  setDemo((prev) =>
                    prev.map((v, j) =>
                      j === i
                        ? Math.max(0, Math.round(Number(e.target.value) || 0))
                        : v
                    )
                  )
                }
              />
            </label>
          ))}
        </div>
      )}
      {!valid ? (
        <p role="alert" className="text-sm text-rose-700">
          Phễu không hợp lệ: số sự kiện bước sau không được lớn hơn bước trước.
        </p>
      ) : (
        <>
          <div className="space-y-3">
            {labels.map((label, i) => (
              <div
                key={label}
                className="grid grid-cols-[100px_1fr] sm:grid-cols-[110px_1fr_130px] gap-3 items-center text-xs"
              >
                <span className="font-semibold">{label}</span>
                <div className="min-w-0">
                  <div className="flex justify-between text-slate-500 mb-1">
                    <span>
                      {values[i] === undefined
                        ? 'Chưa có dữ liệu'
                        : values[i]!.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full"
                      style={{
                        width: `${values[i] === undefined ? 0 : (values[i]! / max) * 100}%`,
                      }}
                    />
                  </div>
                </div>
                <span className="text-slate-500 hidden sm:inline">
                  {i ? rate(values[i], values[i - 1]) : '100% cơ sở'}
                </span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-200">
            <div>
              <p className="text-xs text-slate-500">Click → Purchase</p>
              <strong className="text-lg mono">
                {rate(values[4], values[1])}
              </strong>
            </div>
            <div>
              <p className="text-xs text-slate-500">Giỏ hàng chưa mua</p>
              <strong className="text-lg mono">
                {cohort &&
                values[2] !== undefined &&
                values[2]! > 0 &&
                values[4] !== undefined
                  ? `${((1 - values[4]! / values[2]!) * 100).toFixed(1)}%`
                  : 'Chưa đủ dữ liệu'}
              </strong>
            </div>
            <div>
              <p className="text-xs text-slate-500">Điểm rơi lớn nhất</p>
              <strong className="text-sm">
                {loss
                  ? `${labels[loss.index]} → ${labels[loss.index + 1]} (${(loss.pct * 100).toFixed(1)}%)`
                  : 'Chưa đủ dữ liệu'}
              </strong>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Thanh hiển thị tỷ lệ tuyến tính. Số sự kiện không đồng nghĩa số
            người dùng duy nhất; chưa thể kết luận nguyên nhân rời bỏ nếu thiếu
            dữ liệu hành trình.
          </p>
        </>
      )}
    </section>
  );
}
