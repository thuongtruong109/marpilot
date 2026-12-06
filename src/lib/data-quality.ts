import type { DataProvenance, SkuItem } from '@/types/mmo';
import {
  boundedText,
  isFiniteRange,
  isRecord,
  isTimestamp,
} from './validation';

export const DATA_STATUSES = [
  'verified',
  'observed',
  'estimated',
  'forecast',
  'manual',
  'simulated',
  'stale',
  'unavailable',
] as const;
export const COST_FIELDS: Record<string, string[]> = {
  cogs: ['cogs', 'cogs_usd', 'cost'],
  fulfill: ['fulfill', 'shipping'],
  adsPct: ['adspct'],
  returnEst: ['returnest'],
  refPct: ['refpct'],
};
export function isProvenance(value: unknown): value is DataProvenance {
  if (!isRecord(value)) return false;
  return (
    DATA_STATUSES.includes(value.status as DataProvenance['status']) &&
    boundedText(value.source, 1000) &&
    boundedText(value.method, 5000) &&
    value.currency === 'USD' &&
    isFiniteRange(value.confidence, 0, 100) &&
    Array.isArray(value.suppliedFields) &&
    value.suppliedFields.length <= 100 &&
    value.suppliedFields.every((f) => boundedText(f, 100)) &&
    [
      'collectedAt',
      'importedAt',
      'observedAt',
      'verifiedAt',
      'effectiveAt',
    ].every(
      (field) => value[field] === undefined || isTimestamp(value[field])
    ) &&
    (value.completeness === undefined ||
      isFiniteRange(value.completeness, 0, 100)) &&
    (value.fieldOrigins === undefined ||
      (isRecord(value.fieldOrigins) &&
        Object.values(value.fieldOrigins).every((origin) =>
          ['manual', 'assumed', 'estimated', 'simulated'].includes(
            String(origin)
          )
        ))) &&
    (value.sourceUrl === undefined ||
      (typeof value.sourceUrl === 'string' &&
        /^https?:\/\//.test(value.sourceUrl) &&
        value.sourceUrl.length <= 2000))
  );
}
export function inputCompleteness(p: DataProvenance) {
  if (p.fieldOrigins)
    return Math.min(
      60,
      20 +
        Object.keys(COST_FIELDS).filter(
          (field) => p.fieldOrigins![field] === 'manual'
        ).length *
          8
    );
  return Math.min(
    60,
    20 +
      Object.values(COST_FIELDS).filter((aliases) =>
        aliases.some((alias) =>
          p.suppliedFields.map((s) => s.toLowerCase()).includes(alias)
        )
      ).length *
        8
  );
}
export function csvProvenance(sku: SkuItem, scenario = false): DataProvenance {
  const p: DataProvenance = sku.provenance ?? {
    status: sku.isCustom ? 'estimated' : 'simulated',
    source: sku.source,
    method: 'Danh mục mô phỏng; chưa có bằng chứng độc lập.',
    currency: 'USD',
    confidence: 15,
    suppliedFields: [],
  };
  const origins =
    p.fieldOrigins ??
    (Object.fromEntries(
      Object.entries(COST_FIELDS).map(([field, aliases]) => [
        field,
        p.status === 'manual' &&
        aliases.some((alias) =>
          p.suppliedFields.map((s) => s.toLowerCase()).includes(alias)
        )
          ? 'manual'
          : 'assumed',
      ])
    ) as DataProvenance['fieldOrigins']);
  return scenario
    ? {
        ...p,
        status: 'simulated',
        confidence: Math.min(25, p.confidence),
        fieldOrigins: Object.fromEntries(
          Object.keys(COST_FIELDS).map((field) => [field, 'assumed'])
        ) as DataProvenance['fieldOrigins'],
        method: 'Xuất kịch bản phân khúc giá; chi phí là giả định.',
      }
    : { ...p, fieldOrigins: origins };
}
