import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertToUsd,
  fromMinorUnits,
  toMinorUnits,
} from '../src/domain/accounting/money';
import {
  buildReversalEntry,
  canMutateCashEntry,
  cashTotals,
  type CashLedger,
} from '../src/lib/finance';
import {
  buildScenarioMatrix,
  evaluateShipmentTax,
} from '../src/domain/risk/tax-compliance';
import {
  calculateCanonicalUnitEconomics,
  calculateMarketingMetrics,
} from '../src/domain/economics/canonical-metrics';
import { evaluateProductDimensions } from '../src/domain/products/scoring';
import {
  applyImportDuplicatePolicy,
  autoGuessMapping,
  previewImportWizard,
} from '../src/domain/products/import-wizard';
import { BASE_SKUS, DEFAULT_FX_RATES } from '../src/lib/market-data';

test('minor units avoid floating point drift (0.1 + 0.2)', () => {
  const sum = toMinorUnits(0.1, 'USD') + toMinorUnits(0.2, 'USD');
  assert.equal(sum, 30);
  assert.equal(fromMinorUnits(sum, 'USD'), 0.3);
});

test('FX converts foreign amounts down to USD exactly once', () => {
  const r = convertToUsd({
    amount: 92,
    currency: 'EUR',
    rates: DEFAULT_FX_RATES,
  });
  assert.equal(r.amountUsdCents, 10000);
  assert.throws(() =>
    convertToUsd({ amount: 1, currency: 'EUR', ratePerUsd: 0 })
  );
});

test('internal transfers never change total cash, income or expenses', () => {
  const ledger: CashLedger = {
    openingBalance: 100,
    entries: [
      {
        id: 't1',
        date: '2026-01-05',
        project: 'p',
        description: 'move',
        type: 'transfer',
        amount: 40,
        reconciled: false,
        accountId: 'operating_usd',
        targetAccountId: 'tax_reserve',
      },
    ],
  };
  const t = cashTotals(ledger, '', '');
  assert.equal(t.balance, 100);
  assert.equal(t.income, 0);
  assert.equal(t.expenses, 0);
  assert.equal(t.accountBalances.tax_reserve, 40);
  assert.equal(t.accountBalances.operating_usd, 60);
});

test('period opening and closing balances chain across months', () => {
  const ledger: CashLedger = {
    openingBalance: 0,
    entries: [
      {
        id: 'a',
        date: '2026-01-10',
        project: 'p',
        description: 'sale',
        type: 'income',
        amount: 100,
        reconciled: false,
      },
      {
        id: 'b',
        date: '2026-02-10',
        project: 'p',
        description: 'ads',
        type: 'expense',
        amount: 30,
        reconciled: false,
      },
    ],
  };
  const feb = cashTotals(ledger, '2026-02', '');
  assert.equal(feb.periodOpeningBalance, 100);
  assert.equal(feb.periodClosingBalance, 70);
  assert.equal(feb.balance, 70);
});

test('locked or reconciled entries cannot be deleted but can be reversed', () => {
  const entry = {
    id: 'x1234567',
    date: '2026-01-10',
    project: 'p',
    description: 'sale',
    type: 'income' as const,
    amount: 50,
    reconciled: false,
  };
  const ledger: CashLedger = {
    openingBalance: 0,
    entries: [entry],
    lockedThroughMonth: '2026-01',
  };
  assert.equal(canMutateCashEntry(ledger, entry).allowed, false);
  assert.equal(
    canMutateCashEntry({ openingBalance: 0, entries: [entry] }, entry).allowed,
    true
  );
  assert.equal(
    canMutateCashEntry(
      { openingBalance: 0, entries: [{ ...entry, reconciled: true }] },
      { ...entry, reconciled: true }
    ).allowed,
    false
  );
  const rev = buildReversalEntry(entry, '2026-02-01');
  assert.equal(rev.type, 'expense');
  assert.equal(rev.reversalOfId, entry.id);
  const after = cashTotals(
    { ...ledger, entries: [entry, rev] },
    '',
    ''
  );
  assert.equal(after.balance, 0);
});

test('shipment tax is Unknown without HS, origin or date, never a guess', () => {
  const r = evaluateShipmentTax({
    market: 'EU',
    customsValueUsd: 20,
    shippingUsd: 5,
  });
  assert.equal(r.determination, 'Unknown');
  assert.equal(r.estimatedDutyUsd, null);
  assert.ok(r.missingInputs.length >= 3);
});

test('shipment tax with full inputs is an explicit Estimate', () => {
  const r = evaluateShipmentTax({
    market: 'US',
    hsCode: '3924.10',
    originCountry: 'CN',
    effectiveDate: '2026-12-01',
    customsValueUsd: 100,
    shippingUsd: 10,
  });
  assert.equal(r.determination, 'Estimate');
  assert.ok((r.estimatedDutyUsd ?? 0) > 0);
});

test('scenario matrix returns four ordered cases with stress below optimistic', () => {
  const rows = buildScenarioMatrix({
    dutyPct: 12,
    initialCash: 5000,
    reserveMonths: 2,
    startOrders: 400,
    monthlyGrowthPct: 10,
    aov: 60,
    cogsPct: 25,
    fulfillPerOrder: 5,
    adsPct: 20,
    region: 'US',
    platformFeePct: 8,
    returnPct: 5,
    gatewayReservePct: 5,
    fixedOpexMonthly: 2000,
  });
  assert.deepEqual(
    rows.map((r) => r.id),
    ['stress', 'conservative', 'base', 'optimistic']
  );
  assert.ok(rows[0].revenue12m < rows[3].revenue12m);
});

test('canonical unit economics handles zero denominators and fixed+pct fees accurately', () => {
  const eco = calculateCanonicalUnitEconomics({
    price: 100,
    couponUsd: 10,
    cogs: 20,
    packagingUsd: 2,
    customsValue: 20,
    dutyPct: 10,
    shipping: 6,
    platformPct: 10,
    platformFixedFeeUsd: 0.5,
    paymentGatewayPct: 2.9,
    paymentFixedFeeUsd: 0.3,
    returnPct: 5,
    adCost: 15,
  });
  assert.equal(eco.netRevenue, 90);
  assert.equal(eco.duty, 2);
  assert.equal(Number(eco.marketplaceAndPaymentFees.toFixed(2)), 12.41);
  assert.ok(eco.profit > 0);
  assert.ok((eco.breakEvenRoas ?? 0) > 1);

  const mkt = calculateMarketingMetrics({
    impressions: 0,
    clicks: 0,
    spend: 0,
    conversions: 0,
    attributedRevenue: 0,
    totalStoreRevenue: 0,
  });
  assert.equal(mkt.ctrPct, null);
  assert.equal(mkt.cpc, null);
  assert.equal(mkt.cpm, null);
  assert.equal(mkt.cpa, null);
  assert.equal(mkt.roas, null);
  assert.equal(mkt.mer, null);
});

test('Bayesian confidence-adjusted score ranks 82@90% above 95@20%', () => {
  const baseSku = BASE_SKUS[0];
  const highCov = evaluateProductDimensions({
    sku: baseSku,
    rawScore: 82,
    coverageWeight: 90,
    marginPct: 25,
    profitUsd: 15,
  });
  const lowCov = evaluateProductDimensions({
    sku: baseSku,
    rawScore: 95,
    coverageWeight: 20,
    marginPct: 25,
    profitUsd: 15,
  });
  assert.ok(highCov.confidenceAdjustedScore > lowCov.confidenceAdjustedScore);
});

test('import wizard dry-run converts FX and enforces duplicate policies', () => {
  const headers = ['item_title', 'retail_price', 'curr'];
  const mapping = {
    ...autoGuessMapping(headers),
    name: 'item_title',
    price: 'retail_price',
    currency: 'curr',
  };
  const preview = previewImportWizard({
    rows: [
      { item_title: 'Bamboo Tray', retail_price: 92, curr: 'EUR' },
      { item_title: '', retail_price: -5, curr: 'USD' },
    ],
    sourceName: 'test.csv',
    headers,
    columnMapping: mapping,
    allowFxConversion: true,
    fxRates: DEFAULT_FX_RATES,
  });
  assert.equal(preview.validSkus.length, 1);
  assert.equal(preview.invalidCount, 1);
  assert.equal(preview.validSkus[0].price, 100);

  const first = applyImportDuplicatePolicy([], preview.validSkus, 'merge');
  const skipped = applyImportDuplicatePolicy(
    first.merged,
    preview.validSkus,
    'skip'
  );
  assert.equal(skipped.skipped, 1);
  assert.equal(skipped.merged.length, 1);
});
