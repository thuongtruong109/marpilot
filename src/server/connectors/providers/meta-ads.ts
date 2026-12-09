import { AppError } from '@/shared/errors/error-codes';

export const META_GRAPH_VERSION = 'v21.0';

export function buildMetaOAuthUrl(input: {
  appId: string;
  redirectUri: string;
  state: string;
}): string {
  const params = new URLSearchParams({
    client_id: input.appId,
    redirect_uri: input.redirectUri,
    state: input.state,
    scope: 'ads_read,read_insights',
    response_type: 'code',
  });
  return `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth?${params.toString()}`;
}

export async function exchangeMetaOAuthCode(
  input: {
    appId: string;
    appSecret: string;
    redirectUri: string;
    code: string;
  },
  fetcher: typeof fetch = fetch
): Promise<{ accessToken: string; expiresInSeconds: number }> {
  const params = new URLSearchParams({
    client_id: input.appId,
    client_secret: input.appSecret,
    redirect_uri: input.redirectUri,
    code: input.code,
  });
  const res = await fetcher(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token?${params.toString()}`,
    { signal: AbortSignal.timeout(12000) }
  );
  const json = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: { message: string };
  };
  if (!res.ok || !json.access_token) {
    throw new AppError({
      code: 'INVALID_PROVIDER_RESPONSE',
      message: `Meta OAuth thất bại: ${json.error?.message ?? `HTTP ${res.status}`}`,
      status: 502,
    });
  }
  return {
    accessToken: json.access_token,
    expiresInSeconds: Number(json.expires_in) || 5184000,
  };
}

export async function testMetaAdsConnection(
  accessToken: string,
  adAccountId?: string,
  fetcher: typeof fetch = fetch
): Promise<{
  accountId: string;
  accountName: string;
  currency: string;
}> {
  const target = adAccountId
    ? adAccountId.startsWith('act_')
      ? adAccountId
      : `act_${adAccountId}`
    : null;
  const endpoint = target
    ? `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(target)}?fields=id,name,currency`
    : `https://graph.facebook.com/${META_GRAPH_VERSION}/me/adaccounts?fields=id,name,currency&limit=5`;

  const res = await fetcher(endpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(12000),
  });
  const json = (await res.json()) as {
    id?: string;
    name?: string;
    currency?: string;
    data?: Array<{ id: string; name: string; currency: string }>;
    error?: { message: string };
  };
  if (!res.ok || json.error) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: `Meta Ads kết nối thất bại: ${json.error?.message ?? `HTTP ${res.status}`}`,
      status: res.status === 401 || res.status === 403 ? 401 : 502,
    });
  }

  const acct = target ? json : json.data?.[0];
  if (!acct?.id) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Không tìm thấy tài khoản quảng cáo Meta nào thuộc token này.',
    });
  }
  return {
    accountId: acct.id,
    accountName: acct.name ?? acct.id,
    currency: (acct.currency ?? 'USD').toUpperCase(),
  };
}

export interface NormalizedAdDailyRow {
  date: string;
  campaignId: string;
  campaignName: string;
  currency: string;
  spend: number;
  impressions: number;
  clicks: number;
  purchases: number;
  revenue: number;
}

export async function fetchMetaDailyInsights(
  input: {
    accessToken: string;
    adAccountId: string;
    sinceDate: string;
    untilDate: string;
  },
  fetcher: typeof fetch = fetch
): Promise<NormalizedAdDailyRow[]> {
  const acct = input.adAccountId.startsWith('act_')
    ? input.adAccountId
    : `act_${input.adAccountId}`;
  const params = new URLSearchParams({
    level: 'campaign',
    time_increment: '1',
    fields:
      'date_start,campaign_id,campaign_name,account_currency,spend,impressions,clicks,actions,action_values',
    time_range: JSON.stringify({
      since: input.sinceDate,
      until: input.untilDate,
    }),
    limit: '200',
  });
  const res = await fetcher(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(acct)}/insights?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${input.accessToken}` },
      signal: AbortSignal.timeout(15000),
    }
  );
  const json = (await res.json()) as {
    data?: Array<{
      date_start: string;
      campaign_id: string;
      campaign_name: string;
      account_currency?: string;
      spend?: string;
      impressions?: string;
      clicks?: string;
      actions?: Array<{ action_type: string; value: string }>;
      action_values?: Array<{ action_type: string; value: string }>;
    }>;
    error?: { message: string };
  };
  if (!res.ok || json.error) {
    throw new AppError({
      code: 'INVALID_PROVIDER_RESPONSE',
      message: `Meta Insights API lỗi: ${json.error?.message ?? `HTTP ${res.status}`}`,
      status: 502,
    });
  }

  return (json.data ?? []).map((row) => {
    const purchaseAction = row.actions?.find((a) =>
      ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'].includes(
        a.action_type
      )
    );
    const purchaseValue = row.action_values?.find((a) =>
      ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'].includes(
        a.action_type
      )
    );
    return {
      date: row.date_start,
      campaignId: row.campaign_id,
      campaignName: row.campaign_name,
      currency: (row.account_currency ?? 'USD').toUpperCase(),
      spend: Number(row.spend) || 0,
      impressions: Math.round(Number(row.impressions) || 0),
      clicks: Math.round(Number(row.clicks) || 0),
      purchases: Math.round(Number(purchaseAction?.value) || 0),
      revenue: Number(purchaseValue?.value) || 0,
    };
  });
}
