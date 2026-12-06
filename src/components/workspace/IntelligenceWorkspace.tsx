'use client';

import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ShieldAlert,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import {
  analyzeProduct,
  isReviews,
  STAGES,
  STATUS_LABELS,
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
}
type View = { name: string; query: string; mode: string };
const isViews = (v: unknown): v is View[] =>
  Array.isArray(v) &&
  v.length <= 20 &&
  v.every(
    (x) =>
      x &&
      typeof x.name === 'string' &&
      typeof x.query === 'string' &&
      ['all', 'watch', 'blocked', 'review'].includes(x.mode)
  );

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
}: Props) {
  const [reviews, setReviews, storageError] = useLocalWorkspace<Reviews>(
    'marpilot_reviews_v1',
    {},
    isReviews
  );
  const [views, setViews, viewError] = useLocalWorkspace<View[]>(
    'marpilot_views_v1',
    [],
    isViews
  );
  const [selectedId, setSelectedId] = useState('');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('all');
  const [viewName, setViewName] = useState('');
  const [message, setMessage] = useState('');
  const [sort, setSort] = useState<'score' | 'confidence' | 'margin'>('score');
  const products = useMemo(
    () =>
      skus.map((sku) => ({
        sku,
        analysis: analyzeProduct(
          sku,
          { region, tier: activeTier, timeMode, quarter, month },
          reviews[String(sku.id)]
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
          : b.analysis.score - a.analysis.score
    );
  const selected =
    visible.find((p) => String(p.sku.id) === selectedId) ?? visible[0];
  const review = selected
    ? (reviews[String(selected.sku.id)] ?? {
        stage: 0,
        safety: 'pending' as const,
        note: '',
        updatedAt: '',
      })
    : null;
  function updateReview(patch: Partial<NonNullable<typeof review>>) {
    if (!selected || !review) return;
    setReviews((prev) => ({
      ...prev,
      [String(selected.sku.id)]: {
        ...review,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    }));
  }
  const money = (v: number) =>
    v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-slate-900 p-5 sm:p-7 text-white bg-exec-grid">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-widest text-teal-300">
              MARPILOT · INTELLIGENCE WORKSPACE
            </p>
            <h2 className="mt-2 text-xl sm:text-2xl font-bold">
              Từ cơ hội đến quyết định có căn cứ.
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">
              Sản phẩm, lợi nhuận, nguồn dữ liệu và kế hoạch triển khai trong
              cùng một không gian. Bộ lọc toàn cục đang áp dụng cho {region}.
            </p>
          </div>
          <button
            onClick={() => onNavigate('sync')}
            className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold hover:bg-teal-500"
          >
            Nạp dữ liệu của bạn <ArrowUpRight className="inline h-4 w-4" />
          </button>
        </div>
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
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
              className="rounded-xl border border-white/10 bg-white/5 p-3"
            >
              <div className="text-xs text-slate-300">{label}</div>
              <div className="mt-1 text-2xl font-bold mono">{value}</div>
            </div>
          ))}
        </div>
      </section>
      <div className="px-1 text-xs leading-5 text-slate-500">
        <strong>Minh bạch dữ liệu:</strong> Danh mục tích hợp là mô phỏng; chi
        phí và điểm số dùng để nghiên cứu. Thuế mặc định 12% là giả định trên
        giá vốn hải quan, chưa gồm VAT/GST, thuế doanh nghiệp và toàn bộ chi phí
        cố định. Chọn một sản phẩm để xem phương pháp và phần dữ liệu còn thiếu.
      </div>
      {(storageError || viewError) && (
        <p role="alert" className="text-sm text-rose-700">
          {storageError || viewError}
        </p>
      )}
      <section className="enterprise-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <SlidersHorizontal className="h-4 w-4 text-teal-600" />
          <input
            aria-label="Tìm trong workspace"
            className="workspace-input flex-1 min-w-40"
            placeholder="Tên sản phẩm, ngành hàng, nguồn dữ liệu…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Lọc trạng thái workspace"
            className="workspace-input"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="watch">Đang theo dõi</option>
            <option value="review">Cần kiểm chứng</option>
            <option value="blocked">Tạm chặn</option>
          </select>
          <select
            aria-label="Sắp xếp cơ hội"
            className="workspace-input"
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
          >
            <option value="score">Điểm cơ hội ↓</option>
            <option value="confidence">Độ tin cậy ↓</option>
            <option value="margin">Biên đóng góp ↓</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <input
            className="workspace-input"
            aria-label="Tên góc nhìn"
            placeholder="Tên góc nhìn"
            maxLength={60}
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
          />
          <button
            className="workspace-button"
            disabled={!viewName.trim() || views.length >= 20}
            onClick={() => {
              setViews((prev) => [
                ...prev.filter((v) => v.name !== viewName.trim()),
                { name: viewName.trim(), query, mode },
              ]);
              setViewName('');
            }}
          >
            Lưu góc nhìn
          </button>
          {views.map((v) => (
            <span
              key={v.name}
              className="inline-flex rounded-lg border border-slate-200"
            >
              <button
                className="px-2 py-1 text-xs text-teal-700"
                onClick={() => {
                  setQuery(v.query);
                  setMode(v.mode);
                }}
              >
                {v.name}
              </button>
              <button
                className="px-2 text-slate-500"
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
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,1fr)] gap-5 items-start">
        <section className="enterprise-card rounded-2xl overflow-hidden min-w-0">
          <div className="p-4 border-b border-slate-200">
            <h3 className="font-bold text-sm">
              Opportunity Radar{' '}
              <span className="text-slate-500 font-normal">
                · {visible.length} sản phẩm
              </span>
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Điểm cơ hội chuẩn hóa trên các yếu tố có dữ liệu; độ tin cậy đánh
              giá riêng.
            </p>
          </div>
          <div className="overflow-auto max-h-[780px]">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 sticky top-0">
                <tr>
                  <th className="p-3 text-left">Sản phẩm / bằng chứng</th>
                  <th className="p-3 text-right">Cơ hội</th>
                  <th className="p-3 text-right">Biên %</th>
                  <th className="p-3">Lưu</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ sku, analysis }) => (
                  <tr
                    key={sku.id}
                    className={`border-t border-slate-100 ${selected?.sku.id === sku.id ? 'bg-teal-50' : ''}`}
                  >
                    <td className="p-3">
                      <button
                        onClick={() => setSelectedId(String(sku.id))}
                        className="text-left font-semibold text-slate-900 hover:text-teal-700"
                      >
                        {sku.name}
                      </button>
                      <div className="mt-1 text-[10px] text-slate-500">
                        {sku.category}
                      </div>
                      <div className="mt-2">
                        <DataBadge sku={sku} />
                      </div>
                    </td>
                    <td className="p-3 text-right mono font-bold">
                      {analysis.score.toFixed(1)}
                      <div className="text-[10px] text-slate-500 font-normal">
                        {analysis.coverage}% trọng số
                      </div>
                    </td>
                    <td
                      className={`p-3 text-right mono ${analysis.metrics.profit <= 0 ? 'text-rose-700' : 'text-teal-700'}`}
                    >
                      {analysis.metrics.marginPct.toFixed(1)}
                    </td>
                    <td className="p-3">
                      <button
                        aria-label={`${savedIds.includes(String(sku.id)) ? 'Bỏ theo dõi' : 'Theo dõi'} ${sku.name}`}
                        onClick={() => onWatch(String(sku.id))}
                      >
                        <Star
                          className={`h-4 w-4 ${savedIds.includes(String(sku.id)) ? 'fill-amber-400 text-amber-500' : 'text-slate-400'}`}
                        />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && (
              <p className="p-8 text-center text-sm text-slate-500">
                Không có sản phẩm phù hợp. Thay đổi bộ lọc hoặc nạp thêm dữ
                liệu.
              </p>
            )}
          </div>
        </section>
        {selected && review && (
          <aside
            className="enterprise-card rounded-2xl p-5 space-y-5 min-w-0"
            aria-label="Chi tiết sản phẩm"
          >
            <div>
              <p className="text-[10px] font-bold tracking-widest text-teal-700">
                PRODUCT INSPECTOR
              </p>
              <h3 className="mt-1 text-lg font-bold">{selected.sku.name}</h3>
              <p
                className={`mt-2 text-xs font-bold ${selected.analysis.blocked ? 'text-rose-700' : 'text-amber-700'}`}
              >
                <ShieldAlert className="inline h-4 w-4 mr-1" />
                {selected.analysis.decision}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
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
                <div key={label} className="rounded-xl bg-slate-50 p-3">
                  <div className="text-[10px] text-slate-500">{label}</div>
                  <div className="mt-1 font-bold mono text-sm">{value}</div>
                </div>
              ))}
            </div>
            <button
              className="workspace-button w-full"
              onClick={() => onCalculate(selected.sku)}
            >
              Mở mô phỏng chi phí & quảng cáo
            </button>
            <details open>
              <summary className="cursor-pointer text-sm font-bold">
                Điểm số & phương pháp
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
                    <span className="mono">
                      {f.value === null
                        ? 'Chưa có dữ liệu'
                        : f.value.toFixed(0)}
                    </span>
                  </div>
                ))}
                <p className="text-[11px] text-slate-500 leading-5">
                  Điểm = Σ(điểm × trọng số) / tổng trọng số có dữ liệu. Biên:
                  chặn trong 0–100 từ biên % × 2; tăng trưởng: chặn từ 50 + YoY;
                  cạnh tranh: thấp 80, vừa 50, cao 20. Chưa hiệu chỉnh bằng kết
                  quả kinh doanh.
                </p>
              </div>
            </details>
            <details open>
              <summary className="cursor-pointer text-sm font-bold">
                Nguồn dữ liệu
              </summary>
              <dl className="mt-3 space-y-2 text-xs">
                <div>
                  <dt className="text-slate-500">Trạng thái / đơn vị</dt>
                  <dd>
                    {STATUS_LABELS[selected.analysis.provenance.status]} · USD
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Nguồn</dt>
                  <dd className="break-words">
                    {selected.analysis.provenance.source}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Thu thập</dt>
                  <dd>
                    {selected.analysis.provenance.collectedAt ??
                      'Chưa ghi nhận'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Phương pháp</dt>
                  <dd className="leading-5">
                    {selected.analysis.provenance.method}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Bằng chứng / giả định</dt>
                  <dd className="leading-5">{selected.sku.evidence}</dd>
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
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <h4 className="text-sm font-bold">
                Kiểm chứng & vòng đời triển khai
              </h4>
              <p className="text-xs text-slate-600">{selected.sku.barrier}</p>
              <textarea
                aria-label="Ghi chú kiểm chứng"
                className="workspace-input w-full min-h-20"
                maxLength={3000}
                value={review.note}
                placeholder="Ghi nguồn kiểm tra IP, an toàn, báo giá và bằng chứng…"
                onChange={(e) => updateReview({ note: e.target.value })}
              />
              <select
                aria-label="Đánh giá rủi ro sản phẩm"
                className="workspace-input w-full"
                value={review.safety}
                onChange={(e) => {
                  if (e.target.value === 'clear' && !review.note.trim()) {
                    setMessage(
                      'Cần ghi bằng chứng trước khi xác nhận đã rà soát.'
                    );
                    return;
                  }
                  updateReview({
                    safety: e.target.value as typeof review.safety,
                  });
                  setMessage('');
                }}
              >
                <option value="pending">Chưa rà soát an toàn & IP</option>
                <option value="clear">Người dùng đã rà soát</option>
                <option value="blocked">Chặn: rủi ro nghiêm trọng</option>
              </select>
              <select
                aria-label="Giai đoạn sản phẩm"
                className="workspace-input w-full"
                value={review.stage}
                onChange={(e) => {
                  const stage = Number(e.target.value);
                  if (stage >= 3 && !selected.analysis.eligible) {
                    setMessage(
                      'Chưa đủ điều kiện: cần dữ liệu tin cậy ≥60%, biên dương và hoàn tất rà soát rủi ro.'
                    );
                    return;
                  }
                  updateReview({ stage });
                  setMessage('');
                }}
              >
                {STAGES.map((stage, i) => (
                  <option value={i} key={stage}>
                    {i + 1}. {stage}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500">
                Rà soát thủ công không tự nâng trạng thái thành dữ liệu đã đối
                chiếu. Đây là kế hoạch nội bộ, không tự đăng bán hoặc chi tiền.
              </p>
              {message && (
                <p role="status" className="text-xs text-amber-700">
                  {message}
                </p>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
