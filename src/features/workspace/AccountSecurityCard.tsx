'use client';

import { useState } from 'react';
import { SectionTitle } from '@/components/ui/SectionTitle';

interface AccountSecurityCardProps {
  totpEnabled: boolean;
  onTotpChange: (enabled: boolean) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function AccountSecurityCard({
  totpEnabled,
  onTotpChange,
  onNotify,
}: AccountSecurityCardProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // TOTP 2FA state
  const [setupSecret, setSetupSecret] = useState('');
  const [setupUri, setSetupUri] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/auth', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change_password',
          currentPassword,
          newPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      setCurrentPassword('');
      setNewPassword('');
      onNotify(
        `Đã đổi mật khẩu thành công (thu hồi ${json.data?.revokedOtherSessions ?? 0} phiên thiết bị khác).`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không đổi được mật khẩu.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleBeginTotp() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/auth', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'totp_setup' }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      setSetupSecret(String(json.data.secret ?? ''));
      setSetupUri(String(json.data.otpAuthUri ?? ''));
      setTotpCode('');
      onNotify('Đã tạo khóa bí mật 2FA. Quét/nhập vào ứng dụng Authenticator rồi nhập mã 6 số để kích hoạt.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không khởi tạo được 2FA.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmTotp(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/auth', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'totp_confirm', code: totpCode }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      setSetupSecret('');
      setSetupUri('');
      setTotpCode('');
      onTotpChange(true);
      onNotify('Đã kích hoạt xác thực 2 bước (TOTP 2FA) cho tài khoản.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Mã TOTP 6 số không khớp.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDisableTotp(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/auth', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'totp_disable',
          currentPassword: disablePassword,
          code: totpCode,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `HTTP ${res.status}`);
      }
      setDisablePassword('');
      setTotpCode('');
      onTotpChange(false);
      onNotify('Đã tắt xác thực 2 bước (2FA).');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không tắt được 2FA.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SectionTitle
            as="h3"
            icon="shield"
            className="text-sm font-bold text-slate-900"
          >
            Bảo mật Tài khoản (Mật khẩu &amp; 2FA TOTP)
          </SectionTitle>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold mono border ${
              totpEnabled
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {totpEnabled ? '2FA ĐANG BẬT' : '2FA CHƯA BẬT'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-800 hover:bg-slate-200 transition cursor-pointer"
        >
          {open ? 'Thu gọn' : 'Quản lý mật khẩu & 2FA'}
        </button>
      </div>

      {open && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          {/* Change Password */}
          <form onSubmit={handleChangePassword} className="space-y-2.5">
            <div className="font-bold text-slate-800">Đổi mật khẩu</div>
            <input
              required
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Mật khẩu hiện tại…"
              aria-label="Mật khẩu hiện tại"
              className="workspace-input w-full"
            />
            <input
              required
              type="password"
              minLength={10}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mật khẩu mới (≥ 10 ký tự)…"
              aria-label="Mật khẩu mới"
              className="workspace-input w-full"
            />
            <button
              type="submit"
              disabled={busy}
              className="workspace-button"
            >
              Cập nhật mật khẩu
            </button>
          </form>

          {/* 2FA TOTP */}
          <div className="space-y-2.5">
            <div className="font-bold text-slate-800">
              Xác thực 2 bước (TOTP RFC 6238)
            </div>
            {!totpEnabled ? (
              !setupSecret ? (
                <div className="space-y-2">
                  <p className="text-slate-600">
                    Khuyến nghị bật 2FA cho vai trò Owner và Admin bằng Google
                    Authenticator, 1Password hoặc Authy.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleBeginTotp}
                    className="workspace-button"
                  >
                    Thiết lập 2FA TOTP
                  </button>
                </div>
              ) : (
                <form onSubmit={handleConfirmTotp} className="space-y-2">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 space-y-1">
                    <div className="text-slate-500">Khóa bí mật Base32:</div>
                    <code className="block font-bold text-teal-800 break-all select-all">
                      {setupSecret}
                    </code>
                    <div className="text-slate-500 truncate" title={setupUri}>
                      URI: <span className="mono">{setupUri}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="Nhập mã 6 số…"
                      aria-label="Mã xác thực TOTP 6 số"
                      className="workspace-input flex-1 mono"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="workspace-button shrink-0"
                    >
                      Kích hoạt 2FA
                    </button>
                  </div>
                </form>
              )
            ) : (
              <form onSubmit={handleDisableTotp} className="space-y-2">
                <p className="text-emerald-800">
                  2FA đang bảo vệ tài khoản này khi đăng nhập.
                </p>
                <input
                  required
                  type="password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  placeholder="Mật khẩu hiện tại để tắt 2FA…"
                  aria-label="Mật khẩu hiện tại để tắt 2FA"
                  className="workspace-input w-full"
                />
                <div className="flex gap-2">
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="Mã TOTP 6 số…"
                    aria-label="Mã TOTP 6 số để tắt 2FA"
                    className="workspace-input flex-1 mono"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3 py-1.5 rounded-lg font-semibold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                  >
                    Tắt 2FA
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
