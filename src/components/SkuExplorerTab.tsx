'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Pagination, usePagedItems } from '@/components/ui/Pagination';
import { DataBadge } from '@/components/workspace/DataBadge';

import { Download, Star, Trash2 } from 'lucide-react';
import { CompetitionBadge } from '@/components/ui/CompetitionBadge';
import {
  CustomCheckbox,
  CustomSelect,
  SegmentedControl,
} from '@/components/ui/CustomControls';
import { getEffectiveSkuMetrics, getSkuScore } from '@/lib/calculations';
import type {
  PriceTier,
  QuarterCode,
  RegionCode,
  SkuItem,
  SkuViewMode,
  SortOption,
  TimeMode,
} from '@/types/mmo';

interface SkuExplorerTabProps {
  filteredSkus: SkuItem[];
  region: RegionCode;
  timeMode: TimeMode;
  quarter: QuarterCode;
  month: number;
  activeTier: PriceTier | null;
  skuView: SkuViewMode;
  sort: SortOption;
  selectedCompareIds: string[];
  savedSkuIds: string[];
  onChangeSkuView: (mode: SkuViewMode) => void;
  onChangeSort: (sort: SortOption) => void;
  onToggleCompare: (id: string) => void;
  onToggleStar: (id: string) => void;
  onOpenCalcModal: (sku: SkuItem) => void;
  onDeleteCustomSku?: (sku: SkuItem) => void;
  onExportFilteredCsv: () => void;
}

export function SkuExplorerTab({
  filteredSkus,
  region,
  timeMode,
  quarter,
  month,
  activeTier,
  skuView,
  sort,
  selectedCompareIds,
  savedSkuIds,
  onChangeSkuView,
  onChangeSort,
  onToggleCompare,
  onToggleStar,
  onOpenCalcModal,
  onDeleteCustomSku,
  onExportFilteredCsv,
}: SkuExplorerTabProps) {
  const paging = usePagedItems(
    filteredSkus,
    `${region}:${sort}:${timeMode}:${quarter}:${month}`,
    12
  );
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600">
          <span>
            Hiển thị{' '}
            <strong className="text-slate-900 mono">
              {filteredSkus.length}
            </strong>{' '}
            SKU đạt chuẩn
          </span>
          <span className="hidden sm:inline text-slate-300">|</span>
          <span className="text-xs text-teal-700 font-medium">
            Tick tối đa 3 SKU để so sánh trực tiếp
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            value={skuView}
            onChange={onChangeSkuView}
            layoutId="sku-view-mode"
            options={[
              { value: 'grid', label: 'Thẻ (Grid)' },
              { value: 'table', label: 'Bảng (DA/BA)' },
            ]}
          />

          <CustomSelect
            value={sort}
            onChange={(val) => onChangeSort(val as SortOption)}
            ariaLabel="Sắp xếp SKU"
            align="right"
            options={[
              { value: 'score', label: 'Điểm phù hợp mùa vụ' },
              { value: 'margin-desc', label: 'Biên đóng góp cao nhất' },
              { value: 'trend-desc', label: 'Tăng trưởng (Trend YoY)' },
              { value: 'price-desc', label: 'Giá bán cao → thấp' },
              { value: 'price-asc', label: 'Giá bán thấp → cao' },
            ]}
          />

          <button
            type="button"
            onClick={onExportFilteredCsv}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-teal-700 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Xuất CSV
          </button>
        </div>
      </div>

      {skuView === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSkus.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
              Không tìm thấy sản phẩm khớp bộ lọc. Hãy bấm &quot;Đặt lại tất
              cả&quot;.
            </div>
          ) : (
            paging.items.map((sku) => {
              const idStr = String(sku.id);
              const score = getSkuScore(sku, region, timeMode, quarter, month);
              const m = getEffectiveSkuMetrics(sku, region, activeTier);
              const isChecked = selectedCompareIds.includes(idStr);
              const isStarred = savedSkuIds.includes(idStr);

              return (
                <article
                  key={idStr}
                  className={`bg-white rounded-2xl border ${
                    isChecked
                      ? 'border-teal-600 ring-1 ring-teal-500'
                      : 'border-slate-200'
                  } p-4 flex flex-col justify-between gap-3 card-hover`}
                >
                  <div>
                    <div className="mb-2">
                      <DataBadge sku={sku} />
                    </div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 truncate">
                        {sku.category}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {sku.isCustom && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 mono font-bold">
                            {sku.tag || 'IMPORTED'}
                          </span>
                        )}
                        <CompetitionBadge
                          level={sku.competition || 'Trung bình'}
                        />
                        <span className="mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200">
                          {score}/100
                        </span>
                      </div>
                    </div>

                    <SectionTitle
                      as="h3"
                      icon="product"
                      className="text-sm font-bold text-slate-900 leading-snug"
                    >
                      {sku.name}
                    </SectionTitle>

                    <div className="mt-2 grid grid-cols-3 gap-2 bg-slate-50 rounded-xl p-2 text-center border border-slate-100">
                      <div>
                        <div className="text-[10px] text-slate-500">
                          Giá áp dụng
                        </div>
                        <div className="mono text-xs font-bold text-slate-900">
                          ${m.price.toFixed(2)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">
                          Lãi ròng
                        </div>
                        <div
                          className={`mono text-xs font-bold ${
                            m.marginPct >= 15
                              ? 'text-teal-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {m.marginPct.toFixed(1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">
                          Trend / Nặng
                        </div>
                        <div className="mono text-xs font-bold text-indigo-700">
                          {sku.trendYoY ? `${sku.trendYoY > 0 ? '+' : ''}${sku.trendYoY}%` : 'N/A'} · {sku.weightKg || 0.5}kg
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
                      <strong className="text-slate-800">Dữ liệu:</strong>{' '}
                      {sku.evidence}
                    </p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      <strong className="text-slate-800">Góc đánh:</strong>{' '}
                      {sku.angle}
                    </p>
                    <p className="text-[11px] text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1.5 mt-2 border border-amber-200">
                      <strong>Lưu ý:</strong> {sku.barrier}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onToggleStar(idStr)}
                        className={`inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${
                          isStarred
                            ? 'text-amber-500'
                            : 'text-slate-400 hover:text-amber-500'
                        }`}
                        title="Lưu vào danh sách tiềm năng"
                        aria-label="Lưu SKU"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${isStarred ? 'fill-amber-400' : ''}`}
                        />
                      </button>
                      <CustomCheckbox
                        checked={isChecked}
                        onChange={() => onToggleCompare(idStr)}
                        label={
                          <span className="text-xs font-medium text-slate-600">
                            So sánh
                          </span>
                        }
                      />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {sku.isCustom && onDeleteCustomSku && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomSku(sku)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition cursor-pointer"
                          title="Xóa SKU tùy chỉnh này (có thể hoàn tác)"
                          aria-label={`Xóa SKU ${sku.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenCalcModal(sku)}
                        className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold bg-teal-700 text-white hover:bg-teal-800 transition cursor-pointer"
                      >
                        Mô phỏng P&amp;L
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500 uppercase mono">
                <th className="py-2 pr-2">So sánh</th>
                <th className="py-2 pr-3">Sản phẩm (SKU)</th>
                <th className="py-2 pr-3">Ngành</th>
                <th className="py-2 pr-2">Giá bán</th>
                <th className="py-2 pr-2">COGS</th>
                <th className="py-2 pr-2">Nặng</th>
                <th className="py-2 pr-2">Lãi ròng</th>
                <th className="py-2 pr-2">Trend YoY</th>
                <th className="py-2 pr-2">LTV Mult</th>
                <th className="py-2 pr-2">Cạnh tranh</th>
                <th className="py-2 pr-2">Điểm</th>
                <th className="py-2 text-right">Mô phỏng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSkus.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-6 text-center text-slate-500">
                    Không tìm thấy sản phẩm khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                paging.items.map((sku) => {
                  const idStr = String(sku.id);
                  const score = getSkuScore(
                    sku,
                    region,
                    timeMode,
                    quarter,
                    month
                  );
                  const m = getEffectiveSkuMetrics(sku, region, activeTier);
                  const isChecked = selectedCompareIds.includes(idStr);
                  return (
                    <tr key={idStr} className="hover:bg-slate-50">
                      <td className="py-2 pr-2">
                        <CustomCheckbox
                          checked={isChecked}
                          onChange={() => onToggleCompare(idStr)}
                          ariaLabel={`So sánh ${sku.name}`}
                        />
                      </td>
                      <td className="py-2 pr-3 font-semibold text-slate-900">
                        {sku.name}
                      </td>
                      <td className="py-2 pr-3 text-slate-600">
                        {sku.category}
                      </td>
                      <td className="py-2 pr-2 mono font-semibold">
                        ${m.price.toFixed(2)}
                      </td>
                      <td className="py-2 pr-2 mono">${m.cogs.toFixed(2)}</td>
                      <td className="py-2 pr-2 mono">
                        {sku.weightKg || 0.5}kg
                      </td>
                      <td
                        className={`py-2 pr-2 mono font-bold ${
                          m.marginPct >= 15 ? 'text-teal-700' : 'text-amber-700'
                        }`}
                      >
                        {m.marginPct.toFixed(1)}%
                      </td>
                      <td className="py-2 pr-2 mono text-indigo-700">
                        {sku.trendYoY ? `${sku.trendYoY > 0 ? '+' : ''}${sku.trendYoY}%` : 'N/A'}
                      </td>
                      <td className="py-2 pr-2 mono">
                        {(sku.ltvMult || 1.5).toFixed(1)}x
                      </td>
                      <td className="py-2 pr-2">
                        <CompetitionBadge
                          level={sku.competition || 'Trung bình'}
                        />
                      </td>
                      <td className="py-2 pr-2 mono font-bold text-teal-700">
                        {score}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenCalcModal(sku)}
                          className="px-2 py-1 rounded bg-teal-50 text-teal-800 border border-teal-200 font-semibold cursor-pointer"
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
      )}
      <Pagination {...paging} />
    </div>
  );
}
