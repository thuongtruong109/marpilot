import { unitEconomics } from '@/lib/economics';
import type { RegionCode } from '@/types/mmo';

export type RadarPlatform =
  | 'amazon'
  | 'aliexpress'
  | 'ebay'
  | 'shopify'
  | 'tiktok_shop'
  | 'walmart'
  | 'other';

export type RadarStatus = 'pending' | 'researching' | 'go' | 'no_go';

export interface NormalizedProductLink {
  canonicalUrl: string;
  platform: RadarPlatform;
  productId: string | null;
  inferredMarket: RegionCode;
}

export interface ProductRadarItem {
  id: string;
  url: string;
  canonicalUrl: string;
  platform: RadarPlatform;
  productId: string | null;
  market: RegionCode;
  variantNote: string;
  status: RadarStatus;
  createdAt: string;
}

export interface ChannelPolicyGuardrail {
  id: string;
  platform: string;
  region: string;
  rule: string;
  actionRequired: string;
  sourceUrl: string;
  verifiedAt: string;
}

export const DATA_READING_DISCLAIMER =
  'Chỉ so cùng biến thể, thị trường, tiền tệ và điểm giao. Phí tham chiếu chưa bao gồm mọi chi phí; CPA chỉ phản ánh chi phí bạn nhập. Link công khai không xác nhận doanh số thật, ROAS hay RPM.';

export const CHANNEL_POLICY_GUARDRAILS: ChannelPolicyGuardrail[] = [
  {
    id: 'amazon_sor',
    platform: 'Amazon',
    region: 'US / UK / EU',
    rule: 'Bắt buộc đứng tên bên bán (Seller of Record) trên mọi chứng từ, hóa đơn, bao bì ngoài và chịu trách nhiệm trực tiếp xử lý hoàn hàng.',
    actionRequired:
      'Không giao thẳng từ nhà bán lẻ khác; sử dụng nguồn sỉ hoặc kho FBA/3PL đóng gói mang tên thương hiệu của bạn trước khi tính CPA.',
    sourceUrl:
      'https://sellercentral.amazon.com/gp/help/external/help.html?itemID=201808410&language=en_US',
    verifiedAt: '2026-12-09',
  },
  {
    id: 'ebay_dropship',
    platform: 'eBay',
    region: 'US / UK / AU',
    rule: 'Cho phép giao hàng qua nhà cung cấp sỉ đủ điều kiện (wholesale supplier), nhưng nghiêm cấm đăng bán trước rồi mua lại ở sàn bán lẻ khác để ship thẳng cho khách.',
    actionRequired:
      'Dùng AliExpress/1688 chỉ làm mốc tham khảo mẫu và giá; ký thỏa thuận nguồn sỉ hoặc nhập kho 3PL trước khi niêm yết.',
    sourceUrl:
      'https://www.ebay.com/help/selling/posting-items/listing-tips/drop-shipping?id=4176',
    verifiedAt: '2026-12-09',
  },
  {
    id: 'tiktok_shop_sla',
    platform: 'TikTok Shop',
    region: 'US / UK',
    rule: 'Yêu cầu địa chỉ kho gửi hàng nội địa hợp lệ, mã vận đơn theo dõi đúng SLA giao hàng và chính sách hoàn trả minh bạch.',
    actionRequired:
      'Xác nhận tồn kho 3PL tại thị trường đích trước khi chạy quảng cáo để tránh khóa tài khoản do giao trễ.',
    sourceUrl: 'https://seller-us.tiktok.com/university',
    verifiedAt: '2026-12-09',
  },
];

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ttclid',
  'mc_cid',
  'mc_eid',
  'spm',
  'algo_pvid',
  'algo_exp_id',
  'pdp_npi',
]);

/**
 * Safely validates and strips tracking noise from e-commerce product URLs
 * (e.g., long Amazon /dp/ASIN/ref=... URLs -> https://www.amazon.com/dp/ASIN).
 */
export function normalizeProductUrl(rawUrl: string): NormalizedProductLink {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('URL sản phẩm không hợp lệ (cần bắt đầu bằng https://).');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Chỉ chấp nhận liên kết HTTP/HTTPS.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Không chấp nhận URL chứa thông tin đăng nhập.');
  }

  const host = parsed.hostname.toLowerCase();
  let inferredMarket: RegionCode = 'US';
  if (host.endsWith('.co.uk')) inferredMarket = 'UK';
  else if (
    host.endsWith('.de') ||
    host.endsWith('.fr') ||
    host.endsWith('.es') ||
    host.endsWith('.it')
  )
    inferredMarket = 'EU';
  else if (host.endsWith('.ca')) inferredMarket = 'CA';
  else if (host.endsWith('.com.au')) inferredMarket = 'AU';

  // Amazon: extract ASIN from /dp/{ASIN} or /gp/product/{ASIN}
  if (host.includes('amazon.')) {
    const asinMatch = parsed.pathname.match(
      /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?]|$)/i
    );
    const asin = asinMatch ? asinMatch[1].toUpperCase() : null;
    return {
      canonicalUrl: asin
        ? `https://${host}/dp/${asin}`
        : `https://${host}${parsed.pathname}`,
      platform: 'amazon',
      productId: asin,
      inferredMarket,
    };
  }

  // AliExpress: extract numeric item ID
  if (host.includes('aliexpress.')) {
    const idMatch = parsed.pathname.match(/\/item\/(\d+)\.html/i);
    const itemId = idMatch ? idMatch[1] : null;
    return {
      canonicalUrl: itemId
        ? `https://www.aliexpress.com/item/${itemId}.html`
        : `https://${host}${parsed.pathname}`,
      platform: 'aliexpress',
      productId: itemId,
      inferredMarket: 'US',
    };
  }

  // eBay: extract /itm/{id}
  if (host.includes('ebay.')) {
    const itmMatch = parsed.pathname.match(/\/itm\/(?:[^/]+\/)?(\d+)/i);
    const itemId = itmMatch ? itmMatch[1] : null;
    return {
      canonicalUrl: itemId
        ? `https://${host}/itm/${itemId}`
        : `https://${host}${parsed.pathname}`,
      platform: 'ebay',
      productId: itemId,
      inferredMarket,
    };
  }

  // Generic / Shopify / Walmart / TikTok Shop: strip tracking query params
  const cleanParams = new URLSearchParams();
  for (const [k, v] of parsed.searchParams.entries()) {
    if (!TRACKING_PARAMS.has(k.toLowerCase())) {
      cleanParams.append(k, v);
    }
  }
  const qs = cleanParams.toString();
  const canonicalUrl = `https://${host}${parsed.pathname}${qs ? `?${qs}` : ''}`;

  let platform: RadarPlatform = 'other';
  if (host.includes('myshopify.com') || parsed.pathname.includes('/products/'))
    platform = 'shopify';
  else if (host.includes('tiktok.com')) platform = 'tiktok_shop';
  else if (host.includes('walmart.com')) platform = 'walmart';

  return {
    canonicalUrl,
    platform,
    productId: null,
    inferredMarket,
  };
}

export interface RadarQuickScenarioResult {
  unitProfitBeforeAds: number;
  breakEvenCpaUsd: number;
  targetMaxCpaUsd: number;
  breakEvenRoas: number | null;
  goNoGo: 'go' | 'caution' | 'no_go';
  reason: string;
}

export function computeRadarQuickScenario(input: {
  price: number;
  cogs: number;
  shipping: number;
  platformFeePct: number;
  dutyPct: number;
  returnPct: number;
  targetNetMarginPct?: number;
}): RadarQuickScenarioResult {
  const targetMargin = Math.max(0, Math.min(80, input.targetNetMarginPct ?? 20));
  const econ = unitEconomics({
    price: input.price,
    cogs: input.cogs,
    shipping: input.shipping,
    dutyPct: input.dutyPct,
    platformPct: input.platformFeePct,
    returnPct: input.returnPct,
    adCost: 0,
  });

  const unitProfitBeforeAds = Number(econ.profit.toFixed(2));
  const breakEvenCpaUsd = Math.max(0, unitProfitBeforeAds);
  const targetNetProfit = (input.price * targetMargin) / 100;
  const targetMaxCpaUsd = Math.max(
    0,
    Number((unitProfitBeforeAds - targetNetProfit).toFixed(2))
  );
  const breakEvenRoas =
    breakEvenCpaUsd > 0
      ? Number((input.price / breakEvenCpaUsd).toFixed(2))
      : null;

  let goNoGo: 'go' | 'caution' | 'no_go' = 'no_go';
  let reason =
    'Biên trước Ads không đủ gánh chi phí quảng cáo và mục tiêu lợi nhuận.';
  if (targetMaxCpaUsd >= 12 && (breakEvenRoas ?? 99) <= 2.2) {
    goNoGo = 'go';
    reason = `Dư địa CPA trần $${targetMaxCpaUsd.toFixed(2)} (ROAS hòa vốn ${breakEvenRoas}x) đạt ngưỡng thử nghiệm Ads.`;
  } else if (targetMaxCpaUsd >= 5 && breakEvenCpaUsd > 0) {
    goNoGo = 'caution';
    reason = `Biên mỏng: CPA trần mục tiêu chỉ $${targetMaxCpaUsd.toFixed(2)}. Cần đàm phán COGS/ship hoặc tăng AOV bằng bundle.`;
  }

  return {
    unitProfitBeforeAds,
    breakEvenCpaUsd,
    targetMaxCpaUsd,
    breakEvenRoas,
    goNoGo,
    reason,
  };
}
