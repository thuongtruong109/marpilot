import {
  finiteNumber,
  SCENARIO_DUTY_PCT,
  unitEconomics,
} from '@/lib/economics';
import { csvProvenance } from '@/lib/data-quality';
import { csvCell } from '@/lib/csv';
export { parseCSV } from '@/lib/csv';
import { MACRO_VERTICALS } from '@/lib/market-data';
import type {
  EffectiveSkuMetrics,
  MonthlyForecastRow,
  PriceTier,
  QuarterCode,
  RegionCode,
  SearchScope,
  SkuItem,
  SortOption,
  TimeMode,
} from '@/types/mmo';

export interface MarketProfile {
  region: RegionCode;
  defaultDutyPct: number;
  vatGstPct: number;
  shippingSurchargeUsd: number;
  platformFeeDeltaPct: number;
  source: string;
  effectiveDate: string;
}

export const MARKET_PROFILES: Record<RegionCode, MarketProfile> = {
  US: {
    region: 'US',
    defaultDutyPct: SCENARIO_DUTY_PCT,
    vatGstPct: 0,
    shippingSurchargeUsd: 0,
    platformFeeDeltaPct: 0,
    source: 'Giả định tham chiếu (US CBP HTSUS / Amazon FBA — cần xác nhận theo mã HS)',
    effectiveDate: '2026-01-01',
  },
  EU: {
    region: 'EU',
    defaultDutyPct: 8,
    vatGstPct: 19,
    shippingSurchargeUsd: 1.8,
    platformFeeDeltaPct: 0.5,
    source: 'Giả định tham chiếu (EU VAT Directive / IOSS — cần xác nhận theo mã HS & quốc gia)',
    effectiveDate: '2026-01-01',
  },
  UK: {
    region: 'UK',
    defaultDutyPct: 6,
    vatGstPct: 20,
    shippingSurchargeUsd: 1.4,
    platformFeeDeltaPct: 0.5,
    source: 'Giả định tham chiếu (UK HMRC Standard VAT 20% — cần xác nhận theo mã HS)',
    effectiveDate: '2026-01-01',
  },
  CA: {
    region: 'CA',
    defaultDutyPct: 9,
    vatGstPct: 5,
    shippingSurchargeUsd: 1.2,
    platformFeeDeltaPct: 0,
    source: 'Giả định tham chiếu (CBSA / CRA Federal GST 5% — chưa gồm PST/HST từng bang)',
    effectiveDate: '2026-01-01',
  },
  AU: {
    region: 'AU',
    defaultDutyPct: 5,
    vatGstPct: 10,
    shippingSurchargeUsd: 2.1,
    platformFeeDeltaPct: 0,
    source: 'Giả định tham chiếu (ABF / ATO GST 10% — cần xác nhận theo mã HS)',
    effectiveDate: '2026-01-01',
  },
};

export function getEffectiveSkuMetrics(
  sku: Pick<
    SkuItem,
    | 'price'
    | 'cogs'
    | 'fulfill'
    | 'adsPct'
    | 'refPct'
    | 'returnEst'
    | 'dutyPct'
    | 'customsValue'
  >,
  region: RegionCode,
  tier: PriceTier | null
): EffectiveSkuMetrics {
  const profile = MARKET_PROFILES[region] ?? MARKET_PROFILES.US;
  // Respect explicit SKU dutyPct (including 0); fall back to market profile default when unspecified
  const dutyPct = Math.max(
    0,
    sku.dutyPct !== undefined
      ? finiteNumber(sku.dutyPct, profile.defaultDutyPct)
      : profile.defaultDutyPct
  );
  const rawRefPct = Math.max(0, finiteNumber(sku.refPct, 12));
  const refPct =
    rawRefPct === 0 ? 0 : rawRefPct + profile.platformFeeDeltaPct;
  const retPct = Math.max(0, finiteNumber(sku.returnEst, 5));
  const price = Math.max(0, finiteNumber(tier?.price ?? sku.price, 19.99));
  const cogs = tier
    ? (price * Math.max(0, finiteNumber(tier.cogsPct, 22))) / 100
    : Math.max(0, finiteNumber(sku.cogs));
  const rawFulfill = Math.max(0, finiteNumber(tier?.fulfill ?? sku.fulfill, 4.8));
  const fulfill =
    rawFulfill === 0 ? 0 : rawFulfill + profile.shippingSurchargeUsd;
  const adsPct = Math.max(0, finiteNumber(tier?.adsPct ?? sku.adsPct, 16));
  const result = unitEconomics({
    price,
    cogs,
    shipping: fulfill,
    dutyPct,
    customsValue: tier ? cogs : sku.customsValue,
    platformPct: refPct,
    returnPct: retPct,
    adCost: (price * adsPct) / 100,
  });
  const { totalCost, profit, marginPct } = result;
  const breakEvenRoas = result.breakEvenRoas ?? 0;

  return {
    price,
    cogs,
    fulfill,
    adsPct,
    dutyPct,
    refPct,
    retPct,
    totalCost,
    profit,
    marginPct,
    breakEvenRoas,
  };
}

export function getActiveQuarter(
  timeMode: TimeMode,
  quarter: QuarterCode,
  month: number
): 'all' | QuarterCode {
  if (timeMode === 'quarter') return quarter;
  if (timeMode === 'month') {
    if (month <= 3) return 'Q1';
    if (month <= 6) return 'Q2';
    if (month <= 9) return 'Q3';
    return 'Q4';
  }
  return 'all';
}

export function getSkuScore(
  sku: SkuItem,
  region: RegionCode,
  timeMode: TimeMode,
  quarter: QuarterCode,
  month: number
): number {
  const q = getActiveQuarter(timeMode, quarter, month);
  const dq = sku.demandByQ || { Q1: 50, Q2: 50, Q3: 50, Q4: 50 };
  let base =
    q !== 'all' ? dq[q] : Math.round((dq.Q1 + dq.Q2 + dq.Q3 + dq.Q4) / 4);

  if (
    region === 'AU' &&
    (sku.category === 'Làm vườn & Sân vườn' ||
      sku.category === 'Du lịch & Dã ngoại')
  ) {
    if (q === 'Q4' || q === 'Q1') base = Math.min(99, base + 14);
  }
  if (timeMode === 'month') {
    base = (sku.peakMonths || []).includes(month)
      ? Math.min(100, base + 6)
      : Math.max(0, base - 4);
  }
  if (sku.competition === 'Thấp') base = Math.min(100, base + 2);
  return Math.min(100, Math.max(0, base));
}

export interface FilterParams {
  allSkus: SkuItem[];
  region: RegionCode;
  timeMode: TimeMode;
  quarter: QuarterCode;
  month: number;
  vertical: string;
  category: string;
  platform: string;
  competition: string;
  search: string;
  searchScope: SearchScope;
  watchlistOnly: boolean;
  savedSkuIds: string[];
  sort: SortOption;
  activeTier: PriceTier | null;
}

export function filterAndSortSkus(params: FilterParams): SkuItem[] {
  const {
    allSkus,
    region,
    timeMode,
    quarter,
    month,
    vertical,
    category,
    platform,
    competition,
    search,
    searchScope,
    watchlistOnly,
    savedSkuIds,
    sort,
    activeTier,
  } = params;

  const term = search.trim().toLowerCase();
  const activeVert =
    vertical !== 'all' ? MACRO_VERTICALS.find((v) => v.id === vertical) : null;

  const list = allSkus.filter((sku) => {
    if (watchlistOnly && !savedSkuIds.includes(String(sku.id))) return false;
    if (activeVert && !activeVert.categories.includes(sku.category))
      return false;
    if (category !== 'all' && sku.category !== category) return false;
    if (platform !== 'all' && !(sku.platforms || []).includes(platform))
      return false;
    if (
      competition !== 'all' &&
      (sku.competition || 'Trung bình') !== competition
    ) {
      return false;
    }
    if (term) {
      let hay = '';
      if (searchScope === 'category') {
        hay = (sku.category || '').toLowerCase();
      } else if (searchScope === 'product') {
        hay = (sku.name || '').toLowerCase();
      } else if (searchScope === 'niche') {
        hay = (
          (sku.category || '') +
          ' ' +
          (sku.angle || '') +
          ' ' +
          (sku.evidence || '') +
          ' ' +
          (sku.keywords || []).join(' ')
        ).toLowerCase();
      } else {
        hay = (
          sku.name +
          ' ' +
          sku.category +
          ' ' +
          (sku.angle || '') +
          ' ' +
          (sku.source || '') +
          ' ' +
          (sku.platforms || []).join(' ') +
          ' ' +
          (sku.keywords || []).join(' ')
        ).toLowerCase();
      }
      if (!hay.includes(term)) return false;
    }
    return true;
  });

  // Performance: precompute sort key once per SKU instead of recalculating inside comparator
  const sortKey = new Map<SkuItem, number>();
  for (const sku of list) {
    if (sort === 'price-desc' || sort === 'price-asc') {
      sortKey.set(sku, getEffectiveSkuMetrics(sku, region, activeTier).price);
    } else if (sort === 'margin-desc') {
      sortKey.set(sku, getEffectiveSkuMetrics(sku, region, activeTier).marginPct);
    } else if (sort === 'trend-desc') {
      sortKey.set(sku, sku.trendYoY || 0);
    } else if (sort === 'confidence-score') {
      const completenessWeight =
        sku.isCustom &&
        sku.provenance &&
        ['manual', 'verified', 'observed'].includes(sku.provenance.status)
          ? 0.8 + 0.2 * ((sku.provenance.completeness ?? 20) / 60)
          : 0.65;
      sortKey.set(
        sku,
        getSkuScore(sku, region, timeMode, quarter, month) * completenessWeight
      );
    } else {
      sortKey.set(sku, getSkuScore(sku, region, timeMode, quarter, month));
    }
  }

  list.sort((a, b) => {
    const ka = sortKey.get(a) ?? 0;
    const kb = sortKey.get(b) ?? 0;
    return sort === 'price-asc' ? ka - kb : kb - ka;
  });

  return list;
}

export function skusToCSV(
  list: SkuItem[],
  region: RegionCode,
  timeMode: TimeMode,
  quarter: QuarterCode,
  month: number,
  activeTier: PriceTier | null
): string {
  const header = [
    'id',
    'Name',
    'Category',
    'price',
    'cogs',
    'weightKg',
    'fulfill',
    'refPct',
    'adsPct',
    'returnEst',
    'dutyPct',
    'customsValue',
    'NetProfit_USD',
    'NetMargin_Pct',
    'DemandScore',
    'TrendYoY_Pct',
    'Competition',
    'LTV_Mult',
    'Platforms',
    'Source',
    'data_status',
    'currency',
    'externalId',
    'market',
    'cvrEst',
    'evidence',
    'angle',
    'barrier',
    'provenance_json',
  ];
  const esc = csvCell;
  const lines = [header.join(',')];
  list.forEach((s) => {
    const m = getEffectiveSkuMetrics(s, region, activeTier);
    lines.push(
      [
        s.id,
        s.name,
        s.category,
        m.price.toFixed(2),
        m.cogs.toFixed(2),
        s.weightKg ?? 0.5,
        m.fulfill,
        m.refPct,
        m.adsPct,
        m.retPct,
        m.dutyPct,
        activeTier ? m.cogs : (s.customsValue ?? m.cogs),
        m.profit.toFixed(2),
        m.marginPct.toFixed(1),
        getSkuScore(s, region, timeMode, quarter, month),
        s.trendYoY ?? 0,
        s.competition || 'Trung bình',
        s.ltvMult || 1.5,
        (s.platforms || []).join('; '),
        s.source,
        csvProvenance(s, !!activeTier).status,
        'USD',
        s.externalId ?? '',
        s.market ?? '',
        s.cvrEst ?? 0,
        s.evidence ?? '',
        s.angle ?? '',
        s.barrier ?? '',
        JSON.stringify(csvProvenance(s, !!activeTier)),
      ]
        .map(esc)
        .join(',')
    );
  });
  return lines.join('\n');
}

export interface ForecastParams {
  startOrders: number;
  monthlyGrowthPct: number;
  aov: number;
  cogsPct: number;
  fulfillPerOrder: number;
  adsPct: number;
  region: RegionCode;
  platformFeePct: number;
  returnPct: number;
  gatewayReservePct: number;
  fixedOpexMonthly: number;
  dutyPct?: number;
  initialCash?: number;
  reserveMonths?: number;
}

export function buildTwelveMonthForecast(
  params: ForecastParams
): MonthlyForecastRow[] {
  const {
    startOrders,
    monthlyGrowthPct,
    aov,
    cogsPct,
    fulfillPerOrder,
    adsPct,
    region,
    platformFeePct,
    returnPct,
    gatewayReservePct,
    fixedOpexMonthly,
  } = params;

  const dutyPct = Math.max(0, finiteNumber(params.dutyPct, SCENARIO_DUTY_PCT));
  const rows: MonthlyForecastRow[] = [];
  let cumulativeCashflow = 0;
  let reserveBalance = 0;
  const reserveMonths = Math.max(
    0,
    Math.min(12, Math.round(finiteNumber(params.reserveMonths, 3)))
  );
  const initialCash = finiteNumber(params.initialCash);

  for (let m = 1; m <= 12; m++) {
    const orders = Math.round(
      startOrders * Math.pow(1 + monthlyGrowthPct / 100, m - 1)
    );
    const grossRevenue = orders * aov;
    const landedCogs =
      grossRevenue * (cogsPct / 100) + orders * fulfillPerOrder;
    const adSpend = grossRevenue * (adsPct / 100);
    const platformAndTax =
      grossRevenue * (cogsPct / 100) * (dutyPct / 100) +
      grossRevenue * ((platformFeePct + returnPct) / 100) +
      fixedOpexMonthly;
    const operatingProfit =
      grossRevenue - landedCogs - adSpend - platformAndTax;

    // Scenario: a 3-month rolling reserve. Working capital uses explicit heuristic buffers below.
    const reserveHold =
      reserveMonths > 0 ? grossRevenue * (gatewayReservePct / 100) : 0;
    const releasedReserve =
      reserveMonths > 0 && m > reserveMonths
        ? rows[m - reserveMonths - 1].grossRevenue * (gatewayReservePct / 100)
        : 0;
    reserveBalance += reserveHold - releasedReserve;
    const netCashflow = operatingProfit - reserveHold + releasedReserve;
    cumulativeCashflow += netCashflow;
    const workingCapitalNeeded =
      landedCogs * 0.75 + adSpend * 0.5 + reserveHold;

    rows.push({
      month: m,
      label: `T${m}`,
      orders,
      grossRevenue,
      landedCogs,
      adSpend,
      platformAndTax,
      operatingProfit,
      netCashflow,
      cumulativeCashflow,
      workingCapitalNeeded,
      closingCash: initialCash + cumulativeCashflow,
      fundingGap: Math.max(0, -(initialCash + cumulativeCashflow)),
      reserveBalance,
    });
  }

  return rows;
}
