'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Eye, EyeOff, PlugZap, Unplug } from 'lucide-react';
import {
  AI_PROVIDERS,
  parseAiConnection,
  type AiProvider,
} from '@/lib/ai-connection';
import {
  fetchAi,
  setAiConnection,
  useAiConnection,
} from '@/hooks/useAiConnection';
import { CustomSelect } from '../ui/CustomControls';
import { SectionTitle } from '../ui/SectionTitle';

export function AiAccessPanel() {
  const active = useAiConnection();
  const [state, setState] = useState<{
    enabled: boolean;
    authenticated: boolean;
  } | null>(null);
  const [provider, setProvider] = useState<AiProvider>(
    active?.provider ?? 'gemini'
  );
  const [model, setModel] = useState(active?.model ?? '');
  const [baseUrl, setBaseUrl] = useState(active?.baseUrl ?? '');
  const [key, setKey] = useState('');
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/session', { cache: 'no-store', signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(setState)
      .catch(() => {});
    return () => {
      controller.abort();
      pending.current?.abort();
    };
  }, []);
  async function connect(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    const controller = new AbortController();
    pending.current = controller;
    try {
      const connection = parseAiConnection({
        provider,
        model,
        apiKey: key.trim(),
        baseUrl,
      });
      const response = await fetchAi(
        {
          method: 'POST',
          body: JSON.stringify({ action: 'test' }),
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(40000),
          ]),
        },
        connection
      );
      const data = await response.json();
      if (!response.ok || !data.ok || !data.text?.trim())
        throw new Error(
          data.error || 'Provider chưa trả lời. Kiểm tra model và API key.'
        );
      if (controller.signal.aborted) return;
      setAiConnection(connection);
      setKey('');
      setVisible(false);
      setResult({
        ok: true,
        text: `Đã kết nối ${AI_PROVIDERS.find((p) => p.value === provider)?.label} · ${model}.`,
      });
    } catch (error) {
      if (!controller.signal.aborted)
        setResult({
          ok: false,
          text:
            error instanceof Error
              ? error.message
              : 'Không kết nối được provider.',
        });
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function serverSession(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch('/api/session', {
        method: state?.authenticated ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: state?.authenticated ? undefined : JSON.stringify({ password }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Không đăng nhập được AI máy chủ.');
      setState((previous) => ({
        enabled: previous?.enabled ?? false,
        authenticated: data.authenticated,
      }));
      if (data.authenticated) setAiConnection(null);
      setResult({
        ok: true,
        text: data.authenticated
          ? 'Đã chọn kết nối AI máy chủ.'
          : 'Đã đăng xuất AI máy chủ.',
      });
    } catch (error) {
      setResult({
        ok: false,
        text:
          error instanceof Error
            ? error.message
            : 'Không kết nối được máy chủ.',
      });
    } finally {
      setPassword('');
      setBusy(false);
    }
  }
  return (
    <section
      data-print-exclude
      className="rounded-xl border border-slate-200 p-4 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <SectionTitle icon="plug" className="text-sm font-bold text-slate-900">
          Kết nối AI
        </SectionTitle>
        {active && (
          <span className="inline-flex items-center gap-1 text-[11px] text-teal-700 font-semibold">
            <Check className="h-3.5 w-3.5" />
            Đã kết nối
          </span>
        )}
      </div>
      {active && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-teal-50 p-3 text-xs text-teal-800">
          <span>
            {AI_PROVIDERS.find((p) => p.value === active.provider)?.label} ·{' '}
            {active.model}
          </span>
          <button
            type="button"
            disabled={busy}
            className="inline-flex items-center gap-1 font-semibold"
            onClick={() => {
              setAiConnection(null);
              setResult(null);
              setKey('');
            }}
          >
            <Unplug className="h-3.5 w-3.5" />
            Ngắt kết nối
          </button>
        </div>
      )}
      <form onSubmit={connect} className="space-y-3">
        <fieldset disabled={busy} className="space-y-3 min-w-0">
          <label className="workspace-label">
            Provider
            <CustomSelect
              ariaLabel="Provider AI"
              size="sm"
              className="w-full"
              value={provider}
              options={AI_PROVIDERS.map((p) => ({ ...p }))}
              onChange={(value) => {
                setProvider(value);
                setModel('');
                setResult(null);
              }}
            />
          </label>
          {provider === 'custom' && (
            <label className="workspace-label">
              Base URL
              <input
                className="workspace-input w-full"
                type="url"
                aria-label="Base URL AI"
                placeholder="https://api.example.com/v1"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                required
                maxLength={1000}
              />
              <span className="text-[11px]">
                Endpoint HTTPS công khai, tương thích Chat Completions.
              </span>
            </label>
          )}
          <label className="workspace-label">
            Model
            <input
              className="workspace-input w-full"
              aria-label="Model AI"
              placeholder="Tên model được tài khoản của bạn cấp quyền"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              maxLength={160}
              required
            />
          </label>
          <label className="workspace-label">
            API key
            <div className="flex gap-2">
              <input
                className="workspace-input flex-1 w-full"
                type={visible ? 'text' : 'password'}
                aria-label="API key AI"
                autoComplete="off"
                spellCheck={false}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={
                  active
                    ? 'Nhập key mới để đổi kết nối'
                    : 'Nhập API key của provider'
                }
                maxLength={2048}
                required
              />
              <button
                type="button"
                className="workspace-icon-button"
                aria-label={visible ? 'Ẩn API key' : 'Hiện API key'}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                {visible ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">
              API key chỉ giữ trong tab hiện tại.
            </p>
            <button
              type="submit"
              className="workspace-button inline-flex items-center gap-1.5"
              disabled={!key.trim() || !model.trim()}
            >
              <PlugZap className="h-3.5 w-3.5" />
              {busy ? 'Đang kết nối…' : 'Kiểm tra & kết nối'}
            </button>
          </div>
        </fieldset>
      </form>
      <details className="border-t border-slate-200 pt-3 text-xs">
        <summary className="cursor-pointer font-semibold text-slate-600">
          Dùng cấu hình máy chủ (.env)
        </summary>
        {state?.enabled ? (
          <form onSubmit={serverSession} className="flex flex-wrap gap-2 mt-3">
            {!state.authenticated && (
              <input
                type="password"
                aria-label="Mật khẩu truy cập AI"
                className="workspace-input flex-1"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={256}
                required
                placeholder="Mật khẩu AI máy chủ"
              />
            )}
            <button className="workspace-button" type="submit" disabled={busy}>
              {state.authenticated ? 'Đăng xuất AI máy chủ' : 'Dùng AI máy chủ'}
            </button>
          </form>
        ) : (
          <p className="mt-2 text-slate-500">
            {state ? 'Chưa có cấu hình máy chủ.' : 'Đang kiểm tra…'}
          </p>
        )}
      </details>
      {result && (
        <p
          role={result.ok ? 'status' : 'alert'}
          className={`text-xs ${result.ok ? 'text-teal-700' : 'text-rose-700'}`}
        >
          {result.text}
        </p>
      )}
    </section>
  );
}
