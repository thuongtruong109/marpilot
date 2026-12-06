import { GoogleGenAI, type GenerateContentParameters } from '@google/genai';
import type { AiConnection } from '../ai-connection';
import { postPublicJson } from './public-endpoint';

export async function generateAiContent(
  connection: AiConnection,
  parameters: GenerateContentParameters
): Promise<{ text: string }> {
  if (connection.provider === 'gemini') {
    const ai = new GoogleGenAI({
      apiKey: connection.apiKey,
      httpOptions: { timeout: 30000, retryOptions: { attempts: 1 } },
    });
    const result = await ai.models.generateContent({
      ...parameters,
      model: connection.model,
    });
    return { text: result.text ?? '' };
  }
  const json = parameters.config?.responseMimeType === 'application/json';
  const system = `${parameters.config?.systemInstruction ?? 'Respond clearly and concisely.'}${json ? `\nReturn only a JSON object with an items array. Each item must follow this specification: ${JSON.stringify(parameters.config?.responseSchema)}` : ''}`;
  const messages = [{ role: 'user', content: String(parameters.contents) }];
  const tokens = parameters.config?.maxOutputTokens ?? 1500;
  let result: any;
  if (connection.provider === 'anthropic') {
    result = await providerJson(
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': connection.apiKey, 'anthropic-version': '2023-06-01' },
      { model: connection.model, max_tokens: tokens, system, messages }
    );
    return {
      text: Array.isArray(result.content)
        ? result.content
            .filter(
              (part: any) =>
                part.type === 'text' && typeof part.text === 'string'
            )
            .map((part: any) => part.text)
            .join('\n')
        : '',
    };
  }
  const custom = connection.provider === 'custom';
  const base = custom ? connection.baseUrl! : 'https://api.openai.com/v1';
  const url = new URL(
    base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
  );
  const body = {
    model: connection.model,
    messages: [
      { role: custom ? 'system' : 'developer', content: system },
      ...messages,
    ],
    ...(custom ? { max_tokens: tokens } : { max_completion_tokens: tokens }),
    ...(json && !custom ? { response_format: { type: 'json_object' } } : {}),
  };
  const headers = {
    Authorization: `Bearer ${connection.apiKey}`,
    'Content-Type': 'application/json',
  };
  result = custom
    ? await postPublicJson(url, headers, body)
    : await providerJson(url.href, headers, body);
  const content = result.choices?.[0]?.message?.content;
  return { text: typeof content === 'string' ? content : '' };
}
async function providerJson(
  url: string,
  headers: Record<string, string>,
  body: unknown
) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(new Error('Provider request rejected'), {
      status: response.status,
    });
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty provider response');
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > 2 * 1024 * 1024) {
        await reader.cancel();
        throw new Error('Provider response too large');
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
