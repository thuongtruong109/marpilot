import { parseAiConnection, type AiConnection } from '../ai-connection';

export function environmentAiConnection(
  env = process.env
): AiConnection | null {
  try {
    const provider = env.AI_PROVIDER || 'gemini';
    return parseAiConnection({
      provider,
      apiKey:
        env.AI_API_KEY || (provider === 'gemini' ? env.GEMINI_API_KEY : ''),
      model:
        env.AI_MODEL ||
        (provider === 'gemini' ? env.GEMINI_MODEL || 'gemini-4-hydrogen' : ''),
      baseUrl: env.AI_BASE_URL,
    });
  } catch {
    return null;
  }
}
