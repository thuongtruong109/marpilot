import { createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getBusinessDb, withImmediateTransaction } from '@/server/db/sqlite-store';
import { AppError } from '@/shared/errors/error-codes';

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;
const MAX_LOCKOUT_SECONDS = 3600;

function hashScope(value: string): string {
  return createHash('sha256').update(value.trim().toLowerCase()).digest('hex').slice(0, 32);
}

/**
 * Extracts client IP safely. Only trusts X-Forwarded-For when TRUST_PROXY=true.
 */
export function extractClientIp(request: NextRequest): string {
  const trustProxy = process.env.TRUST_PROXY === 'true';
  if (trustProxy) {
    const xff = request.headers.get('x-forwarded-for');
    if (xff) {
      const hops = xff
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const trustedCount = Math.max(
        1,
        Math.min(10, Number(process.env.TRUSTED_PROXY_COUNT) || 1)
      );
      const idx = Math.max(0, hops.length - trustedCount);
      const ip = hops[idx];
      if (ip && ip.length <= 64) return ip;
    }
    const realIp = request.headers.get('x-real-ip')?.trim();
    if (realIp && realIp.length <= 64) return realIp;
  }
  return 'direct';
}

function computeLockoutSeconds(attempts: number): number {
  const over = Math.max(0, attempts - MAX_ATTEMPTS);
  return Math.min(MAX_LOCKOUT_SECONDS, 60 * 2 ** Math.min(over, 6));
}

async function checkRedisLimit(
  scopeKey: string,
  now: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url?.startsWith('https://') || !token) {
    throw new AppError({
      code: 'INTERNAL_ERROR',
      message: 'Cấu hình Redis rate-limit không hợp lệ.',
      status: 503,
    });
  }
  const windowBucket = Math.floor(now / WINDOW_MS);
  const key = `marpilot:auth:${scopeKey}:${windowBucket}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([
      'EVAL',
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return n",
      1,
      key,
      WINDOW_MS,
    ]),
    signal: AbortSignal.timeout(4000),
    cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok || result.error || !Number.isSafeInteger(result.result)) {
    throw new AppError({
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Không thể xác nhận bộ giới hạn đăng nhập. Vui lòng thử lại sau.',
      status: 503,
    });
  }
  const attempts = Number(result.result);
  if (attempts > MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: computeLockoutSeconds(attempts),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function checkSqliteLimit(
  scopeKey: string,
  now: number
): { allowed: boolean; retryAfterSeconds: number } {
  const db = getBusinessDb();
  const nowIso = new Date(now).toISOString();

  return withImmediateTransaction(db, () => {
    const row = db
      .prepare(
        'SELECT attempts, window_start_ms, locked_until_ms FROM rate_limits WHERE scope_key = ?'
      )
      .get(scopeKey) as
      | { attempts: number; window_start_ms: number; locked_until_ms: number }
      | undefined;

    if (row && row.locked_until_ms > now) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((row.locked_until_ms - now) / 1000)
      );
      return { allowed: false, retryAfterSeconds };
    }

    const withinWindow = row && now - row.window_start_ms < WINDOW_MS;
    const nextAttempts = withinWindow ? row.attempts + 1 : 1;
    const windowStart = withinWindow ? row.window_start_ms : now;

    if (nextAttempts > MAX_ATTEMPTS) {
      const retryAfterSeconds = computeLockoutSeconds(nextAttempts);
      const lockedUntil = now + retryAfterSeconds * 1000;
      db.prepare(
        `INSERT INTO rate_limits (scope_key, attempts, window_start_ms, locked_until_ms, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(scope_key) DO UPDATE SET
           attempts = excluded.attempts,
           window_start_ms = excluded.window_start_ms,
           locked_until_ms = excluded.locked_until_ms,
           updated_at = excluded.updated_at`
      ).run(scopeKey, nextAttempts, windowStart, lockedUntil, nowIso);
      return { allowed: false, retryAfterSeconds };
    }

    db.prepare(
      `INSERT INTO rate_limits (scope_key, attempts, window_start_ms, locked_until_ms, updated_at)
       VALUES (?, ?, ?, 0, ?)
       ON CONFLICT(scope_key) DO UPDATE SET
         attempts = excluded.attempts,
         window_start_ms = excluded.window_start_ms,
         locked_until_ms = 0,
         updated_at = excluded.updated_at`
    ).run(scopeKey, nextAttempts, windowStart, nowIso);

    return { allowed: true, retryAfterSeconds: 0 };
  });
}

/**
 * Enforces per-IP and per-email auth rate limits (5 attempts / 15 min, progressive lockout).
 * Uses Upstash Redis if configured, otherwise durable SQLite `rate_limits` table.
 * Fails closed (503) if the rate-limit backend is unavailable.
 */
export async function enforceAuthRateLimit(input: {
  ip: string;
  email?: string;
  action: 'login' | 'register';
  now?: number;
}): Promise<void> {
  const now = input.now ?? Date.now();
  const scopes: string[] = [`${input.action}:ip:${hashScope(input.ip)}`];
  const normalizedEmail = input.email?.trim().toLowerCase();
  if (normalizedEmail) {
    scopes.push(`${input.action}:email:${hashScope(normalizedEmail)}`);
  }

  const useRedis = Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );

  for (const scope of scopes) {
    let result: { allowed: boolean; retryAfterSeconds: number };
    try {
      result = useRedis
        ? await checkRedisLimit(scope, now)
        : checkSqliteLimit(scope, now);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError({
        code: 'INTERNAL_ERROR',
        message: 'Bộ giới hạn đăng nhập tạm thời không khả dụng.',
        status: 503,
      });
    }

    if (!result.allowed) {
      throw new AppError({
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Quá nhiều lần thử ${input.action === 'login' ? 'đăng nhập' : 'đăng ký'}. Vui lòng thử lại sau ${result.retryAfterSeconds} giây.`,
        status: 429,
        details: { retryAfterSeconds: result.retryAfterSeconds },
      });
    }
  }
}

/**
 * Clears email rate-limit counter after a successful login.
 */
export function clearEmailAuthRateLimit(email: string): void {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;
  try {
    const db = getBusinessDb();
    db.prepare('DELETE FROM rate_limits WHERE scope_key = ?').run(
      `login:email:${hashScope(normalized)}`
    );
  } catch {
    // non-fatal cleanup
  }
}
