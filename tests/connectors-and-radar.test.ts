import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

process.env.MARPILOT_DB_PATH = ':memory:';

import {
  getAppliedSchemaVersion,
  resetBusinessDbForTests,
} from '../src/server/db/sqlite-store';
import { registerOrganizationOwner } from '../src/server/auth/rbac';
import {
  getBusinessWorkspace,
  listBusinessTransactions,
} from '../src/server/services/workspace-service';
import {
  createSignedOAuthState,
  decryptConnectorSecret,
  encryptConnectorSecret,
  signTikTokShopRequest,
  verifyMetaWebhookHmac,
  verifyShopifyWebhookHmac,
  verifySignedOAuthState,
} from '../src/server/connectors/crypto';
import {
  buildShopifyOAuthUrl,
  normalizeShopifyDomain,
} from '../src/server/connectors/providers/shopify';
import {
  completeConnectorOAuth,
  connectWithApiToken,
  disconnectConnector,
  listWorkspaceConnectors,
  processProviderWebhook,
  startConnectorOAuth,
  syncConnectorResource,
} from '../src/server/connectors/connector-service';
import {
  CHANNEL_POLICY_GUARDRAILS,
  computeRadarQuickScenario,
  normalizeProductUrl,
} from '../src/domain/research/product-radar';
import { AppError } from '../src/shared/errors/error-codes';

function setupWorkspace(tag: string) {
  resetBusinessDbForTests(':memory:');
  return registerOrganizationOwner({
    email: `owner-${tag}@example.com`,
    password: 'owner-password-1234',
    displayName: 'Owner',
    organizationName: `Org ${tag}`,
    requestId: `req_${tag}`,
  });
}

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('Migration v3 installs connector tables cleanly', () => {
  resetBusinessDbForTests(':memory:');
  assert.ok(getAppliedSchemaVersion() >= 3);
});

test('AES-256-GCM token encryption round-trips and detects tampering', () => {
  const testEnv = {
    NODE_ENV: 'production',
    CONNECTOR_ENCRYPTION_KEY: 'a'.repeat(64),
  } as unknown as NodeJS.ProcessEnv;

  const encrypted = encryptConnectorSecret('shpat_live_secret_token_123', testEnv);
  assert.notEqual(encrypted.ciphertext, 'shpat_live_secret_token_123');
  assert.equal(
    decryptConnectorSecret(encrypted, testEnv),
    'shpat_live_secret_token_123'
  );

  // Tampering with auth tag fails decryption
  assert.throws(() =>
    decryptConnectorSecret(
      { ...encrypted, tag: Buffer.alloc(16, 1).toString('base64') },
      testEnv
    )
  );

  // Missing encryption key in production fails closed (503)
  assert.throws(
    () =>
      encryptConnectorSecret('secret', {
        NODE_ENV: 'production',
      } as unknown as NodeJS.ProcessEnv),
    (err: unknown) => err instanceof AppError && err.status === 503
  );
});

test('OAuth state signing rejects tampering and expiry', () => {
  const now = Date.now();
  const state = createSignedOAuthState(
    {
      provider: 'shopify_admin',
      organizationId: 'org_1',
      workspaceId: 'ws_1',
      userId: 'usr_1',
      shopDomain: 'demo-shop.myshopify.com',
    },
    now
  );
  const parsed = verifySignedOAuthState(state, now + 1000);
  assert.equal(parsed.shopDomain, 'demo-shop.myshopify.com');

  // Tampered signature rejected
  assert.throws(
    () => verifySignedOAuthState(`${state.slice(0, -2)}xx`, now + 1000),
    (err: unknown) => err instanceof AppError && err.status === 403
  );

  // Expired state rejected (>10 min)
  assert.throws(
    () => verifySignedOAuthState(state, now + 11 * 60 * 1000),
    (err: unknown) => err instanceof AppError && err.status === 400
  );
});

test('Shopify domain SSRF validation, OAuth flow, Product sync, and idempotent Payout reconciliation', async () => {
  const { actor, defaultWorkspaceId } = setupWorkspace('shopify');

  // SSRF / invalid domain rejected
  assert.throws(() => normalizeShopifyDomain('169.254.169.254'));
  assert.throws(() => normalizeShopifyDomain('evil.com/foo'));
  assert.equal(
    normalizeShopifyDomain('https://My-Demo-Store.myshopify.com/admin'),
    'my-demo-store.myshopify.com'
  );

  const oauthUrl = buildShopifyOAuthUrl({
    shopDomain: 'my-demo-store.myshopify.com',
    clientId: 'shp_client_123',
    redirectUri: 'https://app.example.com/api/v1/connectors/oauth/shopify_admin/callback',
    state: 'signed_state_xyz',
  });
  assert.ok(oauthUrl.startsWith('https://my-demo-store.myshopify.com/admin/oauth/authorize?'));

  // Mock fetch for Shopify GraphQL (shop info, products, payouts)
  const shopifyFetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { query?: string };
    if (body.query?.includes('MarPilotShopInfo')) {
      return mockJsonResponse({
        data: {
          shop: {
            id: 'gid://shopify/Shop/1001',
            name: 'Demo Brand US',
            currencyCode: 'USD',
            primaryDomain: { host: 'demobrand.com' },
          },
        },
      });
    }
    if (body.query?.includes('MarPilotProducts')) {
      return mockJsonResponse({
        data: {
          products: {
            pageInfo: { hasNextPage: false, endCursor: 'cur_prod_1' },
            edges: [
              {
                node: {
                  id: 'gid://shopify/Product/1',
                  title: 'Ceramic Pour-Over Dripper',
                  productType: 'Kitchen',
                  status: 'ACTIVE',
                  variants: {
                    edges: [
                      {
                        node: {
                          id: 'gid://shopify/ProductVariant/11',
                          sku: 'COF-DRIP-01',
                          price: '39.99',
                          inventoryItem: {
                            unitCost: { amount: '9.50', currencyCode: 'USD' },
                            measurement: { weight: { value: 450, unit: 'GRAMS' } },
                          },
                        },
                      },
                    ],
                  },
                },
              },
            ],
          },
        },
      });
    }
    if (body.query?.includes('MarPilotPayouts')) {
      return mockJsonResponse({
        data: {
          shopifyPaymentsAccount: {
            payouts: {
              pageInfo: { hasNextPage: false, endCursor: 'cur_pay_1' },
              edges: [
                {
                  node: {
                    id: 'gid://shopify/ShopifyPaymentsPayout/9001',
                    issuedAt: '2026-12-05T10:00:00Z',
                    status: 'PAID',
                    net: { amount: '1240.50', currencyCode: 'USD' },
                  },
                },
              ],
            },
          },
        },
      });
    }
    return mockJsonResponse({ error: 'unexpected' }, 400);
  }) as typeof fetch;

  // Connect via Custom App Admin Token
  const conn = await connectWithApiToken(
    actor,
    {
      workspaceId: defaultWorkspaceId,
      provider: 'shopify_admin',
      shopDomain: 'my-demo-store.myshopify.com',
      accessToken: 'shpat_live_test_token_123456',
    },
    'req_con_1',
    shopifyFetcher
  );
  assert.equal(conn.accountName, 'Demo Brand US');
  assert.equal(conn.status, 'active');

  // Sync Products -> merges into workspace customSkus with real COGS & provenance 'observed'
  const prodSync = await syncConnectorResource(
    actor,
    { connectionId: conn.id, resource: 'products' },
    'req_sync_p',
    shopifyFetcher
  );
  assert.equal(prodSync.fetched, 1);
  assert.equal(prodSync.nextCursor, 'cur_prod_1');
  const ws = getBusinessWorkspace(actor, defaultWorkspaceId);
  const customSkus = ws.snapshot.customSkus as Array<{ externalId?: string; cogs: number; weightKg: number }>;
  assert.equal(customSkus.length, 1);
  assert.equal(customSkus[0].externalId, 'COF-DRIP-01');
  assert.equal(customSkus[0].cogs, 9.5);
  assert.equal(customSkus[0].weightKg, 0.45);

  // Sync Payouts twice -> idempotent! Second sync inserts 0 duplicates
  const pay1 = await syncConnectorResource(
    actor,
    { connectionId: conn.id, resource: 'payouts' },
    'req_sync_pay1',
    shopifyFetcher
  );
  assert.equal(pay1.upserted, 1);
  const pay2 = await syncConnectorResource(
    actor,
    { connectionId: conn.id, resource: 'payouts' },
    'req_sync_pay2',
    shopifyFetcher
  );
  assert.equal(pay2.upserted, 0);
  const txs = listBusinessTransactions(actor, defaultWorkspaceId);
  assert.equal(txs.length, 1);
  assert.equal(txs[0].amountUsdCents, 124050);

  // Webhook HMAC verification + deduplication + app/uninstalled auto-revoke
  const rawBody = JSON.stringify({ id: 1001, domain: 'my-demo-store.myshopify.com' });
  const secret = 'shopify_webhook_secret_xyz';
  const validHmac = createHmac('sha256', secret).update(rawBody).digest('base64');
  assert.equal(verifyShopifyWebhookHmac(rawBody, validHmac, secret), true);
  assert.equal(verifyShopifyWebhookHmac(rawBody, 'invalid_hmac', secret), false);

  const wh1 = processProviderWebhook(
    {
      provider: 'shopify_admin',
      rawBody,
      signatureHeader: validHmac,
      externalEventId: 'evt_shopify_1',
      topic: 'app/uninstalled',
      shopDomain: 'my-demo-store.myshopify.com',
    },
    { SHOPIFY_WEBHOOK_SECRET: secret } as unknown as NodeJS.ProcessEnv
  );
  assert.equal(wh1.accepted, true);
  assert.equal(wh1.duplicate, false);

  // Duplicate webhook event ignored
  const wh2 = processProviderWebhook(
    {
      provider: 'shopify_admin',
      rawBody,
      signatureHeader: validHmac,
      externalEventId: 'evt_shopify_1',
      topic: 'app/uninstalled',
      shopDomain: 'my-demo-store.myshopify.com',
    },
    { SHOPIFY_WEBHOOK_SECRET: secret } as unknown as NodeJS.ProcessEnv
  );
  assert.equal(wh2.duplicate, true);

  // Connection was auto-revoked by app/uninstalled webhook
  assert.equal(listWorkspaceConnectors(actor, defaultWorkspaceId).length, 0);
});

test('Meta Ads OAuth callback + daily campaign insights sync into ad_daily & adsSummary', async () => {
  const { actor, defaultWorkspaceId } = setupWorkspace('meta');
  const env = {
    META_APP_ID: 'meta_app_1',
    META_APP_SECRET: 'meta_secret_1',
  } as unknown as NodeJS.ProcessEnv;

  const { state } = startConnectorOAuth(
    actor,
    {
      workspaceId: defaultWorkspaceId,
      provider: 'meta_ads',
      appOrigin: 'https://app.example.com',
    },
    env
  );

  const metaFetcher = (async (url: string | URL | Request) => {
    const href = String(url);
    if (href.includes('/oauth/access_token')) {
      return mockJsonResponse({ access_token: 'EAAB_live_token', expires_in: 3600 });
    }
    if (href.includes('/me/adaccounts')) {
      return mockJsonResponse({
        data: [{ id: 'act_555', name: 'Main US Ad Account', currency: 'USD' }],
      });
    }
    if (href.includes('/insights')) {
      return mockJsonResponse({
        data: [
          {
            date_start: '2026-12-08',
            campaign_id: 'cmp_1',
            campaign_name: 'US_Cold_Broad',
            account_currency: 'USD',
            spend: '120.00',
            impressions: '15000',
            clicks: '400',
            actions: [{ action_type: 'purchase', value: '6' }],
            action_values: [{ action_type: 'purchase', value: '360.00' }],
          },
        ],
      });
    }
    return mockJsonResponse({}, 400);
  }) as typeof fetch;

  const completed = await completeConnectorOAuth(
    {
      provider: 'meta_ads',
      code: 'meta_code_abc',
      state,
      appOrigin: 'https://app.example.com',
      requestId: 'req_meta_cb',
    },
    metaFetcher,
    env
  );

  const syncRes = await syncConnectorResource(
    actor,
    {
      connectionId: completed.connectionId,
      resource: 'campaigns',
      sinceDate: '2026-12-01',
      untilDate: '2026-12-08',
    },
    'req_meta_sync',
    metaFetcher
  );
  assert.equal(syncRes.upserted, 1);

  const ws = getBusinessWorkspace(actor, defaultWorkspaceId);
  const ads = ws.snapshot.adsSummary as { spend: number; purchases: number; roas: number };
  assert.equal(ads.spend, 120);
  assert.equal(ads.purchases, 6);
  assert.equal(ads.roas, 3);

  // Meta webhook HMAC check & TikTok Shop request signing determinism
  const sig = `sha256=${createHmac('sha256', 'meta_secret_1').update('{"entry":[]}').digest('hex')}`;
  assert.equal(verifyMetaWebhookHmac('{"entry":[]}', sig, 'meta_secret_1'), true);

  const ttsSign = signTikTokShopRequest({
    appSecret: 'secret_tts',
    path: '/authorization/202309/shops',
    queryParams: { app_key: 'key1', timestamp: '1700000000' },
  });
  assert.equal(ttsSign.length, 64);

  const disc = disconnectConnector(actor, completed.connectionId, 'req_disc');
  assert.equal(disc.disconnected, true);
});

test('Product Radar normalizes long Amazon tracking URLs, computes CPA ceiling, and exposes policy guardrails', () => {
  const longAmazonUrl =
    'https://www.amazon.com/JMIERR-Stretchy-Moisture-Breathable-Athletic/dp/B0FDGDK8M8/ref=sr_1_3_sspa?_encoding=UTF8&dib=eyJ2IjoiMSJ9&pd_rd_r=62d716b4&qid=1796787039';
  const norm = normalizeProductUrl(longAmazonUrl);
  assert.equal(norm.platform, 'amazon');
  assert.equal(norm.productId, 'B0FDGDK8M8');
  assert.equal(norm.canonicalUrl, 'https://www.amazon.com/dp/B0FDGDK8M8');
  assert.equal(norm.inferredMarket, 'US');

  const ali = normalizeProductUrl(
    'https://www.aliexpress.com/item/1005003357321438.html?spm=a2g0o.productlist&pdp_npi=4'
  );
  assert.equal(ali.platform, 'aliexpress');
  assert.equal(ali.productId, '1005003357321438');
  assert.equal(
    ali.canonicalUrl,
    'https://www.aliexpress.com/item/1005003357321438.html'
  );

  const scenario = computeRadarQuickScenario({
    price: 49.99,
    cogs: 8,
    shipping: 5,
    platformFeePct: 12,
    dutyPct: 12,
    returnPct: 4,
    targetNetMarginPct: 20,
  });
  assert.equal(scenario.goNoGo, 'go');
  assert.ok(scenario.targetMaxCpaUsd > 15);
  assert.ok(scenario.breakEvenRoas !== null && scenario.breakEvenRoas < 2);
  assert.ok(CHANNEL_POLICY_GUARDRAILS.length >= 3);
});
