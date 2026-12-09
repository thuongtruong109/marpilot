'use client';

import { useCallback, useEffect, useState } from 'react';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { CustomSelect } from '@/components/ui/CustomControls';

type ProviderId =
  | 'shopify_admin'
  | 'meta_ads'
  | 'tiktok_ads'
  | 'tiktok_shop_partner'
  | 'amazon_sp_api';

interface ConnectionItem {
  id: string;
  provider: ProviderId;
  authMode: 'oauth2' | 'api_token';
  accountExternalId: string;
  accountName: string;
  shopDomain: string | null;
  region: string | null;
  status: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  cursors: Array<{
    resource: string;
    lastSuccessAt: string | null;
    recordsSynced: number;
  }>;
}

interface ReadinessInfo {
  encryptionKeyConfigured: boolean;
  oauthApps: Record<ProviderId, boolean>;
}

const PROVIDER_META: Record<
  ProviderId,
  {
    label: string;
    resources: Array<{ id: string; label: string }>;
    supportsOAuth: boolean;
    tokenPlaceholder: string;
  }
> = {
  shopify_admin: {
    label: 'Shopify Admin API (GraphQL 2025-01)',
    resources: [
      { id: 'products', label: 'Đồng bộ SKU' },
      { id: 'payouts', label: 'Đối soát Payout' },
    ],
    supportsOAuth: true,
    tokenPlaceholder: 'shpat_xxxxxxxxxxxxxxxx (Custom App Admin Token)',
  },
  meta_ads: {
    label: 'Meta Marketing API (v21.0)',
    resources: [{ id: 'campaigns', label: 'Đồng bộ Ads theo ngày' }],
    supportsOAuth: true,
    tokenPlaceholder: 'EAAB... (System User / Marketing Access Token)',
  },
  tiktok_ads: {
    label: 'TikTok Marketing API (v1.3)',
    resources: [{ id: 'campaigns', label: 'Đồng bộ Ads theo ngày' }],
    supportsOAuth: true,
    tokenPlaceholder: 'TikTok Ads Access Token…',
  },
  tiktok_shop_partner: {
    label: 'TikTok Shop Partner API (HMAC-SHA256)',
    resources: [{ id: 'products', label: 'Kiểm tra kết nối' }],
    supportsOAuth: false,
    tokenPlaceholder: 'TikTok Shop Access Token…',
  },
  amazon_sp_api: {
    label: 'Amazon Selling Partner API (LWA)',
    resources: [{ id: 'products', label: 'Kiểm tra kết nối' }],
    supportsOAuth: false,
    tokenPlaceholder: 'Atzr|... (Amazon LWA Refresh Token)',
  },
};

export function ConnectorsPanel({
  workspaceId,
  canManage,
  onToast,
}: {
  workspaceId: string;
  canManage: boolean;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [readiness, setReadiness] = useState<ReadinessInfo | null>(null);
  const [provider, setProvider] = useState<ProviderId>('shopify_admin');
  const [shopDomain, setShopDomain] = useState('');
  const [accountId, setAccountId] = useState('');
  const [region, setRegion] = useState('NA');
  const [accessToken, setAccessToken] = useState('');
  const [busy, setBusy] = useState(false);

  const loadConnectors = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const res = await fetch(
        `/api/v1/connectors?workspaceId=${encodeURIComponent(workspaceId)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const json = await res.json();
      setConnections((json?.data?.connections ?? []) as ConnectionItem[]);
      setReadiness((json?.data?.readiness ?? null) as ReadinessInfo | null);
    } catch {
      // ignore transient offline
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadConnectors();
  }, [loadConnectors]);

  async function handleStartOAuth() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'oauth_start',
          workspaceId,
          provider,
          shopDomain: provider === 'shopify_admin' ? shopDomain : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      window.location.href = json.data.authorizeUrl;
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Không khởi tạo được OAuth.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConnectToken(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'api_token',
          workspaceId,
          provider,
          accessToken,
          shopDomain: provider === 'shopify_admin' ? shopDomain : undefined,
          accountExternalId: accountId || undefined,
          region: provider === 'amazon_sp_api' ? region : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      setAccessToken('');
      await loadConnectors();
      onToast?.(
        `Đã kết nối thành công ${json.data.connection.accountName} (token đã mã hóa AES-256-GCM).`
      );
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Kết nối thất bại.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAction(
    connectionId: string,
    action: 'test' | 'sync',
    resource?: string
  ) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/connectors/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId, action, resource }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      await loadConnectors();
      if (action === 'test') {
        onToast?.(json.data.health.detail);
      } else {
        onToast?.(
          `Đồng bộ ${json.data.sync.resource}: tải ${json.data.sync.fetched}, cập nhật ${json.data.sync.upserted} bản ghi.`
        );
      }
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Thao tác Connector thất bại.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect(connectionId: string, name: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/v1/connectors?connectionId=${encodeURIComponent(connectionId)}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      await loadConnectors();
      onToast?.(`Đã ngắt kết nối và xóa token mã hóa của ${name}.`);
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : 'Không thể ngắt kết nối.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  const meta = PROVIDER_META[provider];
  const oauthReady = readiness?.oauthApps[provider] ?? false;

  return (
    <div
      data-testid="connectors-panel"
      className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 text-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <SectionTitle
            as="h3"
            icon="database"
            className="text-sm font-bold text-slate-900"
          >
            Platform Connectors · Kết nối Trực tiếp Sàn &amp; Quảng cáo
          </SectionTitle>
          <p className="text-slate-600 mt-0.5">
            Hỗ trợ OAuth 2.0 và Custom App / System User Token. Mọi token đều
            mã hóa AES-256-GCM phía máy chủ; Payout đối soát chống trùng bằng
            khóa ngoại.
          </p>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 mono font-bold text-[11px]">
          {connections.length} kết nối đang hoạt động
        </span>
      </div>

      {connections.length > 0 && (
        <div className="space-y-2">
          {connections.map((c) => {
            const pMeta = PROVIDER_META[c.provider];
            return (
              <div
                key={c.id}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900">
                    {c.accountName}{' '}
                    <span className="mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 uppercase">
                      {c.provider}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {c.shopDomain ? `${c.shopDomain} · ` : ''}
                    Chế độ: {c.authMode} · Đồng bộ gần nhất:{' '}
                    {c.lastSyncedAt
                      ? c.lastSyncedAt.slice(0, 19).replace('T', ' ')
                      : 'Chưa chạy'}
                  </div>
                  {c.lastError && (
                    <div className="text-[11px] text-rose-700 font-semibold">
                      Lỗi gần nhất: {c.lastError}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction(c.id, 'test')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    Test kết nối
                  </button>
                  {pMeta.resources.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction(c.id, 'sync', r.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-teal-700 text-white font-bold hover:bg-teal-800 cursor-pointer"
                    >
                      {r.label}
                    </button>
                  ))}
                  {canManage && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDisconnect(c.id, c.accountName)}
                      className="px-2.5 py-1.5 rounded-lg text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer"
                    >
                      Ngắt kết nối
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canManage && (
        <form
          onSubmit={handleConnectToken}
          className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <label className="workspace-label">
              Nền tảng tích hợp
              <CustomSelect
                size="sm"
                className="w-full"
                ariaLabel="Chọn nền tảng Connector"
                value={provider}
                onChange={(v) => setProvider(v as ProviderId)}
                options={Object.entries(PROVIDER_META).map(([k, v]) => ({
                  value: k,
                  label: v.label,
                }))}
              />
            </label>

            {provider === 'shopify_admin' && (
              <label className="workspace-label">
                Tên miền Shopify (*.myshopify.com)
                <input
                  required
                  type="text"
                  value={shopDomain}
                  onChange={(e) => setShopDomain(e.target.value)}
                  placeholder="my-store.myshopify.com"
                  className="workspace-input w-full"
                />
              </label>
            )}

            {(provider === 'meta_ads' || provider === 'tiktok_ads') && (
              <label className="workspace-label">
                {provider === 'meta_ads'
                  ? 'Ad Account ID (tùy chọn, VD: act_123)'
                  : 'TikTok Advertiser ID *'}
                <input
                  required={provider === 'tiktok_ads'}
                  type="text"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  placeholder={provider === 'meta_ads' ? 'act_123456789' : '7123456789'}
                  className="workspace-input w-full"
                />
              </label>
            )}

            {provider === 'amazon_sp_api' && (
              <label className="workspace-label">
                Khu vực SP-API
                <CustomSelect
                  size="sm"
                  className="w-full"
                  ariaLabel="Khu vực Amazon SP-API"
                  value={region}
                  onChange={setRegion}
                  options={[
                    { value: 'NA', label: 'North America (US/CA)' },
                    { value: 'EU', label: 'Europe (UK/EU)' },
                    { value: 'FE', label: 'Far East (AU/JP/SG)' },
                  ]}
                />
              </label>
            )}

            <label className="workspace-label sm:col-span-2 lg:col-span-1">
              API / Custom App / Refresh Token
              <input
                required
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder={meta.tokenPlaceholder}
                className="workspace-input w-full"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500">
              {meta.supportsOAuth
                ? oauthReady
                  ? 'OAuth App đã cấu hình sẵn trên máy chủ.'
                  : 'Chưa cấu hình OAuth App env — dùng Custom App / System User Token để kết nối ngay.'
                : 'Kết nối qua API Token / LWA Refresh Token được mã hóa AES-256-GCM.'}
            </span>
            <div className="flex flex-wrap gap-2">
              {meta.supportsOAuth && oauthReady && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartOAuth}
                  className="px-3 py-1.5 rounded-lg bg-indigo-700 text-white font-bold hover:bg-indigo-800 cursor-pointer"
                >
                  Kết nối qua OAuth 2.0
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="workspace-button"
              >
                {busy ? 'Đang kiểm tra…' : 'Xác thực & Lưu kết nối'}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
