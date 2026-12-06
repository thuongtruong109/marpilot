import { STATUS_LABELS, provenanceFor } from '@/lib/intelligence';
import type { SkuItem } from '@/types/mmo';

export function DataBadge({ sku }: { sku: SkuItem }) {
  const data = provenanceFor(sku);
  return (
    <span
      title={data.method}
      className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800"
    >
      {STATUS_LABELS[data.status]} · Đầy đủ{' '}
      {data.completeness ?? data.confidence}%
    </span>
  );
}
