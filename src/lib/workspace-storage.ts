import { isResearch } from './research';
import { isCashLedger } from './finance';
import { isReviews, isRules } from './intelligence';

export function downloadFile(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([name.endsWith('.csv') ? '\uFEFF' + text : text], {
      type: name.endsWith('.csv')
        ? 'text/csv;charset=utf-8'
        : 'application/json',
    })
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function workspaceBackup() {
  const read = (key: string) => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  };
  return {
    ledger: read('marpilot_ledger_v1'),
    reviews: read('marpilot_reviews_v1'),
    rules: read('marpilot_rules_v1'),
    views: read('marpilot_views_v1'),
    research: read('marpilot_research_v1'),
  };
}
export function restoreWorkspace(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Workspace sao lưu không hợp lệ.');
  const v = value as Record<string, unknown>;
  if (v.ledger != null && !isCashLedger(v.ledger))
    throw new Error('Sổ thu chi sao lưu không hợp lệ.');
  if (v.reviews != null && !isReviews(v.reviews))
    throw new Error('Đánh giá sản phẩm sao lưu không hợp lệ.');
  if (v.rules != null && !isRules(v.rules))
    throw new Error('Quy tắc sao lưu không hợp lệ.');
  if (
    v.views != null &&
    (!Array.isArray(v.views) ||
      v.views.length > 20 ||
      !v.views.every(
        (x) =>
          x &&
          typeof x.name === 'string' &&
          typeof x.query === 'string' &&
          ['all', 'watch', 'blocked', 'review'].includes(x.mode)
      ))
  )
    throw new Error('Góc nhìn sao lưu không hợp lệ.');
  if (v.research != null && !isResearch(v.research))
    throw new Error('Nhật ký nguồn hàng / đối thủ không hợp lệ.');
  // Validate the entire payload before touching storage.
  for (const [field, key] of Object.entries({
    ledger: 'marpilot_ledger_v1',
    reviews: 'marpilot_reviews_v1',
    rules: 'marpilot_rules_v1',
    views: 'marpilot_views_v1',
    research: 'marpilot_research_v1',
  })) {
    if (v[field] != null) localStorage.setItem(key, JSON.stringify(v[field]));
  }
}
