'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useEffect, useState } from 'react';
import { CustomCheckbox, CustomSelect } from '@/components/ui/CustomControls';
import { Pagination, usePagedItems } from '@/components/ui/Pagination';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import {
  analyzeProduct,
  DEFAULT_RULES,
  evaluateRules,
  isReviews,
  reviewKey,
  isRules,
  type AlertRule,
  type Reviews,
} from '@/lib/intelligence';
import { downloadFile } from '@/lib/workspace-storage';
import type {
  PriceTier,
  QuarterCode,
  RegionCode,
  SkuItem,
  TimeMode,
} from '@/types/mmo';

export function AutomationWorkspace({
  skus,
  region,
  activeTier,
  timeMode,
  quarter,
  month,
}: {
  skus: SkuItem[];
  region: RegionCode;
  activeTier: PriceTier | null;
  timeMode: TimeMode;
  quarter: QuarterCode;
  month: number;
}) {
  const [rules, setRules, error] = useLocalWorkspace<AlertRule[]>(
    'marpilot_rules_v1',
    DEFAULT_RULES,
    isRules
  );
  const [reviews] = useLocalWorkspace<Reviews>(
    'marpilot_reviews_v1',
    {},
    isReviews
  );
  const [run, setRun] = useState<{
    time: string;
    scope: string;
    results: ReturnType<typeof evaluateRules>;
  } | null>(null);
  useEffect(
    () => setRun(null),
    [skus, region, activeTier, timeMode, quarter, month, reviews]
  );
  const paging = usePagedItems(run?.results ?? [], run?.time ?? '');
  function updateRule(id: string, patch: Partial<AlertRule>) {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setRun(null);
  }
  return (
    <div className="space-y-5">
      <div>
        <SectionTitle as="h2" icon="bot" className="font-bold text-xl">
          Automation & Action Center
        </SectionTitle>
        <p className="text-sm text-slate-600 mt-1">
          Quy tắc kiểm tra nội bộ, chạy thủ công trên danh mục đang lọc. Chưa có
          scheduler hoặc gửi thông báo bên ngoài.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        {[
          'Dữ liệu đã nạp',
          'Chuẩn hóa',
          'Chấm điểm & rủi ro',
          'Kiểm tra điều kiện',
          'Danh sách hành động',
        ].map((name, i) => (
          <div key={name} className="enterprise-card p-3 rounded-xl text-xs">
            <span className="text-teal-600 font-bold mono">0{i + 1}</span>
            <p className="mt-1 font-semibold">{name}</p>
          </div>
        ))}
      </div>
      <section className="enterprise-card rounded-2xl p-5 space-y-4">
        <div className="flex gap-3 justify-between items-center">
          <SectionTitle as="h3" icon="bot" className="text-sm font-bold">
            Điều kiện cảnh báo
          </SectionTitle>
          <button
            className="workspace-button"
            disabled={rules.length >= 50}
            onClick={() => {
              const id = crypto.randomUUID();
              setRules((prev) => [
                ...prev,
                {
                  id,
                  name: 'Quy tắc mới',
                  metric: 'margin',
                  operator: 'below',
                  threshold: 10,
                  enabled: true,
                },
              ]);
              setRun(null);
            }}
          >
            Thêm quy tắc
          </button>
        </div>
        {rules.map((rule) => (
          <div
            key={rule.id}
            className="flex flex-wrap gap-2 items-center border-t border-slate-100 pt-3"
          >
            <CustomCheckbox
              ariaLabel={`Bật ${rule.name}`}
              checked={rule.enabled}
              onChange={(checked) => updateRule(rule.id, { enabled: checked })}
            />
            <input
              className="workspace-input flex-1 min-w-36"
              aria-label="Tên quy tắc"
              value={rule.name}
              maxLength={100}
              onChange={(e) => updateRule(rule.id, { name: e.target.value })}
            />
            <CustomSelect
              variant="subtle"
              size="sm"
              ariaLabel={`Chỉ số ${rule.name}`}
              value={rule.metric}
              onChange={(val) =>
                updateRule(rule.id, {
                  metric: val as AlertRule['metric'],
                })
              }
              options={[
                { value: 'margin', label: 'Biên đóng góp %' },
                { value: 'confidence', label: 'Mức đầy đủ đầu vào %' },
                { value: 'score', label: 'Điểm cơ hội' },
                {
                  value: 'confidenceAdjustedScore',
                  label: 'Điểm hiệu chỉnh độ phủ',
                },
                { value: 'freshnessScore', label: 'Độ tươi dữ liệu' },
                { value: 'commercialRisk', label: 'Rủi ro thương mại' },
              ]}
            />
            <CustomSelect
              variant="subtle"
              size="sm"
              ariaLabel={`Mức độ ${rule.name}`}
              value={rule.severity ?? 'info'}
              onChange={(val) =>
                updateRule(rule.id, {
                  severity: val as NonNullable<AlertRule['severity']>,
                })
              }
              options={[
                { value: 'info', label: 'Info' },
                { value: 'warning', label: 'Warning' },
                { value: 'critical', label: 'Critical' },
              ]}
            />
            <CustomSelect
              variant="subtle"
              size="sm"
              ariaLabel={`Hành động ${rule.name}`}
              value={rule.actionType ?? 'create_alert'}
              onChange={(val) =>
                updateRule(rule.id, {
                  actionType: val as NonNullable<AlertRule['actionType']>,
                })
              }
              options={[
                { value: 'create_alert', label: 'Tạo cảnh báo' },
                { value: 'create_review_task', label: 'Tạo việc rà soát' },
                { value: 'flag_approval', label: 'Gắn cờ cần duyệt' },
              ]}
            />
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
              <CustomCheckbox
                ariaLabel={`Chỉ dữ liệu thực ${rule.name}`}
                checked={rule.onlyActualData ?? false}
                onChange={(checked) =>
                  updateRule(rule.id, { onlyActualData: checked })
                }
              />
              Chỉ dữ liệu thực
            </label>
            <CustomSelect
              variant="subtle"
              size="sm"
              ariaLabel={`So sánh ${rule.name}`}
              value={rule.operator}
              onChange={(val) =>
                updateRule(rule.id, {
                  operator: val as AlertRule['operator'],
                })
              }
              options={[
                { value: 'below', label: 'Nhỏ hơn' },
                { value: 'above', label: 'Lớn hơn hoặc bằng' },
              ]}
            />
            <input
              className="workspace-input w-24"
              aria-label={`Ngưỡng ${rule.name}`}
              type="number"
              min={-1000}
              max={100}
              value={rule.threshold}
              onChange={(e) =>
                updateRule(rule.id, {
                  threshold: Math.min(
                    100,
                    Math.max(-1000, Number(e.target.value) || 0)
                  ),
                })
              }
            />
            <button
              className="text-xs text-rose-700 px-2"
              onClick={() => {
                setRules((prev) => prev.filter((r) => r.id !== rule.id));
                setRun(null);
              }}
            >
              Xóa
            </button>
          </div>
        ))}
        <button
          className="workspace-button"
          onClick={() =>
            setRun({
              time: new Date().toISOString(),
              scope: `${region} · ${skus.length} SKU · ${timeMode === 'all' ? 'Cả năm' : timeMode === 'quarter' ? quarter : `T${month}`}`,
              results: evaluateRules(
                rules,
                skus.map((sku) => ({
                  sku,
                  analysis: analyzeProduct(
                    sku,
                    { region, tier: activeTier, timeMode, quarter, month },
                    reviews[reviewKey(sku.id, region)]
                  ),
                }))
              ),
            })
          }
        >
          Chạy kiểm tra {skus.length} sản phẩm
        </button>
      </section>
      <section className="enterprise-card rounded-2xl p-5">
        <div className="flex justify-between gap-3 items-start">
          <div>
            <SectionTitle as="h3" icon="bot" className="text-sm font-bold">
              Kết quả kiểm tra
            </SectionTitle>
            <p className="text-xs text-slate-500 mt-1">
              {run
                ? `Ảnh chụp tại ${run.time} · ${run.scope} · ${run.results.length} điều kiện khớp`
                : 'Chưa chạy kiểm tra. Kết quả chỉ xuất hiện sau khi thực thi.'}
            </p>
          </div>
          {run && (
            <button
              className="workspace-button"
              onClick={() =>
                downloadFile(
                  'marpilot-actions.json',
                  JSON.stringify(run, null, 2)
                )
              }
            >
              Xuất kết quả
            </button>
          )}
        </div>
        {run && <Pagination {...paging} />}
        <div className="mt-4 space-y-2 max-h-96 overflow-auto">
          {paging.items.map((result) => (
            <div
              key={result.id}
              className="rounded-lg border border-slate-200 p-3 text-xs"
            >
              <strong>{result.rule}</strong>{' '}
              <span className="mono text-[10px] uppercase text-slate-500">
                {result.severity} · {result.actionType}
                {result.requiresApproval ? ' · cần duyệt' : ''}
              </span>
              <p className="mt-1 text-slate-600">
                {result.sku} · {result.decision} · giá trị {result.metricValue}
              </p>
            </div>
          ))}
          {run && !run.results.length && (
            <p className="text-sm text-slate-500">
              Không có điều kiện nào khớp trong lần chạy này.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
