import { isViewFilters, type ViewFilters } from './navigation';
import {
  DEFAULT_FORECAST,
  DEFAULT_MMO,
  isForecastSettings,
  isMmoSettings,
} from './simulation-settings';
import { isCashLedger, type CashLedger } from './finance';
import { isReviews, isRules, DEFAULT_RULES } from './intelligence';
import { isResearch } from './research';
import { inputCompleteness } from './data-quality';
import type { SkuItem } from '@/types/mmo';
import { isSkuArray } from './data-import';
import { DEFAULT_PRICE_TIERS } from './market-data';
import {
  isAdsSummary,
  isChecks,
  isHistory,
  isPriceTiers,
  isStringArray,
} from './workspace-validation';
import type { ImportedAdsSummary } from '@/types/mmo';

export const EMPTY_LEDGER: CashLedger = { openingBalance: 0, entries: [] };
export const isNullableAds = (
  value: unknown
): value is ImportedAdsSummary | null => value === null || isAdsSummary(value);
export interface SavedView {
  name: string;
  query: string;
  mode: string;
  sort?: string;
  filters?: ViewFilters;
}
export const isViews = (value: unknown): value is SavedView[] =>
  Array.isArray(value) &&
  value.length <= 20 &&
  new Set(value.map((v) => v?.name)).size === value.length &&
  value.every(
    (v) =>
      v &&
      typeof v.name === 'string' &&
      v.name.length <= 60 &&
      typeof v.query === 'string' &&
      ['all', 'watch', 'blocked', 'review'].includes(v.mode) &&
      (v.sort === undefined ||
        ['score', 'confidence', 'margin'].includes(v.sort)) &&
      (v.filters === undefined || isViewFilters(v.filters))
  );

export const WORKSPACE_FIELDS = {
  customSkus: {
    key: 'mmo_cmd_custom_skus_2026',
    fallback: [],
    validate: isSkuArray,
  },
  priceTiers: {
    key: 'mmo_cmd_price_tiers_2026',
    fallback: DEFAULT_PRICE_TIERS,
    validate: isPriceTiers,
  },
  savedSkuIds: {
    key: 'mmo_cmd_watchlist_2026',
    fallback: [],
    validate: isStringArray,
  },
  checkedTasks: {
    key: 'mmo_cmd_checklist_2026',
    fallback: {},
    validate: isChecks,
  },
  adsSummary: {
    key: 'mmo_cmd_ads_2026',
    fallback: null,
    validate: isNullableAds,
  },
  analysisHistory: {
    key: 'mmo_cmd_history_2026',
    fallback: [],
    validate: isHistory,
  },
  ledger: {
    key: 'marpilot_ledger_v1',
    fallback: EMPTY_LEDGER,
    validate: isCashLedger,
  },
  reviews: { key: 'marpilot_reviews_v1', fallback: {}, validate: isReviews },
  rules: {
    key: 'marpilot_rules_v1',
    fallback: DEFAULT_RULES,
    validate: isRules,
  },
  views: { key: 'marpilot_views_v1', fallback: [], validate: isViews },
  research: { key: 'marpilot_research_v1', fallback: [], validate: isResearch },
  forecastSettings: {
    key: 'marpilot_forecast_v1',
    fallback: DEFAULT_FORECAST,
    validate: isForecastSettings,
  },
  mmoSettings: {
    key: 'marpilot_mmo_v1',
    fallback: DEFAULT_MMO,
    validate: isMmoSettings,
  },
} as const;
export type WorkspaceSnapshot = Record<keyof typeof WORKSPACE_FIELDS, unknown>;

export function validateSnapshot(
  value: unknown,
  complete = true
): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Snapshot không hợp lệ.');
  const values = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(WORKSPACE_FIELDS)) {
    if (!Object.hasOwn(values, name)) {
      if (complete) throw new Error(`Bản sao lưu thiếu phần ${name}.`);
      continue;
    }
    const current =
      values[name] === null ? structuredClone(field.fallback) : values[name];
    if (!field.validate(current))
      throw new Error(
        `Bản sao lưu có phần ${name} không hợp lệ. Dữ liệu hiện tại chưa thay đổi.`
      );
    result[field.key] = current;
  }
  const products = result[WORKSPACE_FIELDS.customSkus.key] as
    { id: string | number }[] | undefined;
  if (
    products &&
    products.some(
      (s) => typeof s.id !== 'string' || !s.id || /^\d+$/.test(s.id)
    )
  )
    throw new Error(
      'ID sản phẩm tùy chỉnh không hợp lệ hoặc trùng danh mục mẫu.'
    );
  if (products)
    result[WORKSPACE_FIELDS.customSkus.key] = (products as SkuItem[]).map(
      (sku) => {
        if (
          !sku.provenance ||
          !['verified', 'observed'].includes(sku.provenance.status)
        )
          return sku;
        const provenance = {
          ...sku.provenance,
          status: 'manual' as const,
          verifiedAt: undefined,
          confidence: Math.min(60, inputCompleteness(sku.provenance)),
          method: `${sku.provenance.method} · Khôi phục từ tệp; chưa xác minh độc lập.`,
        };
        return { ...sku, provenance };
      }
    );
  return result;
}
