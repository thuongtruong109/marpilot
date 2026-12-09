import { AppError } from '@/shared/errors/error-codes';
import type { NormalizedAdDailyRow } from './meta-ads';

const TIKTOK_ADS_BASE = 'https://business-api.tiktok.com/open_api/v1.3';

export function buildTikTokAdsOAuthUrl(input: {
  appId: string;
  redirectUri: string;
  state: string;
}): string {
  const params = new URLSearchParams({
    app_id: input.appId,
    redirect_uri: input.redirectUri,
    state: input.state,
  });
  return `https://business-api.tiktok.com/portal/auth?${params.toString()}`;
}

export async function exchangeTikTokAdsOAuthCode(
  input: {
    appId: string;
    secret: string;
    authCode: string;
  },
  fetcher: typeof fetch = fetch
): Promise<{ accessToken: string; advertiserIds: string[] }> {
  const res = await fetcher(`${TIKTOK_ADS_BASE}/oauth2/access_token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      app_id: input.appId,
      secret: input.secret,
      auth_code: input.authCode,
    }),
    signal: AbortSignal.timeout(12000),
  });
  const json = (await res.json()) as {
    code?: number;
    message?: string;
    data?: { access_token?: string; advertiser_ids?: string[] };
  };
  if (!res.ok || json.code !== 0 || !json.data?.access_token) {
    throw new AppError({
      code: 'INVALID_PROVIDER_RESPONSE',
      message: `TikTok Ads OAuth thất bại: ${json.message ?? `HTTP ${res.status}`}`,
      status: 502,
    });
  }
  return {
    accessToken: json.data.access_token,
    advertiserIds: json.data.advertiser_ids ?? [],
  };
}

export async function fetchTikTokAdsDailyReport(
  input: {
    accessToken: string;
    advertiserId: string;
    startDate: string;
    endDate: string;
    currency?: string;
  },
  fetcher: typeof fetch = fetch
): Promise<NormalizedAdDailyRow[]> {
  const params = new URLSearchParams({
    advertiser_id: input.advertiserId,
    report_type: 'BASIC',
    data_level: 'AUCTION_CAMPAIGN',
    dimensions: JSON.stringify(['campaign_id', 'stat_time_day']),
    metrics: JSON.stringify([
      'campaign_name',
      'spend',
      'impressions',
      'clicks',
      'complete_payment',
      'total_complete_payment_rate',
      'complete_payment_roas',
    ]),
    start_date: input.startDate,
    end_date: input.endDate,
    page_size: '200',
  });
  const res = await fetcher(
    `${TIKTOK_ADS_BASE}/report/integrated/get/?${params.toString()}`,
    {
      headers: { 'Access-Token': input.accessToken },
      signal: AbortSignal.timeout(15000),
    }
  );
  const json = (await res.json()) as {
    code?: number;
    message?: string;
    data?: {
      list?: Array<{
        dimensions: { campaign_id: string; stat_time_day: string };
        metrics: {
          campaign_name?: string;
          spend?: string;
          impressions?: string;
          clicks?: string;
          complete_payment?: string;
          complete_payment_roas?: string;
        };
      }>;
    };
  };
  if (!res.ok || json.code !== 0) {
    throw new AppError({
      code: 'INVALID_PROVIDER_RESPONSE',
      message: `TikTok Ads Report API lỗi: ${json.message ?? `HTTP ${res.status}`}`,
      status: 502,
    });
  }

  return (json.data?.list ?? []).map((item) => {
    const spend = Number(item.metrics.spend) || 0;
    const roas = Number(item.metrics.complete_payment_roas) || 0;
    return {
      date: item.dimensions.stat_time_day.slice(0, 10),
      campaignId: item.dimensions.campaign_id,
      campaignName: item.metrics.campaign_name ?? item.dimensions.campaign_id,
      currency: (input.currency ?? 'USD').toUpperCase(),
      spend,
      impressions: Math.round(Number(item.metrics.impressions) || 0),
      clicks: Math.round(Number(item.metrics.clicks) || 0),
      purchases: Math.round(Number(item.metrics.complete_payment) || 0),
      revenue: Number((spend * roas).toFixed(2)),
    };
  });
}
