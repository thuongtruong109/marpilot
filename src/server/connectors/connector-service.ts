import { randomUUID } from 'node:crypto';
import { AppError } from '@/shared/errors/error-codes';
import { getBusinessDb, withImmediateTransaction } from '@/server/db/sqlite-store';
import { requirePermission, type AuthenticatedActor } from '@/server/auth/rbac';
import {
  createBusinessTransaction,
  getBusinessWorkspace,
} from '@/server/services/workspace-service';
import {
  createSignedOAuthState,
  decryptConnectorSecret,
  encryptConnectorSecret,
  sha256Hex,
  verifyMetaWebhookHmac,
  verifyShopifyWebhookHmac,
  verifySignedOAuthState,
} from '@/server/connectors/crypto';
import {
  buildShopifyOAuthUrl,
  exchangeShopifyOAuthCode,
  fetchShopifyPayouts,
  fetchShopifyProducts,
  normalizeShopifyDomain,
  testShopifyConnection,
} from '@/server/connectors/providers/shopify';
import {
  buildMetaOAuthUrl,
  exchangeMetaOAuthCode,
  fetchMetaDailyInsights,
  testMetaAdsConnection,
  type NormalizedAdDailyRow,
} from '@/server/connectors/providers/meta-ads';
import {
  buildTikTokAdsOAuthUrl,
  exchangeTikTokAdsOAuthCode,
  fetchTikTokAdsDailyReport,
} from '@/server/connectors/providers/tiktok-ads';
import {
  testAmazonSpApiConnection,
  testTikTokShopConnection,
} from '@/server/connectors/providers/marketplace-sp';
import { mergeProducts } from '@/lib/data-import';
import { convertToUsd, isSupportedCurrency, type SupportedCurrency } from '@/domain/accounting/money';
import { DEFAULT_FX_RATES } from '@/lib/market-data';
import type { ImportedAdsSummary, SkuItem } from '@/types/mmo';

export const CONNECTOR_PROVIDERS = [
  'shopify_admin',
  'meta_ads',
  'tiktok_ads',
  'tiktok_shop_partner',
  'amazon_sp_api',
] as const;

export type ConnectorProvider = (typeof CONNECTOR_PROVIDERS)[number];
export type ConnectorResource =
  | 'products'
  | 'orders'
  | 'inventory'
  | 'payouts'
  | 'campaigns';

export interface ConnectorConnectionView {
  id: string;
  workspaceId: string;
  provider: ConnectorProvider;
  authMode: 'oauth2' | 'api_token';
  accountExternalId: string;
  accountName: string;
  shopDomain: string | null;
  region: string | null;
  scopes: string[];
  status: 'active' | 'expired' | 'error' | 'revoked';
  lastSyncedAt: string | null;
  lastError: string | null;
  createdAt: string;
  cursors: Array<{
    resource: ConnectorResource;
    cursor: string | null;
    lastSuccessAt: string | null;
    lastError: string | null;
    recordsSynced: number;
  }>;
}

export function getConnectorEnvReadiness(env = process.env) {
  return {
    encryptionKeyConfigured: Boolean(
      env.CONNECTOR_ENCRYPTION_KEY?.trim() || env.NODE_ENV !== 'production'
    ),
    oauthApps: {
      shopify_admin: Boolean(
        env.SHOPIFY_CLIENT_ID?.trim() && env.SHOPIFY_CLIENT_SECRET?.trim()
      ),
      meta_ads: Boolean(
        env.META_APP_ID?.trim() && env.META_APP_SECRET?.trim()
      ),
      tiktok_ads: Boolean(
        env.TIKTOK_ADS_APP_ID?.trim() && env.TIKTOK_ADS_APP_SECRET?.trim()
      ),
      tiktok_shop_partner: Boolean(
        env.TIKTOK_SHOP_APP_KEY?.trim() && env.TIKTOK_SHOP_APP_SECRET?.trim()
      ),
      amazon_sp_api: Boolean(
        env.AMAZON_LWA_CLIENT_ID?.trim() && env.AMAZON_LWA_CLIENT_SECRET?.trim()
      ),
    },
  };
}

export function listWorkspaceConnectors(
  actor: AuthenticatedActor,
  workspaceId: string
): ConnectorConnectionView[] {
  requirePermission(actor, 'workspace:read');
  getBusinessWorkspace(actor, workspaceId);
  const db = getBusinessDb();
  const rows = db
    .prepare(
      `SELECT id, workspace_id, provider, auth_mode, account_external_id, account_name,
              shop_domain, region, scopes_json, status, last_synced_at, last_error, created_at
       FROM connector_connections
       WHERE organization_id = ? AND workspace_id = ? AND status != 'revoked'
       ORDER BY created_at DESC`
    )
    .all(actor.organizationId, workspaceId) as Array<{
    id: string;
    workspace_id: string;
    provider: ConnectorProvider;
    auth_mode: 'oauth2' | 'api_token';
    account_external_id: string;
    account_name: string;
    shop_domain: string | null;
    region: string | null;
    scopes_json: string;
    status: 'active' | 'expired' | 'error' | 'revoked';
    last_synced_at: string | null;
    last_error: string | null;
    created_at: string;
  }>;

  return rows.map((r) => {
    const cursors = db
      .prepare(
        `SELECT resource, cursor, last_success_at, last_error, records_synced
         FROM connector_sync_cursors
         WHERE connection_id = ?`
      )
      .all(r.id) as Array<{
      resource: ConnectorResource;
      cursor: string | null;
      last_success_at: string | null;
      last_error: string | null;
      records_synced: number;
    }>;

    return {
      id: r.id,
      workspaceId: r.workspace_id,
      provider: r.provider,
      authMode: r.auth_mode,
      accountExternalId: r.account_external_id,
      accountName: r.account_name,
      shopDomain: r.shop_domain,
      region: r.region,
      scopes: JSON.parse(r.scopes_json) as string[],
      status: r.status,
      lastSyncedAt: r.last_synced_at,
      lastError: r.last_error,
      createdAt: r.created_at,
      cursors: cursors.map((c) => ({
        resource: c.resource,
        cursor: c.cursor,
        lastSuccessAt: c.last_success_at,
        lastError: c.last_error,
        recordsSynced: c.records_synced,
      })),
    };
  });
}

export function startConnectorOAuth(
  actor: AuthenticatedActor,
  input: {
    workspaceId: string;
    provider: ConnectorProvider;
    shopDomain?: string;
    appOrigin: string;
  },
  env = process.env
): { authorizeUrl: string; state: string } {
  requirePermission(actor, 'workspace:manage');
  getBusinessWorkspace(actor, input.workspaceId);

  const redirectUri = `${input.appOrigin.replace(/\/$/, '')}/api/v1/connectors/oauth/${input.provider}/callback`;
  const shopDomain =
    input.provider === 'shopify_admin'
      ? normalizeShopifyDomain(input.shopDomain ?? '')
      : undefined;

  const state = createSignedOAuthState(
    {
      provider: input.provider,
      organizationId: actor.organizationId,
      workspaceId: input.workspaceId,
      userId: actor.userId,
      shopDomain,
    },
    Date.now(),
    env
  );

  if (input.provider === 'shopify_admin') {
    const clientId = env.SHOPIFY_CLIENT_ID?.trim();
    if (!clientId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message:
          'Thiếu SHOPIFY_CLIENT_ID trên máy chủ. Bạn có thể cấu hình OAuth App hoặc kết nối trực tiếp bằng Custom App Admin Token.',
      });
    }
    return {
      authorizeUrl: buildShopifyOAuthUrl({
        shopDomain: shopDomain!,
        clientId,
        redirectUri,
        state,
      }),
      state,
    };
  }

  if (input.provider === 'meta_ads') {
    const appId = env.META_APP_ID?.trim();
    if (!appId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message:
          'Thiếu META_APP_ID trên máy chủ. Bạn có thể cấu hình Meta App hoặc kết nối trực tiếp bằng System User Token.',
      });
    }
    return {
      authorizeUrl: buildMetaOAuthUrl({ appId, redirectUri, state }),
      state,
    };
  }

  if (input.provider === 'tiktok_ads') {
    const appId = env.TIKTOK_ADS_APP_ID?.trim();
    if (!appId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message:
          'Thiếu TIKTOK_ADS_APP_ID trên máy chủ. Bạn có thể cấu hình TikTok Marketing App hoặc dùng Access Token trực tiếp.',
      });
    }
    return {
      authorizeUrl: buildTikTokAdsOAuthUrl({ appId, redirectUri, state }),
      state,
    };
  }

  throw new AppError({
    code: 'VALIDATION_ERROR',
    message: `Nhà cung cấp "${input.provider}" hỗ trợ kết nối bằng API Token / Refresh Token trực tiếp.`,
  });
}

function upsertConnectionRecord(input: {
  organizationId: string;
  workspaceId: string;
  userId: string;
  actorEmail: string;
  actorRole: string;
  provider: ConnectorProvider;
  authMode: 'oauth2' | 'api_token';
  accountExternalId: string;
  accountName: string;
  shopDomain?: string | null;
  region?: string | null;
  scopes: string[];
  accessToken: string;
  refreshToken?: string | null;
  expiresAt?: string | null;
  requestId: string;
}): string {
  const db = getBusinessDb();
  const now = new Date().toISOString();
  const encAccess = encryptConnectorSecret(input.accessToken);
  const encRefresh = input.refreshToken
    ? encryptConnectorSecret(input.refreshToken)
    : null;

  return withImmediateTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT id FROM connector_connections
         WHERE organization_id = ? AND workspace_id = ? AND provider = ? AND account_external_id = ?`
      )
      .get(
        input.organizationId,
        input.workspaceId,
        input.provider,
        input.accountExternalId
      ) as { id: string } | undefined;

    const connId = existing?.id ?? `con_${randomUUID()}`;
    if (existing) {
      db.prepare(
        `UPDATE connector_connections
         SET auth_mode = ?, account_name = ?, shop_domain = ?, region = ?, scopes_json = ?,
             token_ciphertext = ?, token_iv = ?, token_tag = ?,
             refresh_ciphertext = ?, refresh_iv = ?, refresh_tag = ?,
             expires_at = ?, status = 'active', last_error = NULL, updated_at = ?
         WHERE id = ?`
      ).run(
        input.authMode,
        input.accountName,
        input.shopDomain ?? null,
        input.region ?? null,
        JSON.stringify(input.scopes),
        encAccess.ciphertext,
        encAccess.iv,
        encAccess.tag,
        encRefresh?.ciphertext ?? null,
        encRefresh?.iv ?? null,
        encRefresh?.tag ?? null,
        input.expiresAt ?? null,
        now,
        connId
      );
    } else {
      db.prepare(
        `INSERT INTO connector_connections
         (id, organization_id, workspace_id, provider, auth_mode, account_external_id, account_name,
          shop_domain, region, scopes_json, token_ciphertext, token_iv, token_tag,
          refresh_ciphertext, refresh_iv, refresh_tag, expires_at, status, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
      ).run(
        connId,
        input.organizationId,
        input.workspaceId,
        input.provider,
        input.authMode,
        input.accountExternalId,
        input.accountName,
        input.shopDomain ?? null,
        input.region ?? null,
        JSON.stringify(input.scopes),
        encAccess.ciphertext,
        encAccess.iv,
        encAccess.tag,
        encRefresh?.ciphertext ?? null,
        encRefresh?.iv ?? null,
        encRefresh?.tag ?? null,
        input.expiresAt ?? null,
        input.userId,
        now,
        now
      );
    }

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'connector.connected', 'connector', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      input.organizationId,
      input.workspaceId,
      input.userId,
      input.actorEmail,
      input.actorRole,
      connId,
      `Kết nối ${input.provider} (${input.accountName}) qua ${input.authMode}.`,
      input.requestId,
      now
    );

    return connId;
  });
}

export async function completeConnectorOAuth(
  input: {
    provider: ConnectorProvider;
    code: string;
    state: string;
    shop?: string;
    appOrigin: string;
    requestId: string;
  },
  fetcher: typeof fetch = fetch,
  env = process.env
): Promise<{ connectionId: string; workspaceId: string }> {
  const verified = verifySignedOAuthState(input.state, Date.now(), env);
  if (verified.provider !== input.provider) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Nhà cung cấp OAuth không khớp với tham số state.',
      status: 403,
    });
  }
  const redirectUri = `${input.appOrigin.replace(/\/$/, '')}/api/v1/connectors/oauth/${input.provider}/callback`;

  if (input.provider === 'shopify_admin') {
    const shopDomain = normalizeShopifyDomain(
      input.shop ?? verified.shopDomain ?? ''
    );
    const exchanged = await exchangeShopifyOAuthCode(
      {
        shopDomain,
        clientId: env.SHOPIFY_CLIENT_ID ?? '',
        clientSecret: env.SHOPIFY_CLIENT_SECRET ?? '',
        code: input.code,
      },
      fetcher
    );
    const info = await testShopifyConnection(
      shopDomain,
      exchanged.accessToken,
      fetcher
    );
    const connectionId = upsertConnectionRecord({
      organizationId: verified.organizationId,
      workspaceId: verified.workspaceId,
      userId: verified.userId,
      actorEmail: 'oauth-callback',
      actorRole: 'admin',
      provider: 'shopify_admin',
      authMode: 'oauth2',
      accountExternalId: info.shopId,
      accountName: info.shopName,
      shopDomain,
      scopes: exchanged.scopes,
      accessToken: exchanged.accessToken,
      requestId: input.requestId,
    });
    return { connectionId, workspaceId: verified.workspaceId };
  }

  if (input.provider === 'meta_ads') {
    const exchanged = await exchangeMetaOAuthCode(
      {
        appId: env.META_APP_ID ?? '',
        appSecret: env.META_APP_SECRET ?? '',
        redirectUri,
        code: input.code,
      },
      fetcher
    );
    const acct = await testMetaAdsConnection(
      exchanged.accessToken,
      undefined,
      fetcher
    );
    const connectionId = upsertConnectionRecord({
      organizationId: verified.organizationId,
      workspaceId: verified.workspaceId,
      userId: verified.userId,
      actorEmail: 'oauth-callback',
      actorRole: 'admin',
      provider: 'meta_ads',
      authMode: 'oauth2',
      accountExternalId: acct.accountId,
      accountName: acct.accountName,
      scopes: ['ads_read', 'read_insights'],
      accessToken: exchanged.accessToken,
      expiresAt: new Date(
        Date.now() + exchanged.expiresInSeconds * 1000
      ).toISOString(),
      requestId: input.requestId,
    });
    return { connectionId, workspaceId: verified.workspaceId };
  }

  if (input.provider === 'tiktok_ads') {
    const exchanged = await exchangeTikTokAdsOAuthCode(
      {
        appId: env.TIKTOK_ADS_APP_ID ?? '',
        secret: env.TIKTOK_ADS_APP_SECRET ?? '',
        authCode: input.code,
      },
      fetcher
    );
    const advId = exchanged.advertiserIds[0] ?? 'default';
    const connectionId = upsertConnectionRecord({
      organizationId: verified.organizationId,
      workspaceId: verified.workspaceId,
      userId: verified.userId,
      actorEmail: 'oauth-callback',
      actorRole: 'admin',
      provider: 'tiktok_ads',
      authMode: 'oauth2',
      accountExternalId: advId,
      accountName: `TikTok Ads (${advId})`,
      scopes: ['ad.read'],
      accessToken: exchanged.accessToken,
      requestId: input.requestId,
    });
    return { connectionId, workspaceId: verified.workspaceId };
  }

  throw new AppError({
    code: 'VALIDATION_ERROR',
    message: `OAuth callback chưa hỗ trợ nhà cung cấp ${input.provider}.`,
  });
}

export async function connectWithApiToken(
  actor: AuthenticatedActor,
  input: {
    workspaceId: string;
    provider: ConnectorProvider;
    accessToken: string;
    shopDomain?: string;
    accountExternalId?: string;
    accountName?: string;
    region?: string;
  },
  requestId: string,
  fetcher: typeof fetch = fetch,
  env = process.env
): Promise<ConnectorConnectionView> {
  requirePermission(actor, 'workspace:manage');
  getBusinessWorkspace(actor, input.workspaceId);

  const token = input.accessToken.trim();
  if (token.length < 10 || token.length > 4096) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'API Token không hợp lệ (cần tối thiểu 10 ký tự).',
    });
  }

  let accountExternalId = input.accountExternalId?.trim() || '';
  let accountName = input.accountName?.trim() || '';
  let shopDomain: string | null = null;
  let region: string | null = input.region?.trim() || null;

  if (input.provider === 'shopify_admin') {
    shopDomain = normalizeShopifyDomain(input.shopDomain ?? '');
    const info = await testShopifyConnection(shopDomain, token, fetcher);
    accountExternalId = info.shopId;
    accountName = info.shopName;
  } else if (input.provider === 'meta_ads') {
    const info = await testMetaAdsConnection(
      token,
      accountExternalId || undefined,
      fetcher
    );
    accountExternalId = info.accountId;
    accountName = info.accountName;
  } else if (input.provider === 'tiktok_ads') {
    if (!accountExternalId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Cần nhập Advertiser ID để kết nối TikTok Ads.',
      });
    }
    accountName = accountName || `TikTok Ads (${accountExternalId})`;
  } else if (input.provider === 'tiktok_shop_partner') {
    const appKey = env.TIKTOK_SHOP_APP_KEY?.trim() ?? '';
    const appSecret = env.TIKTOK_SHOP_APP_SECRET?.trim() ?? '';
    if (!appKey || !appSecret) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message:
          'Thiếu TIKTOK_SHOP_APP_KEY / TIKTOK_SHOP_APP_SECRET trên máy chủ để ký yêu cầu TikTok Shop API.',
      });
    }
    const info = await testTikTokShopConnection(
      { appKey, appSecret, accessToken: token },
      fetcher
    );
    accountExternalId = info.shopId;
    accountName = info.shopName;
    region = info.region;
  } else if (input.provider === 'amazon_sp_api') {
    const clientId = env.AMAZON_LWA_CLIENT_ID?.trim() ?? '';
    const clientSecret = env.AMAZON_LWA_CLIENT_SECRET?.trim() ?? '';
    if (!clientId || !clientSecret) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message:
          'Thiếu AMAZON_LWA_CLIENT_ID / AMAZON_LWA_CLIENT_SECRET trên máy chủ.',
      });
    }
    const spRegion =
      region === 'EU' || region === 'FE' ? region : 'NA';
    const info = await testAmazonSpApiConnection(
      { clientId, clientSecret, refreshToken: token, region: spRegion },
      fetcher
    );
    accountExternalId = accountExternalId || `amz_${spRegion}`;
    accountName =
      accountName || `Amazon Seller (${spRegion} · ${info.marketplaceCount} sàn)`;
    region = spRegion;
  }

  const connId = upsertConnectionRecord({
    organizationId: actor.organizationId,
    workspaceId: input.workspaceId,
    userId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    provider: input.provider,
    authMode: 'api_token',
    accountExternalId,
    accountName,
    shopDomain,
    region,
    scopes: [],
    accessToken: token,
    requestId,
  });

  return listWorkspaceConnectors(actor, input.workspaceId).find(
    (c) => c.id === connId
  )!;
}

function loadConnectionRow(actor: AuthenticatedActor, connectionId: string) {
  const db = getBusinessDb();
  const row = db
    .prepare(
      `SELECT id, organization_id, workspace_id, provider, account_external_id, account_name,
              shop_domain, region, token_ciphertext, token_iv, token_tag, status
       FROM connector_connections
       WHERE id = ? AND organization_id = ? AND status != 'revoked'`
    )
    .get(connectionId, actor.organizationId) as
    | {
        id: string;
        organization_id: string;
        workspace_id: string;
        provider: ConnectorProvider;
        account_external_id: string;
        account_name: string;
        shop_domain: string | null;
        region: string | null;
        token_ciphertext: string;
        token_iv: string;
        token_tag: string;
        status: string;
      }
    | undefined;

  if (!row) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Kết nối Connector không tồn tại hoặc đã bị thu hồi.',
      status: 404,
    });
  }
  const accessToken = decryptConnectorSecret({
    ciphertext: row.token_ciphertext,
    iv: row.token_iv,
    tag: row.token_tag,
  });
  return { ...row, accessToken };
}

function saveSyncCursor(
  connectionId: string,
  resource: ConnectorResource,
  cursor: string | null,
  recordsSynced: number,
  errorMsg: string | null = null
) {
  const db = getBusinessDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO connector_sync_cursors (connection_id, resource, cursor, last_success_at, last_error, records_synced, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(connection_id, resource) DO UPDATE SET
       cursor = COALESCE(excluded.cursor, connector_sync_cursors.cursor),
       last_success_at = CASE WHEN excluded.last_error IS NULL THEN excluded.last_success_at ELSE connector_sync_cursors.last_success_at END,
       last_error = excluded.last_error,
       records_synced = connector_sync_cursors.records_synced + excluded.records_synced,
       updated_at = excluded.updated_at`
  ).run(
    connectionId,
    resource,
    cursor,
    errorMsg ? null : now,
    errorMsg,
    recordsSynced,
    now
  );
  db.prepare(
    `UPDATE connector_connections
     SET last_synced_at = CASE WHEN ? IS NULL THEN ? ELSE last_synced_at END,
         last_error = ?,
         status = CASE WHEN ? IS NULL THEN 'active' ELSE 'error' END,
         updated_at = ?
     WHERE id = ?`
  ).run(errorMsg, now, errorMsg, errorMsg, now, connectionId);
}

function upsertAdDailyRows(
  actor: AuthenticatedActor,
  workspaceId: string,
  connectionId: string,
  provider: ConnectorProvider,
  rows: NormalizedAdDailyRow[]
): ImportedAdsSummary {
  const db = getBusinessDb();
  const now = new Date().toISOString();

  withImmediateTransaction(db, () => {
    const stmt = db.prepare(
      `INSERT INTO ad_daily
       (id, organization_id, workspace_id, connection_id, date, provider, campaign_id, campaign_name, currency,
        spend_usd_cents, impressions, clicks, purchases, revenue_usd_cents, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(organization_id, workspace_id, provider, date, campaign_id) DO UPDATE SET
         campaign_name = excluded.campaign_name,
         spend_usd_cents = excluded.spend_usd_cents,
         impressions = excluded.impressions,
         clicks = excluded.clicks,
         purchases = excluded.purchases,
         revenue_usd_cents = excluded.revenue_usd_cents,
         synced_at = excluded.synced_at`
    );

    for (const r of rows) {
      const cur: SupportedCurrency = isSupportedCurrency(r.currency)
        ? r.currency
        : 'USD';
      const spendCents = convertToUsd({
        amount: Math.max(0, r.spend),
        currency: cur,
        rates: DEFAULT_FX_RATES,
      }).amountUsdCents;
      const revCents = convertToUsd({
        amount: Math.max(0, r.revenue),
        currency: cur,
        rates: DEFAULT_FX_RATES,
      }).amountUsdCents;

      stmt.run(
        `add_${randomUUID()}`,
        actor.organizationId,
        workspaceId,
        connectionId,
        r.date,
        provider,
        r.campaignId,
        r.campaignName.slice(0, 200),
        cur,
        spendCents,
        r.impressions,
        r.clicks,
        r.purchases,
        revCents,
        now
      );
    }
  });

  // Aggregate recent 30 days into workspace snapshot.adsSummary
  const agg = db
    .prepare(
      `SELECT COUNT(*) AS rows,
              COALESCE(SUM(spend_usd_cents), 0) AS spendCents,
              COALESCE(SUM(impressions), 0) AS impressions,
              COALESCE(SUM(clicks), 0) AS clicks,
              COALESCE(SUM(purchases), 0) AS purchases,
              COALESCE(SUM(revenue_usd_cents), 0) AS revCents
       FROM ad_daily
       WHERE organization_id = ? AND workspace_id = ?`
    )
    .get(actor.organizationId, workspaceId) as {
    rows: number;
    spendCents: number;
    impressions: number;
    clicks: number;
    purchases: number;
    revCents: number;
  };

  const spend = agg.spendCents / 100;
  const revenue = agg.revCents / 100;
  const summary: ImportedAdsSummary = {
    source: `${provider} (API Sync)`,
    rows: agg.rows,
    spend,
    purchases: agg.purchases,
    revenue,
    clicks: agg.clicks,
    impressions: agg.impressions,
    cpa: agg.purchases > 0 ? spend / agg.purchases : 0,
    roas: spend > 0 ? revenue / spend : 0,
    cpc: agg.clicks > 0 ? spend / agg.clicks : 0,
    importedAt: now,
    availableMetrics: ['spend', 'impressions', 'clicks', 'purchases', 'revenue'],
    funnelMode: 'aggregate',
  };

  const ws = getBusinessWorkspace(actor, workspaceId);
  const nextSnap = { ...ws.snapshot, adsSummary: summary };
  db.prepare(
    'UPDATE workspaces SET snapshot_json = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND organization_id = ?'
  ).run(
    JSON.stringify(nextSnap),
    actor.userId,
    now,
    workspaceId,
    actor.organizationId
  );

  return summary;
}

export async function syncConnectorResource(
  actor: AuthenticatedActor,
  input: {
    connectionId: string;
    resource: ConnectorResource;
    sinceDate?: string;
    untilDate?: string;
  },
  requestId: string,
  fetcher: typeof fetch = fetch
): Promise<{
  resource: ConnectorResource;
  fetched: number;
  upserted: number;
  nextCursor: string | null;
  syncedAt: string;
}> {
  requirePermission(actor, 'automation:run');
  const conn = loadConnectionRow(actor, input.connectionId);
  const db = getBusinessDb();
  const cursorRow = db
    .prepare(
      'SELECT cursor FROM connector_sync_cursors WHERE connection_id = ? AND resource = ?'
    )
    .get(conn.id, input.resource) as { cursor: string | null } | undefined;

  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const defaultSince = new Date(Date.now() - 30 * 86400 * 1000)
    .toISOString()
    .slice(0, 10);

  try {
    if (conn.provider === 'shopify_admin' && input.resource === 'products') {
      const result = await fetchShopifyProducts(
        conn.shop_domain!,
        conn.accessToken,
        cursorRow?.cursor ?? null,
        fetcher
      );
      if (result.skus.length > 0) {
        const ws = getBusinessWorkspace(actor, conn.workspace_id);
        const existing = Array.isArray(ws.snapshot.customSkus)
          ? (ws.snapshot.customSkus as SkuItem[])
          : [];
        const merged = mergeProducts(existing, result.skus);
        db.prepare(
          'UPDATE workspaces SET snapshot_json = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND organization_id = ?'
        ).run(
          JSON.stringify({ ...ws.snapshot, customSkus: merged }),
          actor.userId,
          now,
          conn.workspace_id,
          actor.organizationId
        );
      }
      saveSyncCursor(conn.id, 'products', result.nextCursor, result.skus.length);
      return {
        resource: 'products',
        fetched: result.skus.length,
        upserted: result.skus.length,
        nextCursor: result.nextCursor,
        syncedAt: now,
      };
    }

    if (conn.provider === 'shopify_admin' && input.resource === 'payouts') {
      const result = await fetchShopifyPayouts(
        conn.shop_domain!,
        conn.accessToken,
        cursorRow?.cursor ?? null,
        fetcher
      );
      let upserted = 0;
      for (const p of result.payouts) {
        try {
          createBusinessTransaction(
            actor,
            {
              workspaceId: conn.workspace_id,
              accountId: 'payout_clearing',
              date: p.date,
              project: conn.account_name,
              category: 'payout',
              description: p.summary,
              type: 'income',
              amount: p.amount,
              currency: p.currency,
              externalSource: 'shopify',
              externalId: p.externalId,
            },
            requestId
          );
          upserted += 1;
        } catch (err) {
          // Idempotent reconciliation: skip already-imported payouts (409)
          if (err instanceof AppError && err.status === 409) continue;
          throw err;
        }
      }
      saveSyncCursor(conn.id, 'payouts', result.nextCursor, upserted);
      return {
        resource: 'payouts',
        fetched: result.payouts.length,
        upserted,
        nextCursor: result.nextCursor,
        syncedAt: now,
      };
    }

    if (conn.provider === 'meta_ads' && input.resource === 'campaigns') {
      const rows = await fetchMetaDailyInsights(
        {
          accessToken: conn.accessToken,
          adAccountId: conn.account_external_id,
          sinceDate: input.sinceDate ?? defaultSince,
          untilDate: input.untilDate ?? today,
        },
        fetcher
      );
      upsertAdDailyRows(actor, conn.workspace_id, conn.id, 'meta_ads', rows);
      saveSyncCursor(conn.id, 'campaigns', input.untilDate ?? today, rows.length);
      return {
        resource: 'campaigns',
        fetched: rows.length,
        upserted: rows.length,
        nextCursor: input.untilDate ?? today,
        syncedAt: now,
      };
    }

    if (conn.provider === 'tiktok_ads' && input.resource === 'campaigns') {
      const rows = await fetchTikTokAdsDailyReport(
        {
          accessToken: conn.accessToken,
          advertiserId: conn.account_external_id,
          startDate: input.sinceDate ?? defaultSince,
          endDate: input.untilDate ?? today,
        },
        fetcher
      );
      upsertAdDailyRows(actor, conn.workspace_id, conn.id, 'tiktok_ads', rows);
      saveSyncCursor(conn.id, 'campaigns', input.untilDate ?? today, rows.length);
      return {
        resource: 'campaigns',
        fetched: rows.length,
        upserted: rows.length,
        nextCursor: input.untilDate ?? today,
        syncedAt: now,
      };
    }

    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: `Tài nguyên "${input.resource}" chưa hỗ trợ đồng bộ cho ${conn.provider}.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Đồng bộ thất bại.';
    saveSyncCursor(conn.id, input.resource, null, 0, msg);
    throw err;
  }
}

export async function testExistingConnector(
  actor: AuthenticatedActor,
  connectionId: string,
  fetcher: typeof fetch = fetch,
  env = process.env
): Promise<{ ok: boolean; detail: string; checkedAt: string }> {
  requirePermission(actor, 'workspace:read');
  const conn = loadConnectionRow(actor, connectionId);
  const now = new Date().toISOString();

  if (conn.provider === 'shopify_admin') {
    const info = await testShopifyConnection(
      conn.shop_domain!,
      conn.accessToken,
      fetcher
    );
    return {
      ok: true,
      detail: `Đã kết nối Shopify "${info.shopName}" (${info.currencyCode}).`,
      checkedAt: now,
    };
  }
  if (conn.provider === 'meta_ads') {
    const info = await testMetaAdsConnection(
      conn.accessToken,
      conn.account_external_id,
      fetcher
    );
    return {
      ok: true,
      detail: `Đã kết nối Meta Ad Account "${info.accountName}" (${info.currency}).`,
      checkedAt: now,
    };
  }
  if (conn.provider === 'tiktok_shop_partner') {
    const info = await testTikTokShopConnection(
      {
        appKey: env.TIKTOK_SHOP_APP_KEY ?? '',
        appSecret: env.TIKTOK_SHOP_APP_SECRET ?? '',
        accessToken: conn.accessToken,
      },
      fetcher
    );
    return {
      ok: true,
      detail: `Đã kết nối TikTok Shop "${info.shopName}" (${info.region}).`,
      checkedAt: now,
    };
  }
  if (conn.provider === 'amazon_sp_api') {
    const info = await testAmazonSpApiConnection(
      {
        clientId: env.AMAZON_LWA_CLIENT_ID ?? '',
        clientSecret: env.AMAZON_LWA_CLIENT_SECRET ?? '',
        refreshToken: conn.accessToken,
        region: conn.region === 'EU' || conn.region === 'FE' ? conn.region : 'NA',
      },
      fetcher
    );
    return {
      ok: true,
      detail: `Đã kết nối Amazon SP-API (${info.marketplaceCount} sàn tại ${info.endpoint}).`,
      checkedAt: now,
    };
  }
  return {
    ok: true,
    detail: `Kết nối ${conn.provider} (${conn.account_name}) đang ở trạng thái hoạt động.`,
    checkedAt: now,
  };
}

export function disconnectConnector(
  actor: AuthenticatedActor,
  connectionId: string,
  requestId: string
): { disconnected: boolean } {
  requirePermission(actor, 'workspace:manage');
  const db = getBusinessDb();
  const now = new Date().toISOString();
  return withImmediateTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT id, workspace_id, provider, account_name
         FROM connector_connections
         WHERE id = ? AND organization_id = ?`
      )
      .get(connectionId, actor.organizationId) as
      | {
          id: string;
          workspace_id: string;
          provider: string;
          account_name: string;
        }
      | undefined;

    if (!existing) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Không tìm thấy kết nối Connector cần ngắt.',
        status: 404,
      });
    }

    db.prepare(
      `UPDATE connector_connections
       SET status = 'revoked', token_ciphertext = '', token_iv = '', token_tag = '',
           refresh_ciphertext = NULL, refresh_iv = NULL, refresh_tag = NULL, updated_at = ?
       WHERE id = ?`
    ).run(now, connectionId);

    db.prepare(
      `INSERT INTO audit_logs
       (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'connector.disconnected', 'connector', ?, ?, ?, ?)`
    ).run(
      `aud_${randomUUID()}`,
      actor.organizationId,
      existing.workspace_id,
      actor.userId,
      actor.email,
      actor.role,
      connectionId,
      `Đã ngắt kết nối và xóa token mã hóa của ${existing.provider} (${existing.account_name}).`,
      requestId,
      now
    );

    return { disconnected: true };
  });
}

export function processProviderWebhook(
  input: {
    provider: 'shopify_admin' | 'meta_ads';
    rawBody: string;
    signatureHeader: string | null;
    externalEventId: string;
    topic: string;
    shopDomain?: string | null;
  },
  env = process.env
): { accepted: boolean; duplicate: boolean; status: string } {
  const secret =
    input.provider === 'shopify_admin'
      ? (env.SHOPIFY_WEBHOOK_SECRET ?? env.SHOPIFY_CLIENT_SECRET ?? '')
      : (env.META_APP_SECRET ?? '');

  const verified =
    input.provider === 'shopify_admin'
      ? verifyShopifyWebhookHmac(input.rawBody, input.signatureHeader, secret)
      : verifyMetaWebhookHmac(input.rawBody, input.signatureHeader, secret);

  if (!verified) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Chữ ký HMAC Webhook không hợp lệ.',
      status: 401,
    });
  }

  const db = getBusinessDb();
  const now = new Date().toISOString();
  const payloadHash = sha256Hex(input.rawBody);

  return withImmediateTransaction(db, () => {
    const dup = db
      .prepare(
        'SELECT id FROM webhook_events WHERE provider = ? AND external_event_id = ?'
      )
      .get(input.provider, input.externalEventId) as { id: string } | undefined;
    if (dup) {
      return { accepted: true, duplicate: true, status: 'duplicate_ignored' };
    }

    let orgId: string | null = null;
    let wsId: string | null = null;
    if (input.provider === 'shopify_admin' && input.shopDomain) {
      const conn = db
        .prepare(
          `SELECT id, organization_id, workspace_id FROM connector_connections
           WHERE provider = 'shopify_admin' AND shop_domain = ? AND status != 'revoked'
           LIMIT 1`
        )
        .get(input.shopDomain.toLowerCase()) as
        | { id: string; organization_id: string; workspace_id: string }
        | undefined;
      if (conn) {
        orgId = conn.organization_id;
        wsId = conn.workspace_id;
        if (input.topic === 'app/uninstalled') {
          db.prepare(
            `UPDATE connector_connections
             SET status = 'revoked', token_ciphertext = '', token_iv = '', token_tag = '', updated_at = ?
             WHERE id = ?`
          ).run(now, conn.id);
        }
      }
    }

    db.prepare(
      `INSERT INTO webhook_events
       (id, provider, external_event_id, organization_id, workspace_id, topic, payload_hash, status, received_at, processed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'processed', ?, ?)`
    ).run(
      `whk_${randomUUID()}`,
      input.provider,
      input.externalEventId,
      orgId,
      wsId,
      input.topic,
      payloadHash,
      now,
      now
    );

    return { accepted: true, duplicate: false, status: 'processed' };
  });
}
