import type {
  RegionCode,
  TabId,
  RoleId,
  TimeMode,
  QuarterCode,
  SearchScope,
  SortOption,
  SkuViewMode,
} from '@/types/mmo';

export const REGIONS: RegionCode[] = ['US', 'EU', 'UK', 'CA', 'AU'];
export const TABS: TabId[] = [
  'workspace',
  'overview',
  'marketing',
  'skus',
  'analytics',
  'forecast',
  'finance',
  'mmo',
  'automation',
  'supply',
  'tax',
  'playbook',
  'sync',
];
export const DEFAULT_TAB: TabId = 'workspace';
function first(value: unknown) {
  return typeof value === 'string'
    ? value
    : Array.isArray(value) && typeof value[0] === 'string'
      ? value[0]
      : '';
}
export function navigationFromParams(params: {
  region?: unknown;
  tab?: unknown;
}) {
  const region = first(params.region).toUpperCase() as RegionCode;
  const tab = first(params.tab).toLowerCase() as TabId;
  return {
    region: REGIONS.includes(region) ? region : ('US' as RegionCode),
    tab: TABS.includes(tab) ? tab : DEFAULT_TAB,
  };
}
export interface ViewFilters {
  region: RegionCode;
  role: RoleId;
  timeMode: TimeMode;
  quarter: QuarterCode;
  month: number;
  vertical: string;
  category: string;
  platform: string;
  competition: string;
  activeTierId: string;
  search: string;
  searchScope: SearchScope;
  watchlistOnly: boolean;
  sort: SortOption;
  skuView: SkuViewMode;
}
export function isViewFilters(value: unknown): value is ViewFilters {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const raw = value as Record<string, unknown>;
  const v = value as ViewFilters;
  return (
    REGIONS.includes(v.region) &&
    ['all', 'ads', 'research', 'da', 'ba', 'ops'].includes(v.role) &&
    ['all', 'quarter', 'month'].includes(v.timeMode) &&
    ['Q1', 'Q2', 'Q3', 'Q4'].includes(v.quarter) &&
    Number.isInteger(v.month) &&
    v.month >= 1 &&
    v.month <= 12 &&
    [
      'vertical',
      'category',
      'platform',
      'competition',
      'activeTierId',
      'search',
    ].every((key) => typeof raw[key] === 'string' && raw[key].length <= 300) &&
    ['all', 'category', 'niche', 'product'].includes(v.searchScope) &&
    typeof v.watchlistOnly === 'boolean' &&
    [
      'score',
      'confidence-score',
      'margin-desc',
      'trend-desc',
      'price-desc',
      'price-asc',
    ].includes(v.sort) &&
    ['grid', 'table'].includes(v.skuView)
  );
}
