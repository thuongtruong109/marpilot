export interface ResearchRecord {
  id: string;
  skuId: string;
  region: string;
  kind: 'supplier' | 'competitor';
  name: string;
  url: string;
  price: number;
  shipping: number;
  note: string;
  collectedAt: string;
}
export function publicSourceUrl(value: string) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function isResearch(value: unknown): value is ResearchRecord[] {
  return (
    Array.isArray(value) &&
    value.length <= 10000 &&
    value.every(
      (r) =>
        r &&
        ['id', 'skuId', 'region', 'name', 'url', 'note', 'collectedAt'].every(
          (k) => typeof r[k] === 'string'
        ) &&
        ['supplier', 'competitor'].includes(r.kind) &&
        ['US', 'EU', 'UK', 'CA', 'AU'].includes(r.region) &&
        Number.isFinite(r.price) &&
        r.price >= 0 &&
        Number.isFinite(r.shipping) &&
        r.shipping >= 0 &&
        publicSourceUrl(r.url) !== null
    )
  );
}
