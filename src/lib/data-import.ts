import { BASE_SKUS, CATEGORIES } from '@/lib/market-data';
import { finiteNumber } from '@/lib/economics';
import type { ImportedAdsSummary, SkuItem } from '@/types/mmo';

type Row = Record<string, unknown>;
function normalizeRow(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Mỗi bản ghi phải là một đối tượng.');
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k.toLowerCase().trim(), v])
  );
}
function pick(row: Row, keys: string[], fallback: unknown = undefined) {
  return (
    keys
      .map((k) => row[k])
      .find((v) => v !== undefined && v !== null && v !== '') ?? fallback
  );
}
function number(row: Row, keys: string[], fallback = 0, allowNegative = false) {
  const value = pick(row, keys);
  if (value === undefined) return fallback;
  // CSV uses decimal dot and optional comma thousands. Ambiguous locale values are rejected.
  const text = String(value)
    .trim()
    .replace(/^(USD|\$)\s*/i, '');
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text))
    throw new Error(
      `Giá trị số không hợp lệ ở cột ${keys[0]}: ${String(value).slice(0, 40)}.`
    );
  const n = Number(text.replace(/,/g, ''));
  if (!Number.isFinite(n) || (!allowNegative && n < 0))
    throw new Error(`Cột ${keys[0]} phải là số hữu hạn không âm.`);
  return n;
}

export function normalizeImportRows(values: unknown): Row[] {
  if (!Array.isArray(values) || values.length > 10000)
    throw new Error('Chỉ nhận mảng dữ liệu, tối đa 10.000 bản ghi mỗi lần.');
  return values.map(normalizeRow);
}

export function importAds(
  rows: Row[],
  source: string
): ImportedAdsSummary | null {
  const keys = Object.keys(rows[0] ?? {});
  if (
    !keys.some((k) => ['spend', 'amount spent'].includes(k)) &&
    !(
      keys.includes('cost') &&
      keys.some((k) =>
        ['clicks', 'purchases', 'conversions', 'impressions'].includes(k)
      )
    )
  )
    return null;
  const sum = (aliases: string[]) =>
    rows.reduce((total, r) => total + number(r, aliases), 0);
  const spend = sum(['spend', 'amount spent', 'cost']);
  const clicks = keys.some((k) => ['clicks', 'link clicks'].includes(k))
    ? sum(['clicks', 'link clicks'])
    : undefined;
  const purchases = sum(['purchases', 'conversions', 'results']);
  const revenue = sum(['purchase value', 'conversion value', 'revenue']);
  const optional = (aliases: string[]) =>
    rows.some((r) => pick(r, aliases) !== undefined) ? sum(aliases) : undefined;
  const impressions = optional(['impressions']);
  const addToCart = optional(['add to cart', 'addtocart', 'adds to cart']);
  const checkouts = optional(['checkouts', 'checkout', 'initiated checkouts']);
  const availableMetrics = Object.entries({
    spend: ['spend', 'amount spent', 'cost'],
    purchases: ['purchases', 'conversions', 'results'],
    revenue: ['purchase value', 'conversion value', 'revenue'],
    clicks: ['clicks', 'link clicks'],
  })
    .filter(([, aliases]) => rows.some((r) => pick(r, aliases) !== undefined))
    .map(([name]) => name);
  const stages = [impressions, clicks, addToCart, checkouts, purchases].filter(
    (v) => v !== undefined
  );
  if (stages.some((v, i) => i > 0 && v > stages[i - 1]))
    throw new Error(
      'Phễu Ads không hợp lệ: bước sau lớn hơn bước trước. Kiểm tra cửa sổ attribution và định nghĩa sự kiện.'
    );
  return {
    source,
    rows: rows.length,
    spend,
    clicks,
    impressions,
    purchases,
    revenue,
    addToCart,
    checkouts,
    cpa: purchases > 0 ? spend / purchases : 0,
    roas: spend > 0 ? revenue / spend : 0,
    cpc: clicks > 0 ? spend / clicks : 0,
    importedAt: new Date().toISOString(),
    availableMetrics,
  };
}

export function importProducts(rows: Row[], source: string): SkuItem[] {
  const collectedAt = new Date().toISOString();
  return rows.map((r, index) => {
    const name = String(
      pick(r, ['product name', 'title', 'product', 'name', 'asin'], '')
    ).trim();
    if (!name || name.length > 300)
      throw new Error(
        `Bản ghi ${index + 1}: thiếu tên sản phẩm hoặc tên dài quá 300 ký tự.`
      );
    const price = number(
      r,
      ['price', 'activeprice_usd', 'retail price', 'avg price'],
      NaN
    );
    if (!(price > 0))
      throw new Error(`Bản ghi ${index + 1}: giá bán phải lớn hơn 0.`);
    const rawCategory = String(
      pick(r, ['category', 'niche'], 'Chưa phân loại')
    );
    const category =
      CATEGORIES.find(
        (c) =>
          c.id !== 'all' && c.id.toLowerCase() === rawCategory.toLowerCase()
      )?.id ?? rawCategory.slice(0, 100);
    const platforms = pick(r, ['platforms', 'platform'], []);
    const list = Array.isArray(platforms)
      ? platforms.map(String)
      : String(platforms)
          .split(';')
          .map((p) => p.trim())
          .filter(Boolean);
    const competition = String(pick(r, ['competition'], 'Trung bình'));
    const suppliedFields = Object.keys(r).filter(
      (k) => r[k] !== '' && r[k] !== null && r[k] !== undefined
    );
    const provenance = r.provenance as SkuItem['provenance'];
    // Import never promotes an uploaded assertion to externally verified data.
    const legacyBase = BASE_SKUS.some(
      (s) => String(s.id) === String(r.id) && s.name === name
    );
    const originalStatus = provenance?.status ?? String(r.data_status ?? '');
    const originalSimulated =
      legacyBase ||
      ['simulated', 'estimated', 'forecast', 'stale'].includes(originalStatus);
    const observedCosts = [
      ['cogs', 'cogs_usd', 'cost'],
      ['fulfill', 'shipping'],
      ['adspct'],
      ['returnest'],
      ['refpct'],
    ].filter((aliases) =>
      aliases.some((k) => suppliedFields.includes(k))
    ).length;
    return {
      id: `imp_${crypto.randomUUID()}`,
      name,
      category,
      price,
      priceRange: `$${price.toFixed(2)}`,
      cogs: number(r, ['cogs', 'cogs_usd', 'cost'], price * 0.24),
      fulfill: number(r, ['fulfill', 'shipping'], 4.8),
      adsPct: number(r, ['adspct'], 17),
      refPct: number(r, ['refpct'], 12),
      returnEst: number(r, ['returnest'], 5),
      dutyPct: number(r, ['dutypct'], 12),
      customsValue: number(
        r,
        ['customsvalue'],
        number(r, ['cogs', 'cogs_usd', 'cost'], price * 0.24)
      ),
      weightKg: number(r, ['weightkg', 'weight_kg'], 0.5),
      trendYoY: number(r, ['trendyoy', 'trendyoy_pct'], 0, true),
      competition: ['Thấp', 'Trung bình', 'Cao'].includes(competition)
        ? (competition as SkuItem['competition'])
        : 'Trung bình',
      cvrEst: number(r, ['cvrest'], 0),
      ltvMult: number(r, ['ltvmult', 'ltv_mult'], 1),
      platforms: list,
      source,
      isCustom: true,
      tag: originalSimulated ? 'MÔ PHỎNG / AI' : 'NHẬP TỆP',
      peakQuarters: [],
      peakMonths: [],
      demandByQ: { Q1: 50, Q2: 50, Q3: 50, Q4: 50 },
      keywords: [name.toLowerCase()],
      evidence: String(
        pick(
          r,
          ['evidence'],
          `Người dùng nhập từ ${source}; chưa đối chiếu độc lập.`
        )
      ),
      barrier: String(
        pick(
          r,
          ['barrier'],
          'Chưa kiểm tra IP, an toàn sản phẩm và nguồn hàng.'
        )
      ),
      angle: String(
        pick(r, ['angle'], 'Chưa kiểm chứng góc tiếp cận marketing.')
      ),
      provenance: {
        status: originalSimulated
          ? ['simulated', 'estimated', 'forecast', 'stale'].includes(
              originalStatus
            )
            ? (originalStatus as
                'simulated' | 'estimated' | 'forecast' | 'stale')
            : 'simulated'
          : 'manual',
        source,
        collectedAt,
        currency: 'USD',
        method:
          'Nhập tệp; thiếu chi phí dùng giả định mô phỏng. Điểm mùa vụ và cạnh tranh chưa được kiểm chứng.',
        confidence: originalSimulated
          ? Math.min(25, finiteNumber(provenance?.confidence, 15))
          : Math.min(60, 20 + observedCosts * 8),
        suppliedFields,
      },
    };
  });
}

export function mergeProducts(existing: SkuItem[], incoming: SkuItem[]) {
  const identity = (sku: SkuItem) =>
    `${sku.name.trim().toLowerCase()}|${[...sku.platforms].sort().join(';').toLowerCase()}`;
  const map = new Map(existing.map((sku) => [identity(sku), sku]));
  incoming.forEach((sku) => {
    const previous = map.get(identity(sku));
    map.set(identity(sku), previous ? { ...sku, id: previous.id } : sku);
  });
  return [...map.values()];
}

export function isSkuArray(value: unknown): value is SkuItem[] {
  return (
    Array.isArray(value) &&
    value.length <= 10000 &&
    value.every(
      (s) =>
        s &&
        typeof s === 'object' &&
        ['name', 'category', 'source', 'evidence', 'angle', 'barrier'].every(
          (k) => typeof s[k] === 'string'
        ) &&
        [
          'price',
          'cogs',
          'fulfill',
          'adsPct',
          'refPct',
          'returnEst',
          'weightKg',
          'trendYoY',
          'ltvMult',
        ].every((k) => Number.isFinite(s[k])) &&
        (typeof s.id === 'string' || typeof s.id === 'number') &&
        Array.isArray(s.platforms) &&
        s.platforms.every((p) => typeof p === 'string') &&
        Array.isArray(s.keywords) &&
        s.keywords.every((p) => typeof p === 'string') &&
        Array.isArray(s.peakMonths) &&
        Array.isArray(s.peakQuarters) &&
        s.demandByQ &&
        ['Q1', 'Q2', 'Q3', 'Q4'].every((q) => Number.isFinite(s.demandByQ[q]))
    )
  );
}
