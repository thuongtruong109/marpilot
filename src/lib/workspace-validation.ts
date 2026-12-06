import type {
  AnalysisHistoryItem,
  ImportedAdsSummary,
  PriceTier,
} from '@/types/mmo';

export function isPriceTiers(value: unknown): value is PriceTier[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 100 &&
    new Set(value.map((t) => t?.id)).size === value.length &&
    value.every(
      (t) =>
        t &&
        typeof t.id === 'string' &&
        typeof t.label === 'string' &&
        ['price', 'cogsPct', 'fulfill', 'adsPct'].every(
          (k) => Number.isFinite(t[k]) && t[k] >= 0
        )
    )
  );
}
export function isAdsSummary(value: unknown): value is ImportedAdsSummary {
  const v = value as ImportedAdsSummary;
  return (
    !!v &&
    typeof v.source === 'string' &&
    ['spend', 'purchases', 'cpa', 'roas', 'cpc', 'rows'].every(
      (k) => Number.isFinite(v[k]) && v[k] >= 0
    ) &&
    ['clicks', 'impressions', 'revenue', 'addToCart', 'checkouts'].every(
      (k) => v[k] === undefined || (Number.isFinite(v[k]) && v[k] >= 0)
    ) &&
    (v.importedAt === undefined || typeof v.importedAt === 'string') &&
    (v.availableMetrics === undefined ||
      (Array.isArray(v.availableMetrics) &&
        v.availableMetrics.every((m) => typeof m === 'string')))
  );
}
export function isHistory(value: unknown): value is AnalysisHistoryItem[] {
  return (
    Array.isArray(value) &&
    value.length <= 100 &&
    value.every(
      (h) =>
        h && ['title', 'summary', 'time'].every((k) => typeof h[k] === 'string')
    )
  );
}
export function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= 10000 &&
    value.every((x) => typeof x === 'string')
  );
}
export function isChecks(value: unknown): value is Record<string, boolean> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every((v) => typeof v === 'boolean')
  );
}
