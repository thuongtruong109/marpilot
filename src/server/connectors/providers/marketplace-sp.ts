import { AppError } from '@/shared/errors/error-codes';
import { signTikTokShopRequest } from '@/server/connectors/crypto';

/**
 * TikTok Shop Partner API signed request client (HMAC-SHA256).
 */
export async function testTikTokShopConnection(
  input: {
    appKey: string;
    appSecret: string;
    accessToken: string;
    shopCipher?: string;
  },
  fetcher: typeof fetch = fetch
): Promise<{ shopId: string; shopName: string; region: string }> {
  const path = '/authorization/202309/shops';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const queryParams: Record<string, string> = {
    app_key: input.appKey,
    timestamp,
  };
  const sign = signTikTokShopRequest({
    appSecret: input.appSecret,
    path,
    queryParams,
  });
  const qs = new URLSearchParams({ ...queryParams, sign });
  const res = await fetcher(
    `https://open-api.tiktokglobalshop.com${path}?${qs.toString()}`,
    {
      headers: {
        'x-tts-access-token': input.accessToken,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(12000),
    }
  );
  const json = (await res.json()) as {
    code?: number;
    message?: string;
    data?: {
      shops?: Array<{ id: string; name: string; region: string; cipher: string }>;
    };
  };
  if (!res.ok || json.code !== 0 || !json.data?.shops?.length) {
    throw new AppError({
      code: 'INVALID_PROVIDER_RESPONSE',
      message: `TikTok Shop API lỗi: ${json.message ?? `HTTP ${res.status}`}`,
      status: res.status === 401 ? 401 : 502,
    });
  }
  const shop = json.data.shops[0];
  return { shopId: shop.id, shopName: shop.name, region: shop.region };
}

/**
 * Amazon Selling Partner API (SP-API) LWA Refresh Token → Access Token exchange.
 */
export async function exchangeAmazonLwaRefreshToken(
  input: {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
  },
  fetcher: typeof fetch = fetch
): Promise<{ accessToken: string; expiresIn: number }> {
  const res = await fetcher('https://api.amazon.com/auth/o2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: input.refreshToken,
      client_id: input.clientId,
      client_secret: input.clientSecret,
    }),
    signal: AbortSignal.timeout(12000),
  });
  const json = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: `Amazon LWA xác thực thất bại: ${json.error_description ?? `HTTP ${res.status}`}`,
      status: 401,
    });
  }
  return {
    accessToken: json.access_token,
    expiresIn: Number(json.expires_in) || 3600,
  };
}

export async function testAmazonSpApiConnection(
  input: {
    clientId: string;
    clientSecret: string;
    refreshToken: string;
    region?: 'NA' | 'EU' | 'FE';
  },
  fetcher: typeof fetch = fetch
): Promise<{ marketplaceCount: number; endpoint: string }> {
  const { accessToken } = await exchangeAmazonLwaRefreshToken(input, fetcher);
  const endpoint =
    input.region === 'EU'
      ? 'https://sellingpartnerapi-eu.amazon.com'
      : input.region === 'FE'
        ? 'https://sellingpartnerapi-fe.amazon.com'
        : 'https://sellingpartnerapi-na.amazon.com';

  const res = await fetcher(`${endpoint}/sellers/v1/marketplaceParticipations`, {
    headers: { 'x-amz-access-token': accessToken },
    signal: AbortSignal.timeout(12000),
  });
  const json = (await res.json()) as {
    payload?: unknown[];
    errors?: Array<{ message: string }>;
  };
  if (!res.ok || !Array.isArray(json.payload)) {
    throw new AppError({
      code: 'INVALID_PROVIDER_RESPONSE',
      message: `Amazon SP-API lỗi: ${json.errors?.[0]?.message ?? `HTTP ${res.status}`}`,
      status: 502,
    });
  }
  return { marketplaceCount: json.payload.length, endpoint };
}
