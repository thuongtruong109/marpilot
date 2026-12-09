export const CANONICAL_METHODOLOGY_VERSION = '2026.12-v2';

export function safeFinite(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export interface CanonicalUnitEconomicsInput {
  /** Gross retail price (USD) */
  price: number;
  /** Percentage discount or promo (0..100) */
  discountPct?: number;
  /** Fixed coupon deduction (USD) */
  couponUsd?: number;
  /** Base factory/supplier COGS (USD) */
  cogs: number;
  /** Packaging & kitting per unit (USD) */
  packagingUsd?: number;
  /** QC / inspection per unit (USD) */
  inspectionUsd?: number;
  /** Base fulfillment / 3PL / shipping (USD) */
  shipping: number;
  /** Volumetric or remote-zone surcharge (USD) */
  volumetricExtraUsd?: number;
  /** Peak-season (e.g. Q4) shipping surcharge (% of base shipping) */
  shippingSurchargePct?: number;
  /** Import duty % applied strictly on declared customsValue (never retail price) */
  dutyPct: number;
  /** Declared customs value (defaults to cogs) */
  customsValue?: number;
  /** Marketplace referral / commission (% of net revenue) */
  platformPct: number;
  /** Fixed per-order marketplace fee (USD) */
  platformFixedFeeUsd?: number;
  /** Payment processor fee (% of net revenue) */
  paymentGatewayPct?: number;
  /** Fixed payment gateway fee per transaction (USD, e.g. $0.30) */
  paymentFixedFeeUsd?: number;
  /** Cross-border FX conversion spread (% of net revenue) */
  fxSpreadPct?: number;
  /** Order return rate (%) */
  returnPct: number;
  /** Optional detailed return economics: reverse shipping cost when returned (USD) */
  reverseLogisticsUsd?: number;
  /** Optional % of product cost unrecoverable on returned units (0..100) */
  unrecoverableCogsPct?: number;
  /** Optional restocking fee recovered per returned order (USD) */
  restockingFeeUsd?: number;
  /** Paid acquisition cost per order (USD) */
  adCost: number;
  /** Creative production amortized per order (USD) */
  creativeAmortizedUsd?: number;
  /** Allocated operating / software / support overhead per order (USD) */
  operatingOverheadUsd?: number;
  /** Fraud / chargeback reserve (% of net revenue) */
  fraudReservePct?: number;
}

export interface CanonicalUnitEconomicsResult {
  grossPrice: number;
  discountUsd: number;
  netRevenue: number;
  productCost: number;
  duty: number;
  shippingCost: number;
  marketplaceAndPaymentFees: number;
  returnReserveCost: number;
  operatingAndRiskCost: number;
  beforeAds: number;
  adCostTotal: number;
  totalCost: number;
  profit: number;
  /** Contribution margin % relative to netRevenue (0 when netRevenue === 0) */
  marginPct: number;
  breakEvenCpa: number;
  /** Null when breakEvenCpa <= 0 or netRevenue <= 0 */
  breakEvenRoas: number | null;
  targetCpaAt15PctMargin: number;
  orderReturnPct: number;
  /** Actual % of net revenue lost to returns (differs from orderReturnPct when detailed return params are used) */
  effectiveRevenueLossPct: number;
  methodologyVersion: string;
}

export function calculateCanonicalUnitEconomics(
  input: CanonicalUnitEconomicsInput
): CanonicalUnitEconomicsResult {
  const grossPrice = Math.max(0, safeFinite(input.price));
  const discountPct = Math.min(100, Math.max(0, safeFinite(input.discountPct)));
  const couponUsd = Math.max(0, safeFinite(input.couponUsd));
  const discountUsd = Math.min(
    grossPrice,
    (grossPrice * discountPct) / 100 + couponUsd
  );
  const netRevenue = Math.max(0, grossPrice - discountUsd);

  const cogs = Math.max(0, safeFinite(input.cogs));
  const packagingUsd = Math.max(0, safeFinite(input.packagingUsd));
  const inspectionUsd = Math.max(0, safeFinite(input.inspectionUsd));
  const productCost = cogs + packagingUsd + inspectionUsd;

  const declaredCustoms = Math.max(0, safeFinite(input.customsValue, cogs));
  const dutyPct = Math.max(0, safeFinite(input.dutyPct));
  const duty = (declaredCustoms * dutyPct) / 100;

  const baseShipping = Math.max(0, safeFinite(input.shipping));
  const surchargePct = Math.max(0, safeFinite(input.shippingSurchargePct));
  const volumetricExtra = Math.max(0, safeFinite(input.volumetricExtraUsd));
  const shippingCost =
    baseShipping * (1 + surchargePct / 100) + volumetricExtra;

  // Percentage fees apply on netRevenue, then fixed per-order fees are added (FIN-12)
  const platformPct = Math.max(0, safeFinite(input.platformPct));
  const paymentGatewayPct = Math.max(0, safeFinite(input.paymentGatewayPct));
  const fxSpreadPct = Math.max(0, safeFinite(input.fxSpreadPct));
  const platformFixed = Math.max(0, safeFinite(input.platformFixedFeeUsd));
  const paymentFixed = Math.max(0, safeFinite(input.paymentFixedFeeUsd));
  const marketplaceAndPaymentFees =
    (netRevenue * (platformPct + paymentGatewayPct + fxSpreadPct)) / 100 +
    (netRevenue > 0 ? platformFixed + paymentFixed : 0);

  const orderReturnPct = Math.min(
    100,
    Math.max(0, safeFinite(input.returnPct))
  );
  const hasDetailedReturns =
    input.reverseLogisticsUsd !== undefined ||
    input.unrecoverableCogsPct !== undefined ||
    input.restockingFeeUsd !== undefined;

  let returnReserveCost = 0;
  if (hasDetailedReturns) {
    const reverseShip = Math.max(0, safeFinite(input.reverseLogisticsUsd));
    const lostCogsPct = Math.min(
      100,
      Math.max(0, safeFinite(input.unrecoverableCogsPct))
    );
    const restocking = Math.max(0, safeFinite(input.restockingFeeUsd));
    const lossPerReturn = Math.max(
      0,
      netRevenue + reverseShip + (productCost * lostCogsPct) / 100 - restocking
    );
    returnReserveCost = (orderReturnPct / 100) * lossPerReturn;
  } else {
    returnReserveCost = (netRevenue * orderReturnPct) / 100;
  }

  const effectiveRevenueLossPct =
    netRevenue > 0 ? (returnReserveCost / netRevenue) * 100 : 0;

  const fraudPct = Math.max(0, safeFinite(input.fraudReservePct));
  const operatingOverhead = Math.max(0, safeFinite(input.operatingOverheadUsd));
  const operatingAndRiskCost =
    (netRevenue * fraudPct) / 100 + operatingOverhead;

  const beforeAds =
    productCost +
    shippingCost +
    duty +
    marketplaceAndPaymentFees +
    returnReserveCost +
    operatingAndRiskCost;

  const breakEvenCpa = netRevenue - beforeAds;
  const adCostTotal =
    Math.max(0, safeFinite(input.adCost)) +
    Math.max(0, safeFinite(input.creativeAmortizedUsd));
  const totalCost = beforeAds + adCostTotal;
  const profit = netRevenue - totalCost;
  const marginPct = netRevenue > 0 ? (profit / netRevenue) * 100 : 0;
  const breakEvenRoas =
    netRevenue > 0 && breakEvenCpa > 0 ? netRevenue / breakEvenCpa : null;
  const targetCpaAt15PctMargin = Math.max(0, breakEvenCpa - netRevenue * 0.15);

  return {
    grossPrice,
    discountUsd,
    netRevenue,
    productCost,
    duty,
    shippingCost,
    marketplaceAndPaymentFees,
    returnReserveCost,
    operatingAndRiskCost,
    beforeAds,
    adCostTotal,
    totalCost,
    profit,
    marginPct,
    breakEvenCpa,
    breakEvenRoas,
    targetCpaAt15PctMargin,
    orderReturnPct,
    effectiveRevenueLossPct,
    methodologyVersion: CANONICAL_METHODOLOGY_VERSION,
  };
}

export interface CanonicalMarketingMetrics {
  cpa: number | null;
  roas: number | null;
  cpc: number | null;
  ctrPct: number | null;
  cpm: number | null;
  mer: number | null;
}

/** Safe attribution/marketing ratio calculations: zero denominators or missing numerators return null (N/A). */
export function calculateMarketingMetrics(input: {
  spend: number;
  conversions?: number;
  attributedRevenue?: number;
  totalStoreRevenue?: number;
  clicks?: number;
  impressions?: number;
}): CanonicalMarketingMetrics {
  const spend = Math.max(0, safeFinite(input.spend));
  const conversions =
    input.conversions === undefined ? undefined : safeFinite(input.conversions);
  const attributedRevenue =
    input.attributedRevenue === undefined
      ? undefined
      : safeFinite(input.attributedRevenue);
  const totalStoreRevenue =
    input.totalStoreRevenue === undefined
      ? undefined
      : safeFinite(input.totalStoreRevenue);
  const clicks =
    input.clicks === undefined ? undefined : safeFinite(input.clicks);
  const impressions =
    input.impressions === undefined ? undefined : safeFinite(input.impressions);

  return {
    cpa:
      conversions !== undefined && conversions > 0 ? spend / conversions : null,
    roas:
      attributedRevenue !== undefined && spend > 0
        ? attributedRevenue / spend
        : null,
    cpc: clicks !== undefined && clicks > 0 ? spend / clicks : null,
    ctrPct:
      clicks !== undefined && impressions !== undefined && impressions > 0
        ? (clicks / impressions) * 100
        : null,
    cpm:
      impressions !== undefined && impressions > 0
        ? (spend / impressions) * 1000
        : null,
    mer:
      totalStoreRevenue !== undefined && spend > 0
        ? totalStoreRevenue / spend
        : null,
  };
}
