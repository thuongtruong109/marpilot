import {
  createHmac,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { environmentAiConnection } from './ai-environment';

export const AI_COOKIE = 'marpilot_ai_session';
const SESSION_SECONDS = 8 * 3600;
export function aiConfiguration(env = process.env) {
  const credentials =
    !!environmentAiConnection(env) &&
    (env.AI_ACCESS_PASSWORD?.length ?? 0) >= 16 &&
    (env.AI_ACCESS_PASSWORD?.length ?? 0) <= 256 &&
    (env.AI_SESSION_SECRET?.length ?? 0) >= 32;
  let durableQuota = false;
  try {
    durableQuota =
      new URL(env.UPSTASH_REDIS_REST_URL ?? '').protocol === 'https:' &&
      !!env.UPSTASH_REDIS_REST_TOKEN;
  } catch {
    /* invalid configuration keeps AI disabled */
  }
  const quota =
    ['development', 'test'].includes(env.NODE_ENV ?? '') || durableQuota;
  return {
    configured: credentials,
    quotaReady: quota,
    enabled: credentials && quota,
  };
}
function signature(value: string, secret: string) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}
function equal(a: string, b: string) {
  const first = Buffer.from(a),
    second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}
export function matchesPassword(password: unknown, expected: string) {
  return (
    typeof password === 'string' &&
    password.length <= 256 &&
    equal(
      createHash('sha256').update(password).digest('hex'),
      createHash('sha256').update(expected).digest('hex')
    )
  );
}
export function issueAiSession(secret: string, now = Date.now()) {
  const payload = Buffer.from(
    JSON.stringify({
      aud: 'marpilot-ai',
      exp: Math.floor(now / 1000) + SESSION_SECONDS,
      nonce: randomBytes(24).toString('base64url'),
    })
  ).toString('base64url');
  return `${payload}.${signature(payload, secret)}`;
}
export function verifyAiSession(
  token: string | undefined,
  secret: string | undefined,
  now = Date.now()
) {
  if (!token || !secret || secret.length < 32 || token.length > 1000)
    return false;
  const [payload, signed, extra] = token.split('.');
  if (
    !payload ||
    !signed ||
    extra ||
    !equal(signature(payload, secret), signed)
  )
    return false;
  try {
    const value = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );
    return (
      value.aud === 'marpilot-ai' &&
      Number.isSafeInteger(value.exp) &&
      value.exp > Math.floor(now / 1000) &&
      value.exp <= Math.floor(now / 1000) + SESSION_SECONDS &&
      typeof value.nonce === 'string'
    );
  } catch {
    return false;
  }
}
export const aiCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
  maxAge: SESSION_SECONDS,
};
