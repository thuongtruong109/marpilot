export type RegionCode = 'US' | 'EU' | 'UK' | 'CA' | 'AU';
export type RoleId = 'all' | 'ads' | 'research' | 'da' | 'ba' | 'ops';
export type TabId =
  | 'workspace'
  | 'finance'
  | 'mmo'
  | 'automation'
  | 'overview'
  | 'marketing'
  | 'skus'
  | 'analytics'
  | 'forecast'
  | 'supply'
  | 'tax'
  | 'playbook'
  | 'sync';
export type TimeMode = 'all' | 'quarter' | 'month';
export type QuarterCode = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type CompetitionLevel = 'Thấp' | 'Trung bình' | 'Cao';
export type SearchScope = 'all' | 'category' | 'niche' | 'product';
export type SortOption =
  | 'score'
  | 'confidence-score'
  | 'margin-desc'
  | 'trend-desc'
  | 'price-desc'
  | 'price-asc';
export type SkuViewMode = 'grid' | 'table';

export interface PriceTier {
  id: string;
  price: number;
  label: string;
  cogsPct: number;
  fulfill: number;
  adsPct: number;
}

export interface MacroVertical {
  id: string;
  name: string;
  icon: 'heart-pulse' | 'home' | 'gift' | 'paw-print' | 'coffee';
  accent: string;
  categories: string[];
  note: string;
}

export interface RoleConfigItem {
  badge: string;
  headline: string;
  actionLabel: string;
  actionTab: TabId;
}

export interface RegionMacroEntry {
  label: string;
  val: string;
  sub: string;
}

export interface RegionInfoItem {
  name: string;
  macro: Record<'all' | QuarterCode, RegionMacroEntry>;
  taxVal: string;
  taxSub: string;
  defaultDuty: number;
  brief: string;
}

export interface CategoryItem {
  id: string;
  name: string;
}

export interface SkuItem {
  id: number | string;
  name: string;
  category: string;
  price: number;
  priceRange: string;
  cogs: number;
  weightKg: number;
  refPct: number;
  fulfill: number;
  adsPct: number;
  competition: CompetitionLevel;
  trendYoY: number;
  cvrEst: number;
  returnEst: number;
  ltvMult: number;
  platforms: string[];
  source: string;
  peakQuarters: QuarterCode[];
  peakMonths: number[];
  demandByQ: Record<QuarterCode, number>;
  keywords: string[];
  evidence: string;
  barrier: string;
  angle: string;
  isCustom?: boolean;
  tag?: string;
  provenance?: DataProvenance;
  dutyPct?: number;
  customsValue?: number;
  externalId?: string;
  market?: RegionCode;
}

export type DataStatus =
  | 'verified'
  | 'observed'
  | 'estimated'
  | 'forecast'
  | 'manual'
  | 'simulated'
  | 'stale'
  | 'unavailable';
export interface DataProvenance {
  status: DataStatus;
  source: string;
  sourceUrl?: string;
  collectedAt?: string;
  effectiveAt?: string;
  currency: 'USD';
  method: string;
  confidence: number;
  suppliedFields: string[];
  fieldOrigins?: Record<
    string,
    'manual' | 'assumed' | 'estimated' | 'simulated'
  >;
  completeness?: number;
  importedAt?: string;
  observedAt?: string;
  verifiedAt?: string;
  importedFrom?: string;
}

export interface EffectiveSkuMetrics {
  price: number;
  cogs: number;
  fulfill: number;
  adsPct: number;
  dutyPct: number;
  refPct: number;
  retPct: number;
  totalCost: number;
  profit: number;
  marginPct: number;
  breakEvenRoas: number;
}

export interface FxRates {
  EUR: number;
  GBP: number;
  CAD: number;
  AUD: number;
  VND: number;
}

export interface FxPayload {
  rates: FxRates;
  isLive: boolean;
  updatedAt: string;
}

export interface ImportedAdsSummary {
  source: string;
  rows: number;
  spend: number;
  purchases: number;
  cpa: number;
  roas: number;
  cpc: number;
  clicks?: number;
  impressions?: number;
  revenue?: number;
  addToCart?: number;
  checkouts?: number;
  importedAt?: string;
  availableMetrics?: string[];
  metricCoverage?: Record<string, { available: number; total: number }>;
  funnelMode?: 'aggregate' | 'cohort';
}

export interface AnalysisHistoryItem {
  title: string;
  summary: string;
  time: string;
}

export interface PlaybookTask {
  id: string;
  text: string;
}

export interface PlaybookWeek {
  week: string;
  tasks: PlaybookTask[];
}

export interface FulfillmentLane {
  id: string;
  region: RegionCode;
  mode: string;
  provider: string;
  transitDays: string;
  costPerKg: number;
  pickPackFee: number;
  customsRisk: 'Thấp' | 'Trung bình' | 'Cao';
  q4SurchargePct: number;
  recommendedFor: string;
}

export interface RiskMatrixItem {
  id: string;
  domain:
    | 'Pháp lý & IP'
    | 'Nền tảng Ads'
    | 'Chuỗi cung ứng'
    | 'Tài chính & FX'
    | 'Hải quan 2026';
  title: string;
  severity: 'Cao' | 'Trung bình' | 'Thấp';
  impact: string;
  mitigation: string;
}

export interface CreativeBenchmark {
  format: string;
  hookWindow: string;
  targetCtr: string;
  thumbstopRate: string;
  bestChannel: string;
  angleTip: string;
}

export interface MonthlyForecastRow {
  month: number;
  label: string;
  orders: number;
  grossRevenue: number;
  landedCogs: number;
  adSpend: number;
  platformAndTax: number;
  operatingProfit: number;
  netCashflow: number;
  cumulativeCashflow: number;
  workingCapitalNeeded: number;
  closingCash: number;
  fundingGap: number;
  reserveBalance: number;
}
