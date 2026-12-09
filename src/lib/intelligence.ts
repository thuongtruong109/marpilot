import { inputCompleteness, isProvenance } from './data-quality';
import { boundedText, isRecord, isTimestamp, uniqueIds } from './validation';
import { getEffectiveSkuMetrics, getSkuScore } from '@/lib/calculations';
import {
  buildFieldProvenance,
  evaluateProductDimensions,
  LIFECYCLE_STATUS_LABELS,
  type LifecycleStatus,
} from '@/domain/products/scoring';
import type {
  DataProvenance,
  DataStatus,
  PriceTier,
  QuarterCode,
  RegionCode,
  SkuItem,
  TimeMode,
} from '@/types/mmo';

export { LIFECYCLE_STATUS_LABELS, type LifecycleStatus };

export const STATUS_LABELS: Record<DataStatus, string> = {
  verified: 'Đã đối chiếu',
  observed: 'Thu thập trực tiếp',
  estimated: 'Ước tính',
  forecast: 'Dự báo',
  manual: 'Người dùng nhập',
  simulated: 'Mô phỏng',
  stale: 'Đã cũ',
  unavailable: 'Thiếu dữ liệu',
};

export const STAGES = [
  'Khám phá',
  'Kiểm chứng',
  'Nguồn hàng',
  'Thử nghiệm',
  'Triển khai',
  'Tối ưu',
  'Mở rộng',
] as const;

export interface ProductReview {
  stage: number;
  safety: 'pending' | 'clear' | 'blocked';
  note: string;
  updatedAt: string;
  market?: RegionCode;
  expiresAt?: string;
  productFingerprint?: string;
  lifecycleStatus?: LifecycleStatus;
  statusReason?: string;
}

export type Reviews = Record<string, ProductReview>;

export function isReviews(value: unknown): value is Reviews {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (r) =>
        isRecord(r) &&
        Number.isInteger(r.stage) &&
        Number(r.stage) >= 0 &&
        Number(r.stage) < STAGES.length &&
        ['pending', 'clear', 'blocked'].includes(String(r.safety)) &&
        typeof r.note === 'string' &&
        r.note.length <= 5000 &&
        typeof r.updatedAt === 'string' &&
        (r.market === undefined ||
          ['US', 'EU', 'UK', 'CA', 'AU'].includes(String(r.market))) &&
        (r.expiresAt === undefined || isTimestamp(r.expiresAt)) &&
        (r.productFingerprint === undefined ||
          (typeof r.productFingerprint === 'string' &&
            r.productFingerprint.length <= 30000)) &&
        (r.lifecycleStatus === undefined ||
          [
            'active',
            'rejected',
            'paused',
            'out_of_stock',
            'discontinued',
          ].includes(String(r.lifecycleStatus))) &&
        (r.statusReason === undefined || boundedText(r.statusReason, 500))
    )
  );
}

export function provenanceFor(sku: SkuItem, now = Date.now()): DataProvenance {
  const fallback: DataProvenance = {
    status: sku.isCustom ? 'estimated' : 'simulated',
    source: sku.source,
    currency: 'USD',
    confidence: 15,
    suppliedFields: [],
    method:
      'Danh mục tham khảo; các chỉ số nhu cầu và chi phí là giả định chưa đối chiếu.',
  };
  const p = sku.provenance;
  if (!isProvenance(p)) return fallback;
  const asOf = p.observedAt ?? p.effectiveAt ?? p.collectedAt;
  const time = asOf ? Date.parse(asOf) : NaN;
  const stale = Number.isFinite(time) && now - time > 30 * 86400000;
  const completeness = inputCompleteness(p);
  const claimedVerification = ['verified', 'observed'].includes(p.status);
  const status = stale ? 'stale' : claimedVerification ? 'manual' : p.status;
  return {
    ...p,
    status,
    completeness,
    confidence: stale
      ? Math.min(30, p.confidence)
      : ['manual', 'verified', 'observed'].includes(p.status)
        ? completeness
        : Math.min(25, p.confidence),
    method: claimedVerification
      ? `${p.method} · Trạng thái từ tệp nhập; chưa xác minh độc lập.`
      : p.method,
  };
}

export const reviewKey = (skuId: string | number, region: RegionCode) =>
  `${region}:${skuId}`;

export function productFingerprint(sku: SkuItem) {
  return JSON.stringify([
    sku.name,
    sku.category,
    sku.price,
    sku.cogs,
    sku.fulfill,
    sku.adsPct,
    sku.refPct,
    sku.returnEst,
    sku.dutyPct ?? 12,
    sku.customsValue ?? sku.cogs,
    sku.source,
    sku.weightKg,
    sku.barrier,
    sku.evidence,
    sku.market,
    [...sku.platforms].sort(),
    sku.provenance?.status,
    sku.provenance?.source,
    sku.provenance ? inputCompleteness(sku.provenance) : null,
    sku.provenance?.observedAt ?? sku.provenance?.collectedAt ?? null,
  ]);
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

export function analyzeProduct(
  sku: SkuItem,
  context: {
    region: RegionCode;
    tier: PriceTier | null;
    timeMode: TimeMode;
    quarter: QuarterCode;
    month: number;
  },
  review?: ProductReview,
  researchRecordsCount = 0
) {
  const metrics = getEffectiveSkuMetrics(sku, context.region, context.tier);
  const provenance = provenanceFor(sku);
  const factors = [
    {
      label: 'Nhu cầu mùa vụ',
      weight: 20,
      value: getSkuScore(
        sku,
        context.region,
        context.timeMode,
        context.quarter,
        context.month
      ),
    },
    { label: 'Biên đóng góp', weight: 20, value: clamp(metrics.marginPct * 2) },
    {
      label: 'Cạnh tranh (giả định)',
      weight: 15,
      value:
        sku.competition === 'Thấp' ? 80 : sku.competition === 'Cao' ? 20 : 50,
    },
    {
      label: 'Tăng trưởng (ước tính)',
      weight: 15,
      value: clamp(50 + sku.trendYoY),
    },
    { label: 'Marketing', weight: 10, value: null as number | null },
    {
      label: 'Chất lượng nguồn hàng',
      weight: 10,
      value:
        researchRecordsCount > 0
          ? Math.min(90, 55 + researchRecordsCount * 15)
          : (null as number | null),
    },
    {
      label: 'Logistics',
      weight: 5,
      value:
        sku.weightKg > 0
          ? sku.weightKg <= 0.5
            ? 90
            : sku.weightKg <= 1.2
              ? 70
              : 40
          : (null as number | null),
    },
    {
      label: 'An toàn & IP',
      weight: 5,
      value:
        review?.safety === 'clear'
          ? 100
          : review?.safety === 'blocked'
            ? 0
            : null,
    },
  ];
  const coverage = factors.reduce(
    (sum, f) => sum + (f.value === null ? 0 : f.weight),
    0
  );
  const score = coverage
    ? factors.reduce((sum, f) => sum + (f.value ?? 0) * f.weight, 0) / coverage
    : 0;
  const lifecycleStatus: LifecycleStatus = review?.lifecycleStatus ?? 'active';
  const inactiveLifecycle = ['rejected', 'discontinued'].includes(
    lifecycleStatus
  );
  const blocked =
    review?.safety === 'blocked' || metrics.profit <= 0 || inactiveLifecycle;
  const asOf =
    provenance.observedAt ?? provenance.effectiveAt ?? provenance.collectedAt;
  const observed = asOf ? Date.parse(asOf) : NaN;
  const recent =
    Number.isFinite(observed) &&
    observed <= Date.now() + 60000 &&
    Date.now() - observed <= 30 * 86400000;
  const currentReview =
    review?.market === context.region &&
    review.productFingerprint === productFingerprint(sku) &&
    !!review.expiresAt &&
    Date.parse(review.expiresAt) > Date.now();
  const eligible =
    !blocked &&
    lifecycleStatus === 'active' &&
    currentReview &&
    review?.safety === 'clear' &&
    !!review.note.trim() &&
    (provenance.completeness ?? provenance.confidence) >= 60 &&
    recent &&
    provenance.status === 'manual';

  const dimensions = evaluateProductDimensions({
    sku,
    rawScore: score,
    coverageWeight: coverage,
    marginPct: metrics.marginPct,
    profitUsd: metrics.profit,
    researchRecordsCount,
    reviewSafety: review?.safety,
    reviewNote: review?.note,
  });

  const decision =
    lifecycleStatus === 'rejected'
      ? 'Đã từ chối'
      : lifecycleStatus === 'discontinued'
        ? 'Ngừng kinh doanh'
        : lifecycleStatus === 'paused'
          ? 'Tạm dừng'
          : lifecycleStatus === 'out_of_stock'
            ? 'Tạm hết hàng'
            : blocked
              ? 'Tạm chặn'
              : eligible
                ? 'Có thể lên kế hoạch test'
                : 'Cần kiểm chứng';

  return {
    metrics,
    provenance,
    fieldProvenance: buildFieldProvenance(sku),
    dimensions,
    factors,
    coverage,
    score,
    confidenceAdjustedScore: dimensions.confidenceAdjustedScore,
    lifecycleStatus,
    blocked,
    eligible,
    decision,
  };
}

export type AlertMetric =
  | 'margin'
  | 'confidence'
  | 'score'
  | 'confidenceAdjustedScore'
  | 'freshnessScore'
  | 'commercialRisk';

export interface AlertRule {
  id: string;
  name: string;
  metric: AlertMetric;
  operator: 'below' | 'above';
  threshold: number;
  enabled: boolean;
  severity?: 'info' | 'warning' | 'critical';
  onlyActualData?: boolean;
  actionType?: 'create_alert' | 'create_review_task' | 'flag_approval';
}

export const DEFAULT_RULES: AlertRule[] = [
  {
    id: 'margin',
    name: 'Biên đóng góp thấp',
    metric: 'margin',
    operator: 'below',
    threshold: 15,
    enabled: true,
    severity: 'warning',
    actionType: 'create_alert',
  },
  {
    id: 'confidence',
    name: 'Cần bổ sung bằng chứng',
    metric: 'confidence',
    operator: 'below',
    threshold: 60,
    enabled: true,
    severity: 'info',
    actionType: 'create_review_task',
  },
  {
    id: 'score',
    name: 'Ứng viên nghiên cứu',
    metric: 'score',
    operator: 'above',
    threshold: 80,
    enabled: true,
    severity: 'info',
    actionType: 'flag_approval',
  },
];

const VALID_RULE_METRICS: AlertMetric[] = [
  'margin',
  'confidence',
  'score',
  'confidenceAdjustedScore',
  'freshnessScore',
  'commercialRisk',
];

export function isRules(value: unknown): value is AlertRule[] {
  return (
    Array.isArray(value) &&
    value.length <= 50 &&
    uniqueIds(value) &&
    value.every(
      (r) =>
        isRecord(r) &&
        typeof r.id === 'string' &&
        typeof r.name === 'string' &&
        r.name.length <= 150 &&
        VALID_RULE_METRICS.includes(r.metric as AlertMetric) &&
        ['below', 'above'].includes(String(r.operator)) &&
        typeof r.threshold === 'number' &&
        Number.isFinite(r.threshold) &&
        typeof r.enabled === 'boolean' &&
        (r.severity === undefined ||
          ['info', 'warning', 'critical'].includes(String(r.severity))) &&
        (r.onlyActualData === undefined ||
          typeof r.onlyActualData === 'boolean') &&
        (r.actionType === undefined ||
          ['create_alert', 'create_review_task', 'flag_approval'].includes(
            String(r.actionType)
          ))
    )
  );
}

export function evaluateRules(
  rules: AlertRule[],
  products: { sku: SkuItem; analysis: ReturnType<typeof analyzeProduct> }[]
) {
  return rules
    .filter((r) => r.enabled)
    .flatMap((rule) =>
      products
        .filter(({ analysis }) => {
          if (
            rule.onlyActualData &&
            !['manual', 'verified', 'observed'].includes(
              analysis.provenance.status
            )
          ) {
            return false;
          }
          const value =
            rule.metric === 'margin'
              ? analysis.metrics.marginPct
              : rule.metric === 'confidence'
                ? analysis.provenance.confidence
                : rule.metric === 'confidenceAdjustedScore'
                  ? analysis.dimensions.confidenceAdjustedScore
                  : rule.metric === 'freshnessScore'
                    ? analysis.dimensions.freshnessScore
                    : rule.metric === 'commercialRisk'
                      ? analysis.dimensions.commercialRisk.score
                      : analysis.score;
          return rule.operator === 'below'
            ? value < rule.threshold
            : value >= rule.threshold;
        })
        .map(({ sku, analysis }) => ({
          id: `${rule.id}:${sku.id}`,
          rule: rule.name,
          severity: rule.severity ?? 'info',
          actionType: rule.actionType ?? 'create_alert',
          requiresApproval: rule.actionType === 'flag_approval',
          skuId: String(sku.id),
          sku: sku.name,
          decision: analysis.decision,
          metricValue: Number(
            (rule.metric === 'margin'
              ? analysis.metrics.marginPct
              : rule.metric === 'confidence'
                ? analysis.provenance.confidence
                : rule.metric === 'confidenceAdjustedScore'
                  ? analysis.dimensions.confidenceAdjustedScore
                  : rule.metric === 'freshnessScore'
                    ? analysis.dimensions.freshnessScore
                    : rule.metric === 'commercialRisk'
                      ? analysis.dimensions.commercialRisk.score
                      : analysis.score
            ).toFixed(1)
          ),
        }))
    );
}
