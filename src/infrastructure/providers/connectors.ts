export interface AuthResult {
  authorized: boolean;
  scopes: string[];
  expiresAt?: string;
  reason?: string;
}

export interface ConnectionHealth {
  connected: boolean;
  status: 'healthy' | 'requires_credentials' | 'degraded' | 'disconnected';
  checkedAt: string;
  detail: string;
}

export interface SyncResult {
  resource: 'products' | 'orders' | 'inventory' | 'payouts' | 'campaigns';
  fetched: number;
  upserted: number;
  nextCursor?: string;
  syncedAt: string;
}

export interface ConnectorCapabilities {
  id: string;
  name: string;
  category: 'commerce' | 'advertising' | 'analytics' | 'file_import';
  authMethod: 'oauth2' | 'api_token' | 'local_file';
  supportsProducts: boolean;
  supportsOrders: boolean;
  supportsInventory: boolean;
  supportsPayouts: boolean;
  supportsCampaigns: boolean;
  status: 'active_file' | 'requires_oauth_app';
  honestNote: string;
}

export interface CommerceConnector {
  authorize(): Promise<AuthResult>;
  testConnection(): Promise<ConnectionHealth>;
  syncProducts(cursor?: string): Promise<SyncResult>;
  syncOrders(cursor?: string): Promise<SyncResult>;
  syncInventory(cursor?: string): Promise<SyncResult>;
  syncPayouts(cursor?: string): Promise<SyncResult>;
  getCapabilities(): ConnectorCapabilities;
  disconnect(): Promise<void>;
}

export const CONNECTOR_CAPABILITY_CATALOG: ConnectorCapabilities[] = [
  {
    id: 'csv_json_import',
    name: 'CSV / JSON Wizard & Backup v3',
    category: 'file_import',
    authMethod: 'local_file',
    supportsProducts: true,
    supportsOrders: false,
    supportsInventory: false,
    supportsPayouts: false,
    supportsCampaigns: true,
    status: 'active_file',
    honestNote:
      'Đang hoạt động trực tiếp: hỗ trợ kiểm tra từng dòng, ánh xạ cột, khử trùng và quy đổi tiền tệ có tỷ giá xác định.',
  },
  {
    id: 'shopify_admin',
    name: 'Shopify Admin API',
    category: 'commerce',
    authMethod: 'oauth2',
    supportsProducts: true,
    supportsOrders: true,
    supportsInventory: true,
    supportsPayouts: true,
    supportsCampaigns: false,
    status: 'requires_oauth_app',
    honestNote:
      'Cần đăng ký Shopify Custom/Public App và cấp scope read_products, read_orders, read_shopify_payments_payouts.',
  },
  {
    id: 'tiktok_shop_partner',
    name: 'TikTok Shop Partner API',
    category: 'commerce',
    authMethod: 'oauth2',
    supportsProducts: true,
    supportsOrders: true,
    supportsInventory: true,
    supportsPayouts: true,
    supportsCampaigns: false,
    status: 'requires_oauth_app',
    honestNote:
      'Yêu cầu TikTok Shop Partner Center App Key/Secret được phê duyệt theo khu vực cửa hàng.',
  },
  {
    id: 'amazon_sp_api',
    name: 'Amazon Selling Partner API (SP-API)',
    category: 'commerce',
    authMethod: 'oauth2',
    supportsProducts: true,
    supportsOrders: true,
    supportsInventory: true,
    supportsPayouts: true,
    supportsCampaigns: false,
    status: 'requires_oauth_app',
    honestNote:
      'Yêu cầu tài khoản Developer SP-API LWA credentials; hiện có thể nhập báo cáo CSV Helium 10 / Seller Central.',
  },
  {
    id: 'meta_google_ads',
    name: 'Meta Marketing API & Google Ads API',
    category: 'advertising',
    authMethod: 'oauth2',
    supportsProducts: false,
    supportsOrders: false,
    supportsInventory: false,
    supportsPayouts: false,
    supportsCampaigns: true,
    status: 'requires_oauth_app',
    honestNote:
      'Chưa gắn OAuth Ads trực tiếp; hỗ trợ nhập báo cáo CSV Ads Manager không gộp nhầm conversion đa kênh thành đơn hàng thật.',
  },
];
