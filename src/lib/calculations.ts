import { MACRO_VERTICALS, REGION_INFO } from '@/lib/market-data';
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

export function getEffectiveSkuMetrics(
  sku: Pick<SkuItem, 'price' | 'cogs' | 'fulfill' | 'adsPct' | 'refPct' | 'returnEst'>,
  region: RegionCode,
  tier: PriceTier | null
): EffectiveSkuMetrics {
  const reg = REGION_INFO[region] || REGION_INFO.US;
  const dutyPct = reg.defaultDuty || 12;
  const refPct = Number(sku.refPct) || 12;
  const retPct = Number(sku.returnEst) || 5;

  let price: number;
  let cogs: number;
  let fulfill: number;
  let adsPct: number;

  if (tier) {
    price = Number(tier.price) || 19.99;
    cogs = Number((price * ((Number(tier.cogsPct) || 22) / 100)).toFixed(2));
    fulfill = Number(tier.fulfill) || 5.0;
    adsPct = Number(tier.adsPct) || 16;
  } else {
    price = Number(sku.price) || 19.99;
    cogs = Number(sku.cogs) || 0;
    fulfill = Number(sku.fulfill) || 4.8;
    adsPct = Number(sku.adsPct) || 16;
  }

  const costBeforeAds = cogs + fulfill + price * ((dutyPct + refPct + retPct) / 100);
  const totalCost = costBeforeAds + price * (adsPct / 100);
  const profit = price - totalCost;
  const marginPct = price > 0 ? (profit / price) * 100 : 0;
  const contribRatio = price > 0 ? (price - costBeforeAds) / price : 0;
  const breakEvenRoas = contribRatio > 0 ? 1 / contribRatio : 0;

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
  const dq = sku.demandByQ || { Q1: 85, Q2: 85, Q3: 85, Q4: 85 };
  let base =
    q !== 'all' ? dq[q] : Math.round((dq.Q1 + dq.Q2 + dq.Q3 + dq.Q4) / 4);

  if (
    region === 'AU' &&
    (sku.category === 'Làm vườn & Sân vườn' || sku.category === 'Du lịch & Dã ngoại')
  ) {
    if (q === 'Q4' || q === 'Q1') base = Math.min(99, base + 14);
  }
  if (timeMode === 'month') {
    base = (sku.peakMonths || []).includes(month)
      ? Math.min(100, base + 6)
      : Math.max(60, base - 4);
  }
  if (sku.competition === 'Thấp') base = Math.min(100, base + 2);
  return Math.min(100, Math.max(55, base));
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
    if (activeVert && !activeVert.categories.includes(sku.category)) return false;
    if (category !== 'all' && sku.category !== category) return false;
    if (platform !== 'all' && !(sku.platforms || []).includes(platform)) return false;
    if (competition !== 'all' && (sku.competition || 'Trung bình') !== competition) {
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

  list.sort((a, b) => {
    if (sort === 'price-desc') {
      return (
        getEffectiveSkuMetrics(b, region, activeTier).price -
        getEffectiveSkuMetrics(a, region, activeTier).price
      );
    }
    if (sort === 'price-asc') {
      return (
        getEffectiveSkuMetrics(a, region, activeTier).price -
        getEffectiveSkuMetrics(b, region, activeTier).price
      );
    }
    if (sort === 'margin-desc') {
      return (
        getEffectiveSkuMetrics(b, region, activeTier).marginPct -
        getEffectiveSkuMetrics(a, region, activeTier).marginPct
      );
    }
    if (sort === 'trend-desc') {
      return (b.trendYoY || 0) - (a.trendYoY || 0);
    }
    return (
      getSkuScore(b, region, timeMode, quarter, month) -
      getSkuScore(a, region, timeMode, quarter, month)
    );
  });

  return list;
}

export function parseCSV(text: string): Record<string, string>[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const parseLine = (line: string): string[] => {
    const res: string[] = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQ = !inQ;
      } else if (ch === ',' && !inQ) {
        res.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    res.push(cur.trim());
    return res;
  };
  const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
  return lines
    .slice(1)
    .filter((l) => l.trim())
    .map((l) => {
      const vals = parseLine(l);
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = vals[i] || '';
      });
      return obj;
    });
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
    'Name',
    'Category',
    'ActivePrice_USD',
    'COGS_USD',
    'Weight_kg',
    'NetProfit_USD',
    'NetMargin_Pct',
    'DemandScore',
    'TrendYoY_Pct',
    'Competition',
    'LTV_Mult',
    'Platforms',
    'Source',
  ];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [header.join(',')];
  list.forEach((s) => {
    const m = getEffectiveSkuMetrics(s, region, activeTier);
    lines.push(
      [
        s.name,
        s.category,
        m.price.toFixed(2),
        m.cogs.toFixed(2),
        s.weightKg || 0.5,
        m.profit.toFixed(2),
        m.marginPct.toFixed(1),
        getSkuScore(s, region, timeMode, quarter, month),
        s.trendYoY || 20,
        s.competition || 'Trung bình',
        s.ltvMult || 1.5,
        (s.platforms || []).join('; '),
        s.source,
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
}

export function buildTwelveMonthForecast(params: ForecastParams): MonthlyForecastRow[] {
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

  const reg = REGION_INFO[region] || REGION_INFO.US;
  const dutyPct = reg.defaultDuty || 12;
  const rows: MonthlyForecastRow[] = [];
  let cumulativeCashflow = 0;

  for (let m = 1; m <= 12; m++) {
    const orders = Math.round(startOrders * Math.pow(1 + monthlyGrowthPct / 100, m - 1));
    const grossRevenue = orders * aov;
    const landedCogs = grossRevenue * (cogsPct / 100) + orders * fulfillPerOrder;
    const adSpend = grossRevenue * (adsPct / 100);
    const platformAndTax =
      grossRevenue * ((dutyPct + platformFeePct + returnPct) / 100) + fixedOpexMonthly;
    const operatingProfit = grossRevenue - landedCogs - adSpend - platformAndTax;

    // Rolling reserve held by Stripe/Shopify Payments + 20% inventory restock buffer
    const reserveHold = grossRevenue * (gatewayReservePct / 100);
    const releasedReserve = m > 3 ? rows[m - 4].grossRevenue * (gatewayReservePct / 100) : 0;
    const netCashflow = operatingProfit - reserveHold + releasedReserve;
    cumulativeCashflow += netCashflow;
    const workingCapitalNeeded = landedCogs * 0.75 + adSpend * 0.5 + reserveHold;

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
    });
  }

  return rows;
}
