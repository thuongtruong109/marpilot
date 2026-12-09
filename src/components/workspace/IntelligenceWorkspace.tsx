'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ShieldAlert,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { CustomSelect } from '@/components/ui/CustomControls';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import {
  analyzeProduct,
  reviewKey,
  productFingerprint,
  isReviews,
  LIFECYCLE_STATUS_LABELS,
  STAGES,
  STATUS_LABELS,
  type LifecycleStatus,
  type Reviews,
} from '@/lib/intelligence';
import type {
  PriceTier,
  QuarterCode,
  RegionCode,
  SkuItem,
  TabId,
  TimeMode,
} from '@/types/mmo';
import type { ViewFilters } from '@/lib/navigation';
import { Pagination, usePagedItems } from '@/components/ui/Pagination';
import { StorageStatus } from './StorageStatus';
import { isViews, type SavedView } from '@/lib/workspace-schema';
import { ResearchJournal } from './ResearchJournal';
import { DataBadge } from './DataBadge';

interface Props {
  skus: SkuItem[];
  region: RegionCode;
  activeTier: PriceTier | null;
  timeMode: TimeMode;
  quarter: QuarterCode;
  month: number;
  savedIds: string[];
  onWatch: (id: string) => void;
  onCalculate: (sku: SkuItem) => void;
  onNavigate: (tab: TabId) => void;
  onCaptureView?: () => ViewFilters;
  onApplyView?: (filters: ViewFilters) => void;
}

export function IntelligenceWorkspace({
  skus,
  region,
  activeTier,
  timeMode,
  quarter,
  month,
  savedIds,
  onWatch,
  onCalculate,
  onNavigate,
  onCaptureView,
  onApplyView,
}: Props) {
  const [reviews, setReviews, storageError, reviewStorage] =
    useLocalWorkspace<Reviews>('marpilot_reviews_v1', {}, isReviews);
  const [views, setViews, viewError] = useLocalWorkspace<SavedView[]>(
    'marpilot_views_v1',
    [],
    isViews
  );
  const [selectedId, setSelectedId] = useState('');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const media = matchMedia('(min-width: 1280px)');
    const update = () => {
      setWide(media.matches);
      if (media.matches) setInspectorOpen(false);
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setInspectorOpen(false);
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, []);

  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('all');
  const [viewName, setViewName] = useState('');
  const [message, setMessage] = useState('');
  const [sort, setSort] = useState<
    'score' | 'adjusted' | 'confidence' | 'margin'
  >('score');

  const products = useMemo(
    () =>
      skus.map((sku) => ({
        sku,
        analysis: analyzeProduct(
          sku,
          { region, tier: activeTier, timeMode, quarter, month },
          reviews[reviewKey(sku.id, region)]
        ),
      })),
    [skus, region, activeTier, timeMode, quarter, month, reviews]
  );

  const visible = products
    .filter(({ sku, analysis }) => {
      return (
        `${sku.name} ${sku.category} ${sku.source}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (mode !== 'watch' || savedIds.includes(String(sku.id))) &&
        (mode !== 'blocked' || analysis.blocked) &&
        (mode !== 'review' || !analysis.eligible)
      );
    })
    .sort((a, b) =>
      sort === 'margin'
        ? b.analysis.metrics.marginPct - a.analysis.metrics.marginPct
        : sort === 'confidence'
          ? b.analysis.provenance.confidence - a.analysis.provenance.confidence
          : sort === 'adjusted'
            ? b.analysis.confidenceAdjustedScore -
              a.analysis.confidenceAdjustedScore
            : b.analysis.score - a.analysis.score
    );

  const selected =
    visible.find((p) => String(p.sku.id) === selectedId) ?? visible[0];
  const review = selected
    ? (reviews[reviewKey(selected.sku.id, region)] ?? {
        stage: 0,
        safety: 'pending' as const,
        note: '',
        updatedAt: '',
        lifecycleStatus: 'active' as LifecycleStatus,
        statusReason: '',
      })
    : null;

  function updateReview(patch: Partial<NonNullable<typeof review>>) {
    if (!selected || !review) return;
    void setReviews((prev) => {
      const key = reviewKey(selected.sku.id, region);
      const current = prev[key] ?? review;
      if (patch.safety === 'clear' && !current.note.trim())
        throw new Error('Cần ghi bằng chứng trước khi xác nhận đã rà soát.');
      if (
        patch.stage !== undefined &&
        patch.stage >= 3 &&
        !analyzeProduct(
          selected.sku,
          { region, tier: activeTier, timeMode, quarter, month },
          current
        ).eligible
      )
        throw new Error(
          'Dữ liệu hoặc đánh giá vừa thay đổi; cần rà soát lại trước khi chuyển giai đoạn.'
        );
      return {
        ...prev,
        [key]: {
          ...current,
          ...patch,
          market: region,
          productFingerprint:
            patch.safety === 'clear'
              ? productFingerprint(selected.sku)
              : current.productFingerprint,
          expiresAt:
            patch.safety === 'clear'
              ? new Date(Date.now() + 30 * 86400000).toISOString()
              : current.expiresAt,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }

  const paging = usePagedItems(visible, `${query}:${mode}:${sort}:${region}`);
  const money = (v: number) =>
    v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-slate-900 p-5 sm:p-7 text-white bg-exec-grid">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-widest text-teal-300 mono">
              MARPILOT · INTELLIGENCE WORKSPACE
            </p>
            <SectionTitle
              as="h2"
              icon="radar"
              className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight"
            >
              Từ cơ hội đến quyết định có căn cứ.
            </SectionTitle>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Đánh giá đa chiều tách biệt 7 trục: Điểm cơ hội, Điểm hiệu chỉnh
              độ phủ, Độ đầy đủ dữ liệu, Chất lượng bằng chứng, Độ tươi, Rủi ro
              thương mại và Rủi ro tuân thủ ({region}).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('sync')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-teal-500 transition shadow-sm cursor-pointer"
          >
            <span>Nạp dữ liệu của bạn</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ['Sản phẩm trong phạm vi', products.length],
            [
              'Đã theo dõi',
              products.filter((p) => savedIds.includes(String(p.sku.id)))
                .length,
            ],
            [
              'Cần kiểm chứng',
              products.filter(
                (p) => !p.analysis.eligible && !p.analysis.blocked
              ).length,
            ],
            [
              'Đang tạm chặn',
              products.filter((p) => p.analysis.blocked).length,
            ],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3"
            >
              <div className="text-[11px] font-medium text-slate-300">
                {label}
              </div>
              <div className="mt-1 text-2xl font-bold mono">{value}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="px-1 text-xs leading-5 text-slate-500">
        <strong>Minh bạch dữ liệu:</strong> Danh mục tích hợp là mô phỏng; chi
        phí và điểm số dùng để nghiên cứu. Thuế mặc định 12% là giả định trên
        giá vốn hải quan, chưa gồm VAT/GST, thuế doanh nghiệp và toàn bộ chi phí
        cố định. Chọn một sản phẩm để xem 7 chiều đánh giá và nguồn gốc từng
        trường.
      </div>

      <StorageStatus
        error={storageError || viewError}
        ready={reviewStorage.ready}
        saving={reviewStorage.saving}
        onRetry={reviewStorage.retry}
      />

      <section className="enterprise-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <SlidersHorizontal className="h-4 w-4 text-teal-600 shrink-0" />
          <input
            aria-label="Tìm trong workspace"
            className="workspace-input flex-1 min-w-44 h-9"
            placeholder="Tên sản phẩm, ngành hàng, nguồn dữ liệu…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <CustomSelect
            ariaLabel="Lọc trạng thái workspace"
            variant="subtle"
            size="sm"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'all', label: 'Tất cả trạng thái' },
              { value: 'watch', label: 'Đang theo dõi' },
              { value: 'review', label: 'Cần kiểm chứng' },
              { value: 'blocked', label: 'Tạm chặn' },
            ]}
          />
          <CustomSelect
            ariaLabel="Sắp xếp cơ hội"
            variant="subtle"
            size="sm"
            align="right"
            value={sort}
            onChange={(val) => setSort(val as typeof sort)}
            options={[
              { value: 'score', label: 'Điểm cơ hội ↓' },
              { value: 'adjusted', label: 'Điểm hiệu chỉnh độ phủ ↓' },
              { value: 'confidence', label: 'Mức đầy đủ đầu vào ↓' },
              { value: 'margin', label: 'Biên đóng góp ↓' },
            ]}
          />
        </div>
        <div className="flex flex-wrap gap-2 items-center pt-2 border-t border-slate-100">
          <input
            className="workspace-input h-9 min-w-40"
            aria-label="Tên góc nhìn"
            placeholder="Lưu góc nhìn hiện tại…"
            maxLength={60}
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
          />
          <button
            type="button"
            className="workspace-button h-9"
            disabled={
              !viewName.trim() ||
              (views.length >= 20 &&
                !views.some((view) => view.name === viewName.trim()))
            }
            onClick={() => {
              const persistedSort =
                sort === 'adjusted' ? 'score' : sort;
              setViews((prev) => [
                ...prev.filter((v) => v.name !== viewName.trim()),
                {
                  name: viewName.trim(),
                  query,
                  mode,
                  sort: persistedSort,
                  filters: onCaptureView?.(),
                },
              ]);
              setViewName('');
            }}
          >
            Lưu góc nhìn
          </button>
          {views.map((v) => (
            <span
              key={v.name}
              className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden"
            >
              <button
                type="button"
                className="px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 transition cursor-pointer"
                onClick={() => {
                  setQuery(v.query);
                  setMode(v.mode);
                  if (v.sort) setSort(v.sort as typeof sort);
                  if (v.filters) onApplyView?.(v.filters);
                }}
              >
                {v.name}
              </button>
              <button
                type="button"
                className="px-2 py-1.5 text-xs text-slate-400 hover:text-rose-600 hover:bg-slate-100 transition cursor-pointer"
                aria-label={`Xóa góc nhìn ${v.name}`}
                onClick={() =>
                  setViews((prev) => prev.filter((x) => x.name !== v.name))
                }
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.4fr)_minmax(360px,1fr)] gap-5 items-stretch">
        <section className="enterprise-card rounded-2xl overflow-hidden min-w-0 flex flex-col xl:h-[820px]">
          <div className="p-4 sm:px-5 border-b border-slate-200 shrink-0 flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <SectionTitle
                  as="h3"
                  icon="radar"
                  className="font-bold text-sm text-slate-900"
                >
                  Opportunity Radar
                </SectionTitle>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 mono">
                  {visible.length} sản phẩm
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Điểm cơ hội chuẩn hóa kèm điểm hiệu chỉnh Bayesian theo độ phủ
                dữ liệu thực tế.
              </p>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 sticky top-0 z-10 border-b border-slate-200/80">
                <tr>
                  <th className="px-4 py-2.5 text-left font-bold uppercase tracking-wider text-[10px]">
                    Sản phẩm / bằng chứng
                  </th>
                  <th className="px-3 py-2.5 text-right font-bold uppercase tracking-wider text-[10px]">
                    Cơ hội / Hiệu chỉnh
                  </th>
                  <th className="px-3 py-2.5 text-right font-bold uppercase tracking-wider text-[10px]">
                    Biên %
                  </th>
                  <th className="px-3 py-2.5 text-center font-bold uppercase tracking-wider text-[10px]">
                    Lưu
                  </th>
                </tr>
              </thead>
              <tbody>
                {paging.items.map(({ sku, analysis }) => {
                  const isSelected = selected?.sku.id === sku.id;
                  const isSaved = savedIds.includes(String(sku.id));
                  return (
                    <tr
                      key={sku.id}
                      onClick={() => {
                        setSelectedId(String(sku.id));
                        if (!wide) setInspectorOpen(true);
                      }}
                      className={`border-t border-slate-100 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-teal-50/80 ring-1 ring-inset ring-teal-500/30'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(String(sku.id));
                            if (!wide) setInspectorOpen(true);
                          }}
                          className="text-left font-semibold text-slate-900 hover:text-teal-700 cursor-pointer"
                        >
                          {sku.name}
                        </button>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {sku.category}
                        </div>
                        <div className="mt-2">
                          <DataBadge sku={sku} />
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right mono font-bold text-slate-900">
                        {analysis.score.toFixed(1)}
                        <div className="text-[10px] text-teal-700 font-semibold">
                          Adj: {analysis.confidenceAdjustedScore.toFixed(1)}
                        </div>
                        <div className="text-[10px] text-slate-500 font-normal">
                          {analysis.coverage}% trọng số
                        </div>
                      </td>
                      <td
                        className={`px-3 py-3 text-right mono font-semibold ${
                          analysis.metrics.profit <= 0
                            ? 'text-rose-700'
                            : 'text-teal-700'
                        }`}
                      >
                        {analysis.metrics.marginPct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          aria-label={`${isSaved ? 'Bỏ theo dõi' : 'Theo dõi'} ${sku.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onWatch(String(sku.id));
                          }}
                          className="p-1 rounded-lg hover:bg-amber-50 transition cursor-pointer"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              isSaved
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-slate-400'
                            }`}
                          />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!visible.length && (
              <p className="p-8 text-center text-sm text-slate-500">
                Không có sản phẩm phù hợp. Thay đổi bộ lọc hoặc nạp thêm dữ
                liệu.
              </p>
            )}
          </div>
          <Pagination {...paging} />
        </section>

        {inspectorOpen && !wide && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/60"
            aria-hidden="true"
            onClick={() => setInspectorOpen(false)}
          />
        )}

        {selected && review ? (
          <aside
            className={`enterprise-card rounded-2xl overflow-hidden min-w-0 flex-col xl:h-[820px] ${inspectorOpen && !wide ? 'fixed inset-3 z-50 flex max-h-[calc(100dvh-24px)]' : 'hidden xl:flex'}`}
            role={inspectorOpen && !wide ? 'dialog' : undefined}
            aria-modal={inspectorOpen && !wide ? true : undefined}
            aria-label="Chi tiết sản phẩm"
          >
            <div className="p-4 sm:p-5 border-b border-slate-200 shrink-0 space-y-4">
              <div>
                <button
                  type="button"
                  className="workspace-button xl:hidden self-end mb-2"
                  onClick={() => setInspectorOpen(false)}
                >
                  Đóng chi tiết
                </button>
                <p className="text-[10px] font-bold tracking-widest text-teal-700 mono uppercase">
                  PRODUCT INSPECTOR · 7-AXIS EVALUATION
                </p>
                <SectionTitle
                  as="h3"
                  icon="product"
                  className="mt-1 text-base sm:text-lg font-bold text-slate-900 leading-snug"
                >
                  {selected.sku.name}
                </SectionTitle>
                <div
                  className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                    selected.analysis.blocked
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : selected.analysis.eligible
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>{selected.analysis.decision}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  ['Giá bán kịch bản', money(selected.analysis.metrics.price)],
                  ['Đóng góp / đơn', money(selected.analysis.metrics.profit)],
                  [
                    'CPA hòa vốn',
                    money(
                      selected.analysis.metrics.price -
                        (selected.analysis.metrics.totalCost -
                          (selected.analysis.metrics.price *
                            selected.analysis.metrics.adsPct) /
                            100)
                    ),
                  ],
                  [
                    'ROAS hòa vốn',
                    selected.analysis.metrics.breakEvenRoas > 0
                      ? `${selected.analysis.metrics.breakEvenRoas.toFixed(2)}x`
                      : 'Không thể hòa vốn',
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5"
                  >
                    <div className="text-[10px] font-medium text-slate-500">
                      {label}
                    </div>
                    <div className="mt-0.5 font-bold mono text-sm text-slate-900">
                      {value}
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="workspace-button w-full"
                onClick={() => onCalculate(selected.sku)}
              >
                Mở mô phỏng chi phí &amp; quảng cáo
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-5">
              {/* 7 Independent Dimensions Matrix (AUD-03 / Audit §14.5) */}
              <div className="rounded-xl border border-teal-200/80 bg-teal-50/30 p-3.5 space-y-2 text-xs">
                <div className="font-bold text-slate-900 uppercase tracking-wide text-[11px]">
                  7 Trục Đánh giá Độc lập (Canonical v2.0)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    [
                      '1. Điểm cơ hội thô',
                      `${selected.analysis.dimensions.opportunityScore}/100`,
                    ],
                    [
                      '2. Điểm hiệu chỉnh độ phủ',
                      `${selected.analysis.dimensions.confidenceAdjustedScore}/100`,
                    ],
                    [
                      '3. Độ đầy đủ đầu vào',
                      `${selected.analysis.dimensions.dataCompleteness}%`,
                    ],
                    [
                      '4. Chất lượng bằng chứng',
                      `${selected.analysis.dimensions.evidenceQuality}/100`,
                    ],
                    [
                      '5. Độ tươi dữ liệu',
                      `${selected.analysis.dimensions.freshnessScore}/100`,
                    ],
                    [
                      '6. Rủi ro thương mại',
                      `${selected.analysis.dimensions.commercialRisk.level.toUpperCase()} (${selected.analysis.dimensions.commercialRisk.score})`,
                    ],
                  ].map(([k, val]) => (
                    <div
                      key={k}
                      className="rounded-lg bg-white border border-slate-200/80 px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] text-slate-600">{k}</span>
                      <span className="mono font-bold text-slate-900">
                        {val}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg bg-white border border-slate-200/80 px-2.5 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-600">
                    7. Rủi ro tuân thủ &amp; IP
                  </span>
                  <span className="mono font-bold text-slate-900">
                    {selected.analysis.dimensions.complianceRisk.level.toUpperCase()}
                  </span>
                </div>
              </div>

              <details
                open
                className="group rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
              >
                <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-bold text-slate-900 uppercase tracking-wide [&::-webkit-details-marker]:hidden">
                  <SectionTitle as="span" icon="chart">
                    Điểm số &amp; phương pháp
                  </SectionTitle>
                  <ChevronDown className="w-4 h-4 text-slate-400 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <div className="mt-3 space-y-2">
                  {selected.analysis.factors.map((f) => (
                    <div
                      key={f.label}
                      className="flex justify-between gap-2 text-xs"
                    >
                      <span className="text-slate-600">
                        {f.label} · {f.weight}%
                      </span>
                      <span className="mono font-semibold text-slate-900">
                        {f.value === null
                          ? 'Chưa có dữ liệu'
                          : f.value.toFixed(0)}
                      </span>
                    </div>
                  ))}
                  <p className="text-[11px] text-slate-500 leading-5 pt-1 border-t border-slate-200/70">
                    Điểm cơ hội = Σ(điểm × trọng số) / tổng trọng số có dữ liệu.
                    Điểm hiệu chỉnh độ phủ co hồi quy Bayesian về mốc trung tính
                    50 khi tỷ lệ dữ liệu thực thấp, giúp SKU thiếu dữ liệu không
                    vượt mặt SKU đã kiểm chứng.
                  </p>
                </div>
              </details>

              <details
                open
                className="group rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
              >
                <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-bold text-slate-900 uppercase tracking-wide [&::-webkit-details-marker]:hidden">
                  <SectionTitle as="span" icon="database">
                    Nguồn dữ liệu &amp; Provenance từng trường
                  </SectionTitle>
                  <ChevronDown className="w-4 h-4 text-slate-400 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <dl className="mt-3 space-y-2.5 text-xs">
                  <div>
                    <dt className="text-[11px] font-semibold text-slate-500">
                      Trạng thái / đơn vị
                    </dt>
                    <dd className="text-slate-800">
                      {STATUS_LABELS[selected.analysis.provenance.status]} · USD
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-slate-500">
                      Nguồn
                    </dt>
                    <dd className="break-words text-slate-800">
                      {selected.analysis.provenance.source}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-slate-500">
                      Thu thập
                    </dt>
                    <dd className="text-slate-800">
                      {selected.analysis.provenance.collectedAt ??
                        'Chưa ghi nhận'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-slate-500">
                      Nguồn gốc từng trường số liệu
                    </dt>
                    <dd className="mt-1 grid grid-cols-2 gap-1.5">
                      {Object.values(selected.analysis.fieldProvenance).map(
                        (fp) => (
                          <div
                            key={fp.field}
                            className="rounded bg-white border border-slate-200 px-2 py-1 flex items-center justify-between gap-1 text-[10px]"
                          >
                            <span className="font-semibold text-slate-700 mono">
                              {fp.field}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 mono uppercase">
                              {fp.sourceType}
                            </span>
                          </div>
                        )
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-slate-500">
                      Phương pháp
                    </dt>
                    <dd className="leading-5 text-slate-800">
                      {selected.analysis.provenance.method}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold text-slate-500">
                      Bằng chứng / giả định
                    </dt>
                    <dd className="leading-5 text-slate-800">
                      {selected.sku.evidence}
                    </dd>
                  </div>
                </dl>
              </details>

              <ResearchJournal
                key={`${selected.sku.id}:${region}`}
                skuId={String(selected.sku.id)}
                region={region}
                retailPrice={selected.analysis.metrics.price}
                dutyPct={selected.analysis.metrics.dutyPct}
              />

              <fieldset
                disabled={!reviewStorage.ready}
                className="min-w-0 border-t border-slate-200 pt-4 space-y-3"
              >
                <SectionTitle
                  as="h4"
                  icon="shield"
                  className="text-xs font-bold text-slate-900 uppercase tracking-wide"
                >
                  Kiểm chứng &amp; vòng đời triển khai
                </SectionTitle>
                <p className="text-xs text-slate-600 leading-5">
                  {selected.sku.barrier}
                </p>
                <textarea
                  aria-label="Ghi chú kiểm chứng"
                  className="workspace-input w-full min-h-20"
                  maxLength={3000}
                  value={review.note}
                  placeholder="Ghi nguồn kiểm tra IP, an toàn, báo giá và bằng chứng…"
                  onChange={(e) => updateReview({ note: e.target.value })}
                />
                <CustomSelect
                  ariaLabel="Đánh giá rủi ro sản phẩm"
                  className="w-full"
                  size="sm"
                  value={review.safety}
                  onChange={(nextSafety) => {
                    if (nextSafety === 'clear' && !review.note.trim()) {
                      setMessage(
                        'Cần ghi bằng chứng trước khi xác nhận đã rà soát.'
                      );
                      return;
                    }
                    updateReview({
                      safety: nextSafety as typeof review.safety,
                    });
                    setMessage('');
                  }}
                  options={[
                    { value: 'pending', label: 'Chưa rà soát an toàn & IP' },
                    { value: 'clear', label: 'Người dùng đã rà soát' },
                    { value: 'blocked', label: 'Chặn: rủi ro nghiêm trọng' },
                  ]}
                />
                <CustomSelect
                  ariaLabel="Trạng thái vòng đời SKU"
                  className="w-full"
                  size="sm"
                  value={review.lifecycleStatus ?? 'active'}
                  onChange={(val) =>
                    updateReview({ lifecycleStatus: val as LifecycleStatus })
                  }
                  options={Object.entries(LIFECYCLE_STATUS_LABELS).map(
                    ([value, label]) => ({ value, label })
                  )}
                />
                {(review.lifecycleStatus ?? 'active') !== 'active' && (
                  <input
                    type="text"
                    aria-label="Lý do chuyển trạng thái vòng đời"
                    maxLength={500}
                    value={review.statusReason ?? ''}
                    onChange={(e) =>
                      updateReview({ statusReason: e.target.value })
                    }
                    placeholder="Ghi lý do từ chối / tạm dừng / hết hàng…"
                    className="workspace-input w-full"
                  />
                )}
                <CustomSelect
                  ariaLabel="Giai đoạn sản phẩm"
                  className="w-full"
                  size="sm"
                  value={String(review.stage)}
                  onChange={(val) => {
                    const stage = Number(val);
                    if (stage >= 3 && !selected.analysis.eligible) {
                      setMessage(
                        'Chưa đủ điều kiện: cần dữ liệu đầy đủ ≥60%, ngày quan sát còn hiệu lực, biên dương, trạng thái active và hoàn tất rà soát rủi ro.'
                      );
                      return;
                    }
                    updateReview({ stage });
                    setMessage('');
                  }}
                  options={STAGES.map((stage, i) => ({
                    value: String(i),
                    label: `${i + 1}. ${stage}`,
                  }))}
                />
                <p className="text-[11px] text-slate-500 leading-5">
                  Rà soát thủ công không tự nâng trạng thái thành dữ liệu đã đối
                  chiếu. Đây là kế hoạch nội bộ, không tự đăng bán hoặc chi
                  tiền.
                </p>
                {message && (
                  <p
                    role="status"
                    className="text-xs text-amber-700 font-medium"
                  >
                    {message}
                  </p>
                )}
              </fieldset>
            </div>
          </aside>
        ) : (
          <aside className="enterprise-card rounded-2xl p-6 flex items-center justify-center text-center text-sm text-slate-500 xl:h-[820px]">
            Chọn một sản phẩm từ Opportunity Radar để xem chi tiết phân tích.
          </aside>
        )}
      </div>
    </div>
  );
}
