import type {
  AnalysisHistoryItem,
  ImportedAdsSummary,
  PriceTier,
} from '@/types/mmo';
import {
  boundedText,
  isFiniteRange,
  isRecord,
  isTimestamp,
  MAX_RECORDS,
} from './validation';

const ADS_METRICS = [
  'spend',
  'purchases',
  'clicks',
  'impressions',
  'revenue',
  'addToCart',
  'checkouts',
];

export function isPriceTiers(value: unknown): value is PriceTier[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 100 &&
    new Set(value.map((t) => (isRecord(t) ? t.id : undefined))).size ===
      value.length &&
    value.every(
      (t) =>
        isRecord(t) &&
        boundedText(t.id, 100) &&
        !!t.id &&
        boundedText(t.label, 200) &&
        ['price', 'cogsPct', 'fulfill', 'adsPct'].every((k) =>
          isFiniteRange(t[k], 0, 1e9)
        ) &&
        Number(t.cogsPct) <= 100 &&
        Number(t.adsPct) <= 100
    )
  );
}
export function isAdsSummary(value: unknown): value is ImportedAdsSummary {
  if (!isRecord(value)) return false;
  const v = value;
  return (
    boundedText(v.source, 1000) &&
    ['spend', 'purchases', 'cpa', 'roas', 'cpc', 'rows'].every((k) =>
      isFiniteRange(v[k], 0, 1e15)
    ) &&
    ['clicks', 'impressions', 'revenue', 'addToCart', 'checkouts'].every(
      (k) =>
        v[k] === undefined ||
        (typeof v[k] === 'number' && Number.isFinite(v[k]) && v[k] >= 0)
    ) &&
    Number.isInteger(v.rows) &&
    Number(v.rows) <= MAX_RECORDS &&
    (v.importedAt === undefined || isTimestamp(v.importedAt)) &&
    (v.funnelMode === undefined ||
      ['aggregate', 'cohort'].includes(String(v.funnelMode))) &&
    (v.metricCoverage === undefined ||
      (isRecord(v.metricCoverage) &&
        Object.entries(v.metricCoverage).every(
          ([key, coverage]) =>
            ADS_METRICS.includes(key) &&
            isRecord(coverage) &&
            Number.isInteger(coverage.available) &&
            Number.isInteger(coverage.total) &&
            coverage.total === v.rows &&
            Number(coverage.available) >= 0 &&
            Number(coverage.available) <= Number(coverage.total)
        ))) &&
    (v.availableMetrics === undefined ||
      (Array.isArray(v.availableMetrics) &&
        v.availableMetrics.every((m) => ADS_METRICS.includes(String(m)))))
  );
}
export function isHistory(value: unknown): value is AnalysisHistoryItem[] {
  return (
    Array.isArray(value) &&
    value.length <= 100 &&
    value.every(
      (h) =>
        isRecord(h) &&
        ['title', 'summary', 'time'].every((k) => boundedText(h[k], 10000))
    )
  );
}
export function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= 10000 &&
    new Set(value).size === value.length &&
    value.every((x) => boundedText(x, 300))
  );
}
export function isChecks(value: unknown): value is Record<string, boolean> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length <= MAX_RECORDS &&
    Object.entries(value).every(
      ([k, v]) => k.length <= 300 && typeof v === 'boolean'
    )
  );
}
