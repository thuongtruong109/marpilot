import test from 'node:test';
import assert from 'node:assert/strict';
import { unitEconomics } from '../src/lib/economics';
import {
  getEffectiveSkuMetrics,
  buildTwelveMonthForecast,
  skusToCSV,
} from '../src/lib/calculations';
import { parseCSV, csvCell } from '../src/lib/csv';
import {
  importAds,
  importProducts,
  normalizeImportRows,
  mergeProducts,
  isSkuArray,
} from '../src/lib/data-import';
import { BASE_SKUS } from '../src/lib/market-data';
import {
  analyzeProduct,
  provenanceFor,
  evaluateRules,
  DEFAULT_RULES,
} from '../src/lib/intelligence';
import {
  cashTotals,
  affiliateEconomics,
  positionSize,
} from '../src/lib/finance';
import { validFxRates } from '../src/lib/fx-validation';
import { isResearch, publicSourceUrl } from '../src/lib/research';

const close = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 0.000001, `${actual} != ${expected}`);
const context = {
  region: 'US' as const,
  tier: null,
  timeMode: 'all' as const,
  quarter: 'Q4' as const,
  month: 12,
};
const sample = {
  ...BASE_SKUS[0],
  price: 100,
  cogs: 20,
  fulfill: 5,
  adsPct: 10,
  refPct: 10,
  returnEst: 0,
  dutyPct: 10,
};

test('customs duty uses declared customs value, not retail revenue', () => {
  const m = unitEconomics({
    price: 100,
    cogs: 20,
    customsValue: 30,
    shipping: 5,
    dutyPct: 10,
    platformPct: 10,
    returnPct: 0,
    adCost: 10,
  });
  close(m.duty, 3);
  close(m.profit, 52);
  close(m.breakEvenCpa, 62);
  close(m.breakEvenRoas!, 100 / 62);
});
test('zero cost and zero fee inputs remain zero; region is not a tax tariff', () => {
  const zero = {
    ...sample,
    cogs: 0,
    fulfill: 0,
    refPct: 0,
    returnEst: 0,
    adsPct: 0,
    dutyPct: 0,
  };
  for (const region of ['US', 'EU', 'UK', 'CA', 'AU'] as const) {
    const m = getEffectiveSkuMetrics(zero, region, null);
    close(m.profit, 100);
    close(m.totalCost, 0);
  }
});
test('zero tier inputs are preserved and impossible break-even is explicit', () => {
  const m = getEffectiveSkuMetrics(sample, 'US', {
    id: 'zero',
    label: 'Zero',
    price: 0,
    cogsPct: 0,
    fulfill: 0,
    adsPct: 0,
  });
  close(m.price, 0);
  close(m.fulfill, 0);
  close(m.adsPct, 0);
  assert.equal(
    unitEconomics({
      price: 10,
      cogs: 20,
      shipping: 0,
      dutyPct: 0,
      platformPct: 0,
      returnPct: 0,
      adCost: 0,
    }).breakEvenRoas,
    null
  );
});
test('CSV supports BOM, CRLF, escaped quotes and multiline fields', () => {
  assert.deepEqual(
    parseCSV('\uFEFFName,Note\r\n"Tea, set","A ""quote""\nand line"\r\n'),
    [{ name: 'Tea, set', note: 'A "quote"\nand line' }]
  );
  assert.throws(() => parseCSV('name,price\n"unclosed,12'));
  assert.throws(() => parseCSV('name,name\nOne,Two'));
  assert.throws(() => parseCSV('name,price\nOne,12,extra'));
  assert.throws(() => parseCSV('name,price\n"One"extra,12'));
  assert.equal(
    parseCSV('name,note\nTea,"  preserved  "')[0].note,
    '  preserved  '
  );
});
test('spreadsheet exports neutralize formulas but preserve numeric negatives', () => {
  assert.equal(csvCell('=HYPERLINK("url")'), '"\'=HYPERLINK(""url"")"');
  assert.equal(csvCell(-20), '"-20"');
});
test('product import preserves supplied zero costs and rejects invalid numbers', () => {
  const [sku] = importProducts(
    normalizeImportRows([
      {
        Name: 'Tea',
        Price: '49.99',
        COGS: 0,
        fulfill: 0,
        refPct: 0,
        adsPct: 0,
        returnEst: 0,
      },
    ]),
    'report.json'
  );
  assert.equal(sku.cogs, 0);
  assert.equal(sku.fulfill, 0);
  assert.equal(sku.refPct, 0);
  assert.equal(sku.provenance?.status, 'manual');
  assert.ok(isSkuArray([sku]));
  assert.throws(() =>
    importProducts(
      normalizeImportRows([{ name: 'Bad', price: '-12' }]),
      'bad.csv'
    )
  );
  assert.throws(() =>
    importProducts(
      normalizeImportRows([{ name: 'Bad', price: '12,50' }]),
      'bad.csv'
    )
  );
  assert.throws(() => normalizeImportRows([null]));
});
test('repeat import updates product and keeps watchlist identity', () => {
  const rows = normalizeImportRows([
    { name: 'Tea', price: 50, platforms: 'Shopify' },
  ]);
  const first = importProducts(rows, 'one.csv');
  const merged = mergeProducts(first, importProducts(rows, 'two.csv'));
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, first[0].id);
});
test('simulated CSV data does not become trusted when re-imported', () => {
  const csv = skusToCSV([BASE_SKUS[0]], 'US', 'all', 'Q4', 12, null);
  const [sku] = importProducts(
    normalizeImportRows(parseCSV(csv)),
    'export.csv'
  );
  assert.equal(sku.provenance?.status, 'simulated');
  assert.ok(sku.provenance!.confidence <= 25);
  close(sku.cogs, BASE_SKUS[0].cogs);
  const declared = { ...sample, customsValue: 35 };
  const [restored] = importProducts(
    normalizeImportRows(
      parseCSV(skusToCSV([declared], 'US', 'all', 'Q4', 12, null))
    ),
    'declared.csv'
  );
  close(restored.customsValue!, 35);
  close(
    getEffectiveSkuMetrics(restored, 'US', null).profit,
    getEffectiveSkuMetrics(declared, 'US', null).profit
  );
});
test('Ads import derives weighted totals and does not invent missing events', () => {
  const data = importAds(
    normalizeImportRows([
      { spend: 100, purchases: 5, revenue: 300 },
      { spend: 50, purchases: 1, revenue: 50 },
    ]),
    'ads.csv'
  )!;
  close(data.cpa, 25);
  close(data.roas, 350 / 150);
  assert.equal(data.clicks, undefined);
  assert.equal(data.addToCart, undefined);
  assert.equal(
    importAds(
      normalizeImportRows([{ name: 'Tea', price: 50, cost: 12 }]),
      'products.csv'
    ),
    null
  );
  const missing = importAds(normalizeImportRows([{ spend: 20 }]), 'spend.csv')!;
  assert.equal(missing.availableMetrics!.includes('revenue'), false);
  assert.equal(missing.availableMetrics!.includes('purchases'), false);
});
test('Ads funnel rejects inconsistent sequential counts and negative spend', () => {
  assert.throws(() =>
    importAds(
      normalizeImportRows([
        { spend: 5, clicks: 2, purchases: 3, funnel_mode: 'cohort' },
      ]),
      'ads.csv'
    )
  );
  assert.throws(() =>
    importAds(
      normalizeImportRows([{ spend: -5, clicks: 2, purchases: 1 }]),
      'ads.csv'
    )
  );
});
test('opportunity score cannot override a safety block', () => {
  const result = analyzeProduct(sample, context, {
    stage: 0,
    safety: 'blocked',
    note: 'IP conflict',
    updatedAt: '',
  });
  assert.equal(result.blocked, true);
  assert.equal(result.eligible, false);
  assert.equal(result.decision, 'Tạm chặn');
});
test('simulated data stays under review even after a manual safety check', () => {
  const result = analyzeProduct(sample, context, {
    stage: 0,
    safety: 'clear',
    note: 'checked',
    updatedAt: '',
  });
  assert.equal(result.eligible, false);
  assert.equal(result.provenance.status, 'simulated');
  assert.ok(result.coverage < 100);
});
test('stale data loses freshness and cannot retain high confidence', () => {
  const p = provenanceFor({
    ...sample,
    provenance: {
      status: 'manual',
      source: 'file',
      currency: 'USD',
      confidence: 90,
      method: 'import',
      suppliedFields: [],
      collectedAt: '2020-01-01T00:00:00Z',
    },
  });
  assert.equal(p.status, 'stale');
  assert.equal(p.confidence, 30);
});
test('forecast separates duty cost, profit and delayed reserve releases', () => {
  const rows = buildTwelveMonthForecast({
    startOrders: 10,
    monthlyGrowthPct: 0,
    aov: 100,
    cogsPct: 20,
    fulfillPerOrder: 5,
    adsPct: 10,
    region: 'EU',
    platformFeePct: 10,
    returnPct: 0,
    gatewayReservePct: 10,
    fixedOpexMonthly: 50,
    dutyPct: 10,
  });
  close(rows[0].operatingProfit, 480);
  close(rows[0].netCashflow, 380);
  close(rows[3].netCashflow, 480);
  close(rows[11].cumulativeCashflow, 480 * 12 - 300);
});
test('cash ledger filters flows without changing total balance', () => {
  const result = cashTotals(
    {
      openingBalance: 100,
      entries: [
        {
          id: '1',
          date: '2026-01-01',
          project: 'A',
          type: 'income',
          amount: 200,
          description: 'Sale',
          reconciled: false,
        },
        {
          id: '2',
          date: '2026-02-01',
          project: 'B',
          type: 'expense',
          amount: 40,
          description: 'Ads',
          reconciled: true,
        },
      ],
    },
    '2026-02',
    'B'
  );
  close(result.balance, 260);
  close(result.net, -40);
  assert.equal(result.entries.length, 1);
});
test('affiliate break-even and risk sizing include actual fees', () => {
  const affiliate = affiliateEconomics(10000, 0.2, 2, 20);
  close(affiliate.profit, 2000);
  close(affiliate.breakEvenCpc, 0.4);
  const risk = positionSize(10000, 1, 100, 95, 0.1)!;
  close(risk.maxLoss, 100);
  assert.ok(risk.notional <= 10000);
  assert.equal(positionSize(10000, 1, 100, 100, 0.1), null);
  const capped = positionSize(100, 100, 100, 99.9, 0.1)!;
  assert.ok(capped.notional * 1.001 <= 100.00001);
});
test('rules run against the selected data without fabricating results', () => {
  assert.equal(evaluateRules(DEFAULT_RULES, []).length, 0);
  assert.ok(
    evaluateRules(DEFAULT_RULES, [
      { sku: sample, analysis: analyzeProduct(sample, context) },
    ]).some((r) => r.rule === 'Cần bổ sung bằng chứng')
  );
});
test('FX rejects partial, negative and nonfinite data', () => {
  assert.equal(validFxRates({ EUR: 0.9 }), false);
  assert.equal(
    validFxRates({ EUR: 0.9, GBP: 0.8, CAD: 1.4, AUD: 1.5, VND: 25000 }),
    true
  );
  assert.equal(
    validFxRates({ EUR: 0.9, GBP: 0.8, CAD: -1, AUD: 1.5, VND: 25000 }),
    false
  );
});
test('research source links reject executable URLs and credentials', () => {
  assert.equal(publicSourceUrl('javascript:alert(1)'), null);
  assert.equal(publicSourceUrl('https://user:secret@example.com'), null);
  assert.equal(
    publicSourceUrl('https://example.com/product'),
    'https://example.com/product'
  );
  assert.ok(
    isResearch([
      {
        id: 'q1',
        skuId: '1',
        region: 'US',
        kind: 'supplier',
        name: 'Quote',
        url: '',
        price: 0,
        shipping: 0,
        note: '',
        collectedAt: '2026-12-06',
      },
    ])
  );
});
