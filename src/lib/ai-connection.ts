export const AI_PROVIDERS = [
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'custom', label: 'Custom · OpenAI compatible' },
] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number]['value'];
export interface AiConnection {
  provider: AiProvider;
  apiKey: string;
  model: string;
  baseUrl?: string;
}
export function parseAiConnection(value: unknown): AiConnection {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Cấu hình AI không hợp lệ.');
  const v = value as Record<string, unknown>;
  if (!AI_PROVIDERS.some((p) => p.value === v.provider))
    throw new Error('Chọn provider AI.');
  if (
    typeof v.apiKey !== 'string' ||
    !v.apiKey.trim() ||
    v.apiKey.length > 2048 ||
    /[\x00-\x20\x7f]/.test(v.apiKey)
  )
    throw new Error('API key không hợp lệ.');
  if (
    typeof v.model !== 'string' ||
    !v.model.trim() ||
    v.model.length > 160 ||
    /[\x00-\x1f\x7f]/.test(v.model)
  )
    throw new Error('Nhập model hợp lệ.');
  const result: AiConnection = {
    provider: v.provider as AiProvider,
    apiKey: v.apiKey,
    model: v.model.trim(),
  };
  if (result.provider === 'custom') {
    let url: URL;
    try {
      url = new URL(String(v.baseUrl ?? ''));
    } catch {
      throw new Error('Nhập Base URL HTTPS của provider.');
    }
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (url.port && url.port !== '443')
    )
      throw new Error(
        'Base URL cần HTTPS, cổng 443, không chứa thông tin đăng nhập hoặc query.'
      );
    result.baseUrl = url.href.replace(/\/+$/, '');
  }
  return result;
}
