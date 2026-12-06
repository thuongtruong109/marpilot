'use client';

import { useEffect, useState } from 'react';

export function AiAccessPanel() {
  const [state, setState] = useState<{
    enabled: boolean;
    authenticated: boolean;
  } | null>(null);
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/session', { cache: 'no-store', signal: controller.signal })
      .then((response) => response.json())
      .then(setState)
      .catch(() => {});
    return () => controller.abort();
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/session', {
        method: state?.authenticated ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: state?.authenticated ? undefined : JSON.stringify({ password }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Không xác nhận được quyền AI.');
      setState((previous) => ({
        enabled: previous?.enabled ?? false,
        authenticated: data.authenticated,
      }));
      setMessage(
        data.authenticated
          ? 'Đã đăng nhập quyền dùng AI trên trình duyệt này.'
          : 'Đã đăng xuất AI.'
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Không kết nối được máy chủ.'
      );
    } finally {
      setPassword('');
      setBusy(false);
    }
  }
  return (
    <section className="rounded-xl border border-slate-200 p-4 space-y-3">
      <h3 className="text-sm font-bold">Quyền sử dụng AI máy chủ</h3>
      <p className="text-xs text-slate-500">
        {!state
          ? 'Đang kiểm tra cấu hình…'
          : !state.enabled
            ? 'AI đang khóa. Quản trị viên cần cấu hình khóa API, mật khẩu, khóa phiên và hạn mức máy chủ.'
            : state.authenticated
              ? 'Phiên AI đang hoạt động. Yêu cầu chịu hạn mức của máy chủ.'
              : 'Nhập mật khẩu truy cập AI của bản triển khai này.'}
      </p>
      {state?.enabled && (
        <form onSubmit={submit} className="flex flex-wrap gap-2">
          {!state.authenticated && (
            <input
              type="password"
              autoComplete="current-password"
              aria-label="Mật khẩu truy cập AI"
              className="workspace-input min-w-0 flex-1"
              value={password}
              maxLength={256}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          )}
          <button className="workspace-button" disabled={busy} type="submit">
            {busy
              ? 'Đang xác nhận…'
              : state.authenticated
                ? 'Đăng xuất AI'
                : 'Đăng nhập AI'}
          </button>
        </form>
      )}
      {message && (
        <p role="status" className="text-xs text-teal-700">
          {message}
        </p>
      )}
      <p className="text-[11px] text-slate-500">
        Quyền này kiểm soát API AI. Workspace trên thiết bị vẫn thuộc bộ nhớ
        trình duyệt; chưa đồng bộ tài khoản đa thiết bị.
      </p>
    </section>
  );
}
