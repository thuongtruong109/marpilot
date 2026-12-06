import test from 'node:test';
import assert from 'node:assert/strict';
import {
  importProducts,
  normalizeImportRows,
  importAds,
  isSkuArray,
} from '../src/lib/data-import';
import { parseCSV } from '../src/lib/csv';
import { skusToCSV, buildTwelveMonthForecast } from '../src/lib/calculations';
import {
  analyzeProduct,
  productFingerprint,
  provenanceFor,
} from '../src/lib/intelligence';
import { isCalendarDate } from '../src/lib/validation';
import { cashTotals, isCashLedger } from '../src/lib/finance';
import { navigationFromParams } from '../src/lib/navigation';
import { validateSnapshot } from '../src/lib/workspace-schema';
import { parseProviderFx } from '../src/lib/fx-server';

const context = {
  region: 'US' as const,
  tier: null,
  timeMode: 'all' as const,
  quarter: 'Q4' as const,
  month: 12,
};
const today = new Date().toISOString().slice(0, 10);
test('CSV roundtrip cannot turn assumed costs into manual inputs or raise completeness', () => {
  let [sku] = importProducts(
    normalizeImportRows([{ name: 'Thin', price: 50 }]),
    'thin.csv'
  );
  const before = sku.provenance!.confidence;
  for (let i = 0; i < 3; i++)
    [sku] = importProducts(
      normalizeImportRows(
        parseCSV(skusToCSV([sku], 'US', 'all', 'Q4', 12, null))
      ),
      'export.csv'
    );
  assert.equal(sku.provenance!.confidence, before);
  assert.equal(sku.provenance!.fieldOrigins!.cogs, 'assumed');
});
test('unsupported currencies are rejected for products and ads', () => {
  assert.throws(
    () =>
      importProducts(
        normalizeImportRows([{ name: 'CAD', price: 100, currency: 'CAD' }]),
        'cad.csv'
      ),
    /Tiền tệ/
  );
  assert.throws(
    () =>
      importAds(
        normalizeImportRows([{ spend: 100, currency: 'EUR' }]),
        'eur.csv'
      ),
    /Tiền tệ/
  );
});
test('aggregate conversions can exceed clicks while explicit cohort reports enforce sequence', () => {
  assert.equal(
    importAds(
      normalizeImportRows([
        { spend: 10, clicks: 1, purchases: 2, revenue: 100 },
      ]),
      'retargeting.csv'
    )!.funnelMode,
    'aggregate'
  );
  assert.throws(() =>
    importAds(
      normalizeImportRows([
        { spend: 10, clicks: 1, purchases: 2, funnel_mode: 'cohort' },
      ]),
      'cohort.csv'
    )
  );
});
test('partially missing revenue is unavailable for ROAS and reports coverage', () => {
  const data = importAds(
    normalizeImportRows([{ spend: 100, revenue: 200 }, { spend: 100 }]),
    'partial.csv'
  )!;
  assert.equal(data.roas, 0);
  assert.equal(data.revenue, undefined);
  assert.equal(data.availableMetrics!.includes('revenue'), false);
  assert.deepEqual(data.metricCoverage!.revenue, { available: 1, total: 2 });
});
test('review must match market, product revision, expiry and fresh observed data', () => {
  const [sku] = importProducts(
    normalizeImportRows([
      {
        name: 'Full',
        price: 100,
        cogs: 20,
        fulfill: 5,
        adsPct: 10,
        refPct: 10,
        returnEst: 0,
        observed_at: today,
      },
    ]),
    'full.csv'
  );
  const review = {
    stage: 0,
    safety: 'clear' as const,
    note: 'Evidence checked',
    updatedAt: new Date().toISOString(),
    market: 'US' as const,
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    productFingerprint: productFingerprint(sku),
  };
  assert.equal(analyzeProduct(sku, context, review).eligible, true);
  assert.equal(
    analyzeProduct(sku, { ...context, region: 'EU' }, review).eligible,
    false
  );
  assert.equal(
    analyzeProduct({ ...sku, cogs: 30 }, context, review).eligible,
    false
  );
  assert.equal(
    analyzeProduct({ ...sku, barrier: 'New safety issue' }, context, review)
      .eligible,
    false
  );
  assert.equal(
    analyzeProduct(sku, context, {
      ...review,
      expiresAt: '2020-01-01T00:00:00Z',
    }).eligible,
    false
  );
  assert.equal(
    analyzeProduct(
      {
        ...sku,
        provenance: { ...sku.provenance!, status: 'forecast', confidence: 100 },
      },
      context,
      review
    ).eligible,
    false
  );
});
test('restored verified assertions are downgraded and malformed SKU fields are rejected', () => {
  const [sku] = importProducts(
    normalizeImportRows([{ name: 'Manual', price: 50 }]),
    'manual.csv'
  );
  assert.equal(isSkuArray([{ ...sku, cvrEst: { bad: true } }]), false);
  assert.equal(isSkuArray([sku, sku]), false);
  const result = validateSnapshot(
    {
      customSkus: [
        {
          ...sku,
          provenance: {
            ...sku.provenance!,
            status: 'verified',
            confidence: 100,
          },
        },
      ],
    },
    false
  );
  assert.equal(result.mmo_cmd_custom_skus_2026[0].provenance.status, 'manual');
  assert.notEqual(
    provenanceFor({
      ...sku,
      provenance: { ...sku.provenance!, status: 'verified', confidence: 100 },
    }).status,
    'verified'
  );
});
test('calendar validation rejects impossible dates and ledger sums use cents', () => {
  assert.equal(isCalendarDate('2026-02-31'), false);
  assert.equal(isCalendarDate('2024-02-29'), true);
  const ledger = {
    openingBalance: 0,
    entries: [0.1, 0.2].map((amount, i) => ({
      id: String(i),
      date: today,
      project: 'A',
      description: 'Sale',
      type: 'income' as const,
      amount,
      reconciled: false,
    })),
  };
  assert.equal(cashTotals(ledger, '', '').balance, 0.3);
  assert.equal(
    isCashLedger({
      ...ledger,
      entries: [{ ...ledger.entries[0], date: '2026-02-31' }],
    }),
    false
  );
});
test('repeated and malformed navigation params have deterministic safe defaults', () => {
  assert.deepEqual(
    navigationFromParams({ region: ['US', 'EU'], tab: ['finance', 'mmo'] }),
    { region: 'US', tab: 'finance' }
  );
  assert.deepEqual(navigationFromParams({ region: {}, tab: null }), {
    region: 'US',
    tab: 'workspace',
  });
});
test('funding gap reflects cumulative losses and zero-month reserves release immediately', () => {
  const rows = buildTwelveMonthForecast({
    startOrders: 100,
    monthlyGrowthPct: 0,
    aov: 10,
    cogsPct: 50,
    fulfillPerOrder: 5,
    adsPct: 10,
    region: 'US',
    platformFeePct: 10,
    returnPct: 10,
    gatewayReservePct: 0,
    fixedOpexMonthly: 1000,
    dutyPct: 10,
    initialCash: 0,
  });
  assert.equal(rows.at(-1)!.fundingGap, 16200);
  assert.equal(Math.max(...rows.map((row) => row.workingCapitalNeeded)), 800);
  const zero = buildTwelveMonthForecast({
    startOrders: 0,
    monthlyGrowthPct: -100,
    aov: 50,
    cogsPct: 20,
    fulfillPerOrder: 5,
    adsPct: 10,
    region: 'US',
    platformFeePct: 10,
    returnPct: 0,
    gatewayReservePct: 10,
    fixedOpexMonthly: 100,
    dutyPct: 0,
    reserveMonths: 0,
  });
  assert.ok(zero.every((row) => row.reserveBalance === 0 && row.orders === 0));
});
test('FX rejects missing base, partial rates and future or invalid dates', () => {
  const rates = { EUR: 0.9, GBP: 0.8, CAD: 1.4, AUD: 1.5, VND: 25000 };
  assert.equal(parseProviderFx({ rates, date: today }), null);
  assert.equal(
    parseProviderFx({ rates, base: 'USD', date: '2099-01-01' }),
    null
  );
  assert.equal(parseProviderFx({ rates, base: 'USD', date: 'bad' }), null);
  assert.equal(
    parseProviderFx({ rates, base: 'USD', date: today })!.isLive,
    true
  );
});
