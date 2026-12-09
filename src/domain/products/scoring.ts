import type { SkuItem } from '@/types/mmo';
import { CANONICAL_METHODOLOGY_VERSION } from '@/domain/economics/canonical-metrics';
import { inputCompleteness } from '@/lib/data-quality';

export type DatasetMode = 'all' | 'actual' | 'estimated_ai' | 'demo';

export type FieldSourceType =
  | 'api'
  | 'manual'
  | 'import'
  | 'estimate'
  | 'ai'
  | 'demo';

export interface FieldProvenanceRecord {
  field: string;
  value: number | string;
  unit: 'USD' | '%' | 'kg' | 'multiplier' | 'score';
  currency?: 'USD';
  sourceType: FieldSourceType;
  sourceId: string;
  observedAt?: string;
  ingestedAt?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  expiresAt?: string;
  methodologyVersion: string;
}

export type LifecycleStatus =
  | 'active'
  | 'rejected'
  | 'paused'
  | 'out_of_stock'
  | 'discontinued';

export const LIFECYCLE_STATUS_LABELS: Record<LifecycleStatus, string> = {
  active: 'Đang theo dõi / nghiên cứu',
  rejected: 'Đã từ chối (Rejected)',
  paused: 'Tạm dừng (Paused)',
  out_of_stock: 'Hết hàng (Out of stock)',
  discontinued: 'Ngừng kinh doanh (Discontinued)',
};

export function classifySkuDataset(
  sku: SkuItem
): Exclude<DatasetMode, 'all'> {
  if (!sku.isCustom) return 'demo';
  const status = sku.provenance?.status;
  if (
    status === 'verified' ||
    status === 'observed' ||
    status === 'manual'
  ) {
    return 'actual';
  }
  if (sku.tag === 'MÔ PHỎNG / AI' && status === 'simulated') {
    return 'demo';
  }
  return 'estimated_ai';
}

export function filterSkusByDatasetMode(
  skus: SkuItem[],
  mode: DatasetMode
): SkuItem[] {
  if (mode === 'all') return skus;
  return skus.filter((sku) => classifySkuDataset(sku) === mode);
}

export function buildFieldProvenance(
  sku: SkuItem
): Record<string, FieldProvenanceRecord> {
  const dataset = classifySkuDataset(sku);
  const p = sku.provenance;
  const baseSourceId = p?.importedFrom ?? p?.source ?? sku.source;
  const observedAt = p?.observedAt ?? p?.effectiveAt ?? p?.collectedAt;
  const expiresAt = observedAt
    ? new Date(Date.parse(observedAt) + 30 * 86_400_000).toISOString()
    : undefined;

  const originToSourceType = (
    field: string,
    alwaysSupplied = false
  ): FieldSourceType => {
    if (dataset === 'demo') return 'demo';
    if (String(sku.id).startsWith('ai_')) return 'ai';
    if (p?.status === 'verified' || p?.status === 'observed') return 'api';
    const origin = p?.fieldOrigins?.[field];
    if (origin === 'manual') return p?.importedFrom ? 'import' : 'manual';
    if (origin === 'assumed' || origin === 'estimated') return 'estimate';
    if (origin === 'simulated') return 'demo';
    if (alwaysSupplied && dataset === 'actual') {
      return p?.importedFrom ? 'import' : 'manual';
    }
    return dataset === 'actual' ? 'estimate' : 'ai';
  };

  const entries: [
    string,
    number,
    FieldProvenanceRecord['unit'],
    boolean,
  ][] = [
    ['price', sku.price, 'USD', true],
    ['cogs', sku.cogs, 'USD', false],
    ['fulfill', sku.fulfill, 'USD', false],
    ['adsPct', sku.adsPct, '%', false],
    ['refPct', sku.refPct, '%', false],
    ['returnEst', sku.returnEst, '%', false],
    ['dutyPct', sku.dutyPct ?? 12, '%', false],
    ['weightKg', sku.weightKg, 'kg', false],
  ];

  return Object.fromEntries(
    entries.map(([field, value, unit, alwaysSupplied]) => {
      const sourceType = originToSourceType(field, alwaysSupplied);
      return [
        field,
        {
          field,
          value,
          unit,
          currency: unit === 'USD' ? 'USD' : undefined,
          sourceType,
          sourceId: baseSourceId,
          observedAt,
          ingestedAt: p?.importedAt ?? p?.collectedAt,
          verifiedAt: sourceType === 'api' ? p?.verifiedAt : undefined,
          verifiedBy: sourceType === 'api' ? 'connector' : undefined,
          expiresAt,
          methodologyVersion: CANONICAL_METHODOLOGY_VERSION,
        } satisfies FieldProvenanceRecord,
      ];
    })
  );
}

export interface MultiDimensionalAssessment {
  /** Raw weighted heuristic score across available factors (0..100) */
  opportunityScore: number;
  /** Bayesian coverage-shrunk & completeness-adjusted ranking score (0..100) */
  confidenceAdjustedScore: number;
  /** % of cost & pricing inputs supplied from actual user/import data (0..100, NOT probability of success) */
  dataCompleteness: number;
  /** Quality of supporting evidence, supplier/competitor records & review notes (0..100) */
  evidenceQuality: number;
  /** Recency decay score based on observedAt timestamp (0..100) */
  freshnessScore: number;
  commercialRisk: {
    level: 'low' | 'medium' | 'high';
    score: number;
    drivers: string[];
  };
  complianceRisk: {
    level: 'low' | 'medium' | 'high';
    score: number;
    drivers: string[];
  };
}

const REGULATED_CATEGORIES = new Set([
  'Thực phẩm chức năng',
  'Mẹ & Bé',
  'Chăm sóc cá nhân',
  'Thú cưng',
]);

export function evaluateProductDimensions(input: {
  sku: SkuItem;
  rawScore: number;
  coverageWeight: number;
  marginPct: number;
  profitUsd: number;
  researchRecordsCount?: number;
  reviewSafety?: 'pending' | 'clear' | 'blocked';
  reviewNote?: string;
  now?: number;
}): MultiDimensionalAssessment {
  const now = input.now ?? Date.now();
  const { sku } = input;
  const dataset = classifySkuDataset(sku);

  // 1. Data Completeness (0..100% of supplied fields, distinct from verification)
  let dataCompleteness = 0;
  if (dataset === 'demo') {
    dataCompleteness = 0;
  } else if (sku.provenance) {
    // inputCompleteness yields 20..60 (20 for price + 8 * 5 cost fields); scale 20..60 -> 25..100%
    const raw = inputCompleteness(sku.provenance);
    dataCompleteness = Math.round(((raw - 20) / 40) * 75 + 25);
  } else {
    dataCompleteness = 25;
  }

  // 2. Freshness Score (0..100)
  const asOf =
    sku.provenance?.observedAt ??
    sku.provenance?.effectiveAt ??
    sku.provenance?.collectedAt;
  const ts = asOf ? Date.parse(asOf) : NaN;
  let freshnessScore = 15;
  if (Number.isFinite(ts) && ts <= now + 60_000) {
    const ageDays = Math.max(0, (now - ts) / 86_400_000);
    if (ageDays <= 7) freshnessScore = 100;
    else if (ageDays <= 30)
      freshnessScore = Math.round(100 - ((ageDays - 7) / 23) * 60);
    else if (ageDays <= 90)
      freshnessScore = Math.round(
        Math.max(10, 35 - ((ageDays - 30) / 60) * 25)
      );
    else freshnessScore = 10;
  }

  // 3. Evidence Quality (0..100)
  const researchCount = Math.max(0, input.researchRecordsCount ?? 0);
  const noteLength = (input.reviewNote ?? '').trim().length;
  let evidenceQuality = dataset === 'demo' ? 15 : 25;
  evidenceQuality += Math.min(35, researchCount * 15);
  if (noteLength >= 25) evidenceQuality += 20;
  else if (noteLength > 0) evidenceQuality += 10;
  if (input.reviewSafety === 'clear') evidenceQuality += 10;
  if (freshnessScore >= 70 && dataset === 'actual') evidenceQuality += 10;
  evidenceQuality = Math.min(100, evidenceQuality);

  // 4. Bayesian Confidence-Adjusted Score (prevents 95 @ 20% coverage beating 82 @ 90% coverage)
  const prior = 50;
  const priorWeight = 40;
  const shrunk =
    (input.rawScore * input.coverageWeight + prior * priorWeight) /
    (input.coverageWeight + priorWeight);
  const completenessFactor = 0.72 + 0.28 * (dataCompleteness / 100);
  const confidenceAdjustedScore = Math.min(
    100,
    Math.max(0, Number((shrunk * completenessFactor).toFixed(1)))
  );

  // 5. Commercial Risk
  const commercialDrivers: string[] = [];
  let commercialScore = 15;
  if (input.profitUsd <= 0) {
    commercialScore += 55;
    commercialDrivers.push('Biên đóng góp âm hoặc bằng 0');
  } else if (input.marginPct < 15) {
    commercialScore += 30;
    commercialDrivers.push('Biên đóng góp mỏng (<15%)');
  }
  if (sku.competition === 'Cao') {
    commercialScore += 20;
    commercialDrivers.push('Mức độ cạnh tranh cao');
  }
  if (sku.returnEst >= 6) {
    commercialScore += 12;
    commercialDrivers.push('Tỷ lệ hoàn dự kiến cao');
  }
  if (sku.weightKg > 1.0) {
    commercialScore += 10;
    commercialDrivers.push('Trọng lượng >1kg dễ tăng cước 3PL/Air');
  }
  commercialScore = Math.min(100, commercialScore);
  const commercialLevel =
    commercialScore >= 60 ? 'high' : commercialScore >= 35 ? 'medium' : 'low';

  // 6. Compliance Risk
  const complianceDrivers: string[] = [];
  let complianceScore = 15;
  if (input.reviewSafety === 'blocked') {
    complianceScore = 95;
    complianceDrivers.push('Đã đánh dấu chặn rủi ro an toàn / IP');
  } else {
    if (REGULATED_CATEGORIES.has(sku.category)) {
      complianceScore += 35;
      complianceDrivers.push(
        `Ngành hàng có kiểm định (${sku.category}: FDA/cGMP/CPSIA)`
      );
    }
    if (input.reviewSafety !== 'clear') {
      complianceScore += 25;
      complianceDrivers.push('Chưa hoàn tất rà soát IP & an toàn sản phẩm');
    }
    if (dataset !== 'actual') {
      complianceScore += 10;
      complianceDrivers.push('Chưa có chứng từ báo giá / hải quan thực tế');
    }
  }
  complianceScore = Math.min(100, complianceScore);
  const complianceLevel =
    complianceScore >= 60 ? 'high' : complianceScore >= 35 ? 'medium' : 'low';

  return {
    opportunityScore: Number(input.rawScore.toFixed(1)),
    confidenceAdjustedScore,
    dataCompleteness,
    evidenceQuality,
    freshnessScore,
    commercialRisk: {
      level: commercialLevel,
      score: commercialScore,
      drivers: commercialDrivers,
    },
    complianceRisk: {
      level: complianceLevel,
      score: complianceScore,
      drivers: complianceDrivers,
    },
  };
}
