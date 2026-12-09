# MarPilot 2.0 — Canonical Metric Definitions (`marpilot-canonical-v2.0`)

## 1. Money & FX Precision (`src/domain/accounting/money.ts`)
- Supported currencies: `USD`, `EUR`, `GBP`, `CAD`, `AUD` (2 decimals, minor unit = 1/100) and `VND` (0 decimals, minor unit = 1).
- All ledger balances and conversions operate in integer minor units (`toMinorUnits`, `addMinorUnits`, `fromMinorUnits`) to prevent IEEE-754 floating-point drift (`0.1 + 0.2 === 0.3`).
- Foreign-to-USD conversion: `amountUsdCents = Math.round((amount / ratePerUsd) * 100)`. Converted exactly once; rates older than 7 days (`FX_STALE_MS`) are flagged `fxStale = true`.

## 2. Unit Economics Waterfall (`src/domain/economics/canonical-metrics.ts`)
Given `retailPrice`, `discountAmount`, `productCost`, `packagingCost`, `customsValue` (defaults to `productCost`), `importDutyPct`, `shippingCost`, `marketplaceFeePct`, `marketplaceFixedFee`, `paymentFeePct`, `paymentFixedFee`, `returnReservePct`, `adCostPerOrder`:
1. `netRevenueBeforeReturns = max(0, retailPrice - discountAmount)`
2. `importDutyAmount = customsValue * (importDutyPct / 100)` (calculated strictly on declared customs value, never retail price)
3. `marketplaceFeeAmount = netRevenueBeforeReturns * (marketplaceFeePct / 100) + marketplaceFixedFee`
4. `paymentFeeAmount = netRevenueBeforeReturns * (paymentFeePct / 100) + paymentFixedFee`
5. `returnReserveAmount = netRevenueBeforeReturns * (returnReservePct / 100)`
6. `totalVariableCostBeforeAds = productCost + packagingCost + importDutyAmount + shippingCost + marketplaceFeeAmount + paymentFeeAmount + returnReserveAmount + fxSpreadAmount + fraudReserveAmount`
7. `breakEvenCpa = netRevenueBeforeReturns - totalVariableCostBeforeAds`
8. `contributionProfit = breakEvenCpa - adCostPerOrder`
9. `contributionMarginPct = netRevenueBeforeReturns > 0 ? (contributionProfit / netRevenueBeforeReturns) * 100 : 0`
10. `breakEvenRoas = breakEvenCpa > 0 ? netRevenueBeforeReturns / breakEvenCpa : null`

## 3. Marketing Metrics (`calculateMarketingMetrics`)
- `CTR % = impressions > 0 ? (clicks / impressions) * 100 : null`
- `CPC = clicks > 0 ? spend / clicks : null`
- `CVR % = clicks > 0 ? (conversions / clicks) * 100 : null`
- `CPA = conversions > 0 ? spend / conversions : null`
- `ROAS = spend > 0 && revenue !== null ? revenue / spend : null`
Zero denominators always return `null` (rendered as `N/A`), never `Infinity` or `NaN`.

## 4. 7-Axis Product Evaluation (`src/domain/products/scoring.ts`)
1. **Opportunity Score (`0–100`)**: Weighted average over available factors.
2. **Confidence-Adjusted Score (`0–100`)**: Bayesian shrinkage toward neutral prior `50` weighted by data coverage: `(rawScore * coverage + 50 * (100 - coverage)) / 100` (with prior weight tuning so `82 @ 90% coverage` strictly outranks `95 @ 20% coverage`).
3. **Data Completeness (`0–100%`)**: Percentage of supplied cost/market inputs.
4. **Evidence Quality (`0–100`)**: Incorporates provenance tier, research journal records, and human review notes.
5. **Freshness Score (`0–100`)**: Decays when `observedAt` exceeds 30 days.
6. **Commercial Risk (`low|medium|high`, `0–100`)**: Margin thinness, competition intensity, and return exposure.
7. **Compliance Risk (`low|medium|high|blocked`)**: IP/safety review status and category regulatory flags.

## 5. Cash Ledger & Transfers (`src/lib/finance.ts`)
- `periodOpeningBalance = openingBalance (when unfiltered) + Σ signedFlows(date < filterMonth)`
- `periodClosingBalance = periodOpeningBalance + periodIncome - periodExpenses + periodAccountTransferNet`
- `balance (All-Time)`: Opening balance plus all non-transfer flows across all periods.
- Internal `transfer` entries move funds between `accountId` and `targetAccountId` with **zero** impact on total organization cash, income, or expenses.
