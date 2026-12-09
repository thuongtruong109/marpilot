import { AppError } from '@/shared/errors/error-codes';
import type { SkuItem } from '@/types/mmo';
import { isSupportedCurrency, type SupportedCurrency } from '@/domain/accounting/money';

export const SHOPIFY_API_VERSION = '2025-01';
export const SHOPIFY_DEFAULT_SCOPES = [
  'read_products',
  'read_orders',
  'read_inventory',
  'read_shopify_payments_payouts',
];

/**
 * Strictly validates Shopify store domain to prevent SSRF (must be `<subdomain>.myshopify.com`).
 */
export function normalizeShopifyDomain(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]\.myshopify\.com$/.test(cleaned)) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message:
        'Tên miền Shopify phải có dạng ten-cua-hang.myshopify.com (chỉ chữ thường, số và dấu gạch ngang).',
    });
  }
  return cleaned;
}

export function buildShopifyOAuthUrl(input: {
  shopDomain: string;
  clientId: string;
  redirectUri: string;
  state: string;
  scopes?: string[];
}): string {
  const shop = normalizeShopifyDomain(input.shopDomain);
  const params = new URLSearchParams({
    client_id: input.clientId,
    scope: (input.scopes ?? SHOPIFY_DEFAULT_SCOPES).join(','),
    redirect_uri: input.redirectUri,
    state: input.state,
  });
  return `https://${shop}/admin/oauth/authorize?${params.toString()}`;
}

export async function exchangeShopifyOAuthCode(
  input: {
    shopDomain: string;
    clientId: string;
    clientSecret: string;
    code: string;
  },
  fetcher: typeof fetch = fetch
): Promise<{ accessToken: string; scopes: string[] }> {
  const shop = normalizeShopifyDomain(input.shopDomain);
  const res = await fetcher(`https://${shop}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      client_id: input.clientId,
      client_secret: input.clientSecret,
      code: input.code,
    }),
    signal: AbortSignal.timeout(12000),
  });
  const json = (await res.json()) as {
    access_token?: string;
    scope?: string;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new AppError({
      code: 'INVALID_PROVIDER_RESPONSE',
      message: `Shopify OAuth thất bại: ${json.error_description ?? `HTTP ${res.status}`}`,
      status: 502,
    });
  }
  return {
    accessToken: json.access_token,
    scopes: (json.scope ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

async function shopifyGraphql<T>(
  shopDomain: string,
  accessToken: string,
  query: string,
  variables: Record<string, unknown> = {},
  fetcher: typeof fetch = fetch
): Promise<T> {
  const shop = normalizeShopifyDomain(shopDomain);
  const res = await fetcher(
    `https://${shop}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': accessToken,
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(15000),
    }
  );
  if (res.status === 401 || res.status === 403) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Token Shopify không hợp lệ hoặc thiếu quyền (scope).',
      status: 401,
    });
  }
  if (res.status === 429) {
    throw new AppError({
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Shopify Admin API đạt giới hạn tốc độ (429). Hãy thử lại sau.',
      status: 429,
    });
  }
  const json = (await res.json()) as {
    data?: T;
    errors?: Array<{ message: string }>;
  };
  if (!res.ok || (json.errors && json.errors.length > 0) || !json.data) {
    throw new AppError({
      code: 'INVALID_PROVIDER_RESPONSE',
      message: `Shopify GraphQL lỗi: ${json.errors?.[0]?.message ?? `HTTP ${res.status}`}`,
      status: 502,
    });
  }
  return json.data;
}

export async function testShopifyConnection(
  shopDomain: string,
  accessToken: string,
  fetcher: typeof fetch = fetch
): Promise<{
  shopId: string;
  shopName: string;
  currencyCode: string;
  primaryDomain: string;
}> {
  const data = await shopifyGraphql<{
    shop: {
      id: string;
      name: string;
      currencyCode: string;
      primaryDomain: { host: string };
    };
  }>(
    shopDomain,
    accessToken,
    `query MarPilotShopInfo {
      shop { id name currencyCode primaryDomain { host } }
    }`,
    {},
    fetcher
  );
  return {
    shopId: data.shop.id,
    shopName: data.shop.name,
    currencyCode: data.shop.currencyCode,
    primaryDomain: data.shop.primaryDomain?.host ?? shopDomain,
  };
}

export async function fetchShopifyProducts(
  shopDomain: string,
  accessToken: string,
  cursor?: string | null,
  fetcher: typeof fetch = fetch
): Promise<{
  skus: SkuItem[];
  nextCursor: string | null;
  hasNextPage: boolean;
}> {
  const data = await shopifyGraphql<{
    products: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: Array<{
        node: {
          id: string;
          title: string;
          productType: string;
          status: string;
          variants: {
            edges: Array<{
              node: {
                id: string;
                sku: string | null;
                price: string;
                inventoryItem?: {
                  unitCost?: { amount: string; currencyCode: string } | null;
                  measurement?: { weight?: { value: number; unit: string } | null } | null;
                } | null;
              };
            }>;
          };
        };
      }>;
    };
  }>(
    shopDomain,
    accessToken,
    `query MarPilotProducts($cursor: String) {
      products(first: 50, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        edges {
          node {
            id title productType status
            variants(first: 5) {
              edges {
                node {
                  id sku price
                  inventoryItem {
                    unitCost { amount currencyCode }
                    measurement { weight { value unit } }
                  }
                }
              }
            }
          }
        }
      }
    }`,
    { cursor: cursor || null },
    fetcher
  );

  const nowIso = new Date().toISOString();
  const skus: SkuItem[] = [];
  for (const edge of data.products.edges) {
    const prod = edge.node;
    const firstVar = prod.variants.edges[0]?.node;
    if (!firstVar) continue;
    const price = Number(firstVar.price);
    if (!Number.isFinite(price) || price <= 0) continue;

    const unitCostRaw = firstVar.inventoryItem?.unitCost?.amount;
    const hasRealCogs =
      unitCostRaw !== undefined &&
      unitCostRaw !== null &&
      Number.isFinite(Number(unitCostRaw)) &&
      Number(unitCostRaw) >= 0;
    const cogs = hasRealCogs ? Number(unitCostRaw) : Number((price * 0.25).toFixed(2));

    const weightNode = firstVar.inventoryItem?.measurement?.weight;
    let weightKg = 0.5;
    if (weightNode && Number.isFinite(weightNode.value) && weightNode.value > 0) {
      if (weightNode.unit === 'GRAMS') weightKg = weightNode.value / 1000;
      else if (weightNode.unit === 'POUNDS') weightKg = weightNode.value * 0.453592;
      else if (weightNode.unit === 'OUNCES') weightKg = weightNode.value * 0.0283495;
      else weightKg = weightNode.value;
    }

    const externalId = firstVar.sku?.trim() || firstVar.id;
    skus.push({
      id: `shp_${externalId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}`,
      externalId,
      name: prod.title.slice(0, 280),
      category: (prod.productType || 'Shopify Catalog').slice(0, 100),
      price,
      priceRange: `$${price.toFixed(2)}`,
      cogs,
      fulfill: 4.8,
      adsPct: 16,
      refPct: 2.9,
      returnEst: 4,
      dutyPct: 0,
      customsValue: cogs,
      weightKg: Number(weightKg.toFixed(3)),
      trendYoY: 0,
      competition: 'Trung bình',
      cvrEst: 0,
      ltvMult: 1,
      platforms: ['Shopify'],
      source: `Shopify (${shopDomain})`,
      isCustom: true,
      tag: 'SHOPIFY LIVE',
      peakQuarters: [],
      peakMonths: [],
      demandByQ: { Q1: 50, Q2: 50, Q3: 50, Q4: 50 },
      keywords: [prod.title.toLowerCase()],
      evidence: `Đồng bộ trực tiếp từ Shopify Admin API (${shopDomain}).`,
      barrier: 'Phí giao dịch cổng thanh toán và chi phí vận chuyển thực tế phụ thuộc cấu hình store.',
      angle: 'Dữ liệu sản phẩm thật từ Shopify Store.',
      provenance: {
        status: 'observed',
        source: `Shopify Admin API (${shopDomain})`,
        importedFrom: shopDomain,
        importedAt: nowIso,
        observedAt: nowIso,
        currency: 'USD',
        suppliedFields: hasRealCogs ? ['price', 'cogs', 'weightKg'] : ['price', 'weightKg'],
        fieldOrigins: {
          cogs: hasRealCogs ? 'manual' : 'assumed',
          fulfill: 'assumed',
          adsPct: 'assumed',
          refPct: 'assumed',
          returnEst: 'assumed',
        },
        completeness: hasRealCogs ? 40 : 20,
        confidence: hasRealCogs ? 75 : 55,
        method: `Đồng bộ trực tiếp Shopify GraphQL ${SHOPIFY_API_VERSION}.`,
      },
    });
  }

  return {
    skus,
    nextCursor: data.products.pageInfo.endCursor,
    hasNextPage: data.products.pageInfo.hasNextPage,
  };
}

export interface NormalizedPayoutRecord {
  externalId: string;
  date: string;
  amount: number;
  currency: SupportedCurrency;
  status: string;
  summary: string;
}

export async function fetchShopifyPayouts(
  shopDomain: string,
  accessToken: string,
  cursor?: string | null,
  fetcher: typeof fetch = fetch
): Promise<{
  payouts: NormalizedPayoutRecord[];
  nextCursor: string | null;
  hasNextPage: boolean;
}> {
  const data = await shopifyGraphql<{
    shopifyPaymentsAccount: {
      payouts: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        edges: Array<{
          node: {
            id: string;
            issuedAt: string;
            status: string;
            net: { amount: string; currencyCode: string };
          };
        }>;
      };
    } | null;
  }>(
    shopDomain,
    accessToken,
    `query MarPilotPayouts($cursor: String) {
      shopifyPaymentsAccount {
        payouts(first: 50, after: $cursor) {
          pageInfo { hasNextPage endCursor }
          edges {
            node {
              id issuedAt status
              net { amount currencyCode }
            }
          }
        }
      }
    }`,
    { cursor: cursor || null },
    fetcher
  );

  const edges = data.shopifyPaymentsAccount?.payouts.edges ?? [];
  const payouts: NormalizedPayoutRecord[] = [];
  for (const edge of edges) {
    const p = edge.node;
    const amount = Number(p.net.amount);
    const cur = p.net.currencyCode.toUpperCase();
    if (!Number.isFinite(amount) || amount <= 0 || !isSupportedCurrency(cur)) {
      continue;
    }
    payouts.push({
      externalId: p.id,
      date: p.issuedAt.slice(0, 10),
      amount,
      currency: cur,
      status: p.status,
      summary: `Shopify Payout ${p.id.split('/').pop()} (${p.status})`,
    });
  }

  return {
    payouts,
    nextCursor: data.shopifyPaymentsAccount?.payouts.pageInfo.endCursor ?? null,
    hasNextPage: data.shopifyPaymentsAccount?.payouts.pageInfo.hasNextPage ?? false,
  };
}
