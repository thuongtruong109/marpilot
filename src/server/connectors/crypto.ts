import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { AppError } from '@/shared/errors/error-codes';

export interface EncryptedSecret {
  ciphertext: string;
  iv: string;
  tag: string;
}

let ephemeralDevKey: Buffer | null = null;
let warnedDevKey = false;

/**
 * Resolves the 32-byte AES-256-GCM encryption key for OAuth/API connector tokens.
 * In production, CONNECTOR_ENCRYPTION_KEY (64 hex chars = 32 bytes) is MANDATORY (fail-closed).
 * In non-production, generates an ephemeral per-process random key rather than a hardcoded static key.
 */
export function resolveConnectorEncryptionKey(env = process.env): Buffer {
  const raw = env.CONNECTOR_ENCRYPTION_KEY?.trim();
  if (raw) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
    const base64Buf = Buffer.from(raw, 'base64');
    if (base64Buf.length === 32) {
      return base64Buf;
    }
    throw new AppError({
      code: 'INTERNAL_ERROR',
      message:
        'CONNECTOR_ENCRYPTION_KEY không hợp lệ (cần 64 ký tự hex hoặc 32 byte base64).',
      status: 500,
    });
  }

  if (env.NODE_ENV === 'production') {
    throw new AppError({
      code: 'INTERNAL_ERROR',
      message:
        'Thiếu CONNECTOR_ENCRYPTION_KEY (32 byte hex/base64) để mã hóa token Connector trong production.',
      status: 503,
    });
  }

  if (!ephemeralDevKey) {
    ephemeralDevKey = randomBytes(32);
    if (!warnedDevKey && env.NODE_ENV !== 'test') {
      warnedDevKey = true;
      console.warn(
        '[marpilot] CONNECTOR_ENCRYPTION_KEY chưa được cấu hình; đang dùng khóa tạm ngẫu nhiên theo phiên dev (token sẽ không giải mã được sau khi khởi động lại).'
      );
    }
  }
  return ephemeralDevKey;
}

export function encryptConnectorSecret(
  plaintext: string,
  env = process.env
): EncryptedSecret {
  const key = resolveConnectorEncryptionKey(env);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  };
}

export function decryptConnectorSecret(
  secret: EncryptedSecret,
  env = process.env
): string {
  const key = resolveConnectorEncryptionKey(env);
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(secret.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(secret.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(secret.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export interface SignedOAuthStatePayload {
  provider: string;
  organizationId: string;
  workspaceId: string;
  userId: string;
  shopDomain?: string;
  nonce: string;
  exp: number;
}

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export function createSignedOAuthState(
  input: Omit<SignedOAuthStatePayload, 'nonce' | 'exp'>,
  now = Date.now(),
  env = process.env
): string {
  const key = resolveConnectorEncryptionKey(env);
  const payload: SignedOAuthStatePayload = {
    ...input,
    nonce: randomBytes(12).toString('base64url'),
    exp: now + OAUTH_STATE_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = createHmac('sha256', key).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySignedOAuthState(
  state: string,
  now = Date.now(),
  env = process.env
): SignedOAuthStatePayload {
  const parts = state.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Tham số OAuth state không hợp lệ.',
      status: 400,
    });
  }
  const [body, sig] = parts;
  const key = resolveConnectorEncryptionKey(env);
  const expected = createHmac('sha256', key).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new AppError({
      code: 'PERMISSION_DENIED',
      message: 'Chữ ký OAuth state không khớp (nghi ngờ CSRF).',
      status: 403,
    });
  }
  const parsed = JSON.parse(
    Buffer.from(body, 'base64url').toString('utf8')
  ) as SignedOAuthStatePayload;
  if (!parsed.exp || parsed.exp < now) {
    throw new AppError({
      code: 'AUTH_REQUIRED',
      message: 'Phiên ủy quyền OAuth đã hết hạn (quá 10 phút). Hãy thử lại.',
      status: 400,
    });
  }
  return parsed;
}

/**
 * Verifies Shopify Webhook HMAC-SHA256 header (`X-Shopify-Hmac-Sha256`, base64).
 */
export function verifyShopifyWebhookHmac(
  rawBody: string | Buffer,
  hmacHeader: string | null | undefined,
  secret: string
): boolean {
  if (!hmacHeader || !secret) return false;
  const computed = createHmac('sha256', secret)
    .update(rawBody)
    .digest('base64');
  const a = Buffer.from(hmacHeader.trim(), 'utf8');
  const b = Buffer.from(computed, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Verifies Meta Webhook HMAC-SHA256 header (`X-Hub-Signature-256`, `sha256=<hex>`).
 */
export function verifyMetaWebhookHmac(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  appSecret: string
): boolean {
  if (!signatureHeader || !appSecret) return false;
  const provided = signatureHeader.trim().replace(/^sha256=/i, '');
  const computed = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(computed, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Computes TikTok Shop Partner API request signature (HMAC-SHA256 over appSecret + path + sorted params + body + appSecret).
 */
export function signTikTokShopRequest(input: {
  appSecret: string;
  path: string;
  queryParams: Record<string, string>;
  rawBody?: string;
}): string {
  const sortedKeys = Object.keys(input.queryParams)
    .filter((k) => k !== 'sign' && k !== 'access_token')
    .sort();
  let base = input.path;
  for (const k of sortedKeys) {
    base += `${k}${input.queryParams[k]}`;
  }
  if (input.rawBody) {
    base += input.rawBody;
  }
  const wrapped = `${input.appSecret}${base}${input.appSecret}`;
  return createHmac('sha256', input.appSecret).update(wrapped).digest('hex');
}

export function sha256Hex(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}
