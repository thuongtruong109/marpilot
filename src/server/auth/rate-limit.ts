import { createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getBusinessDb, withImmediateTransaction } from '@/server/db/sqlite-store';
import { AppError } from '@/shared/errors/error-codes';

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_PAIR_ATTEMPTS = 5;
const MAX_IP_SPRAY_ATTEMPTS = 30;
const MAX_DIRECT_IP_SPRAY_ATTEMPTS = 60;
const MAX_REGISTER_IP_ATTEMPTS = 5;
const MAX_LOCKOUT_SECONDS = 3600;

function hashScope(value: string): string {
  return createHash('sha256').update(value.trim().toLowerCase()).digest('hex').slice(0, 32);
}

interface RateLimitBucket {
  scopeKey: string;
  maxAttempts: number;
}

function buildRateLimitBuckets(input: {
  ip: string;
  email?: string;
  action: 'login' | 'register' | 'password_reset';
}): RateLimitBucket[] {
  const normalizedIp = input.ip.trim().toLowerCase() || 'direct';
  const normalizedEmail = input.email?.trim().toLowerCase() ?? '';
  const buckets: RateLimitBucket[] = [];

  if (input.action === 'login') {
    if (normalizedEmail) {
      // SEC-8: Primary lock is composite (IP + email) so:
      // 1. An attacker from another IP cannot lock out the legitimate user on their IP.
      // 2. One user mistyping on a shared NAT/direct IP cannot lock out colleagues.
      buckets.push({
        scopeKey: `login:pair:${hashScope(`${normalizedIp}|${normalizedEmail}`)}`,
        maxAttempts: MAX_PAIR_ATTEMPTS,
      });
    }
    // Secondary flood/spray protection per IP with a generous threshold
    buckets.push({
      scopeKey: `login:ip:${hashScope(normalizedIp)}`,
      maxAttempts:
        normalizedIp === 'direct'
          ? MAX_DIRECT_IP_SPRAY_ATTEMPTS
          : MAX_IP_SPRAY_ATTEMPTS,
    });
    return buckets;
  }

  if (input.action === 'password_reset') {
    if (normalizedEmail) {
      buckets.push({
        scopeKey: `reset:pair:${hashScope(`${normalizedIp}|${normalizedEmail}`)}`,
        maxAttempts: MAX_PAIR_ATTEMPTS,
      });
    }
    buckets.push({
      scopeKey: `reset:ip:${hashScope(normalizedIp)}`,
      maxAttempts: MAX_IP_SPRAY_ATTEMPTS,
    });
    return buckets;
  }

  // register
  buckets.push({
    scopeKey: `register:ip:${hashScope(normalizedIp)}`,
    maxAttempts: MAX_REGISTER_IP_ATTEMPTS,
  });
  if (normalizedEmail) {
    buckets.push({
      scopeKey: `register:pair:${hashScope(`${normalizedIp}|${normalizedEmail}`)}`,
      maxAttempts: MAX_REGISTER_IP_ATTEMPTS,
    });
  }
  return buckets;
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

function computeLockoutSeconds(attempts: number, maxAttempts: number): number {
  const over = Math.max(0, attempts - maxAttempts);
  return Math.min(MAX_LOCKOUT_SECONDS, 60 * 2 ** Math.min(over, 6));
}

async function checkRedisLimit(
  scopeKey: string,
  maxAttempts: number,
  now: number,
  increment: boolean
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
  const luaScript = increment
    ? "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return n"
    : "local n=redis.call('GET',KEYS[1]); if not n then return 0 end; return tonumber(n)";
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['EVAL', luaScript, 1, key, WINDOW_MS]),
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
  if (increment ? attempts > maxAttempts : attempts >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: computeLockoutSeconds(
        Math.max(attempts, maxAttempts + 1),
        maxAttempts
      ),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function checkSqliteLimit(
  scopeKey: string,
  maxAttempts: number,
  now: number,
  increment: boolean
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

    const withinWindow = Boolean(row && now - row.window_start_ms < WINDOW_MS);
    if (!increment) {
      if (withinWindow && row && row.attempts >= maxAttempts) {
        const retryAfterSeconds = computeLockoutSeconds(
          row.attempts + 1,
          maxAttempts
        );
        return { allowed: false, retryAfterSeconds };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const nextAttempts = withinWindow && row ? row.attempts + 1 : 1;
    const windowStart = withinWindow && row ? row.window_start_ms : now;

    if (nextAttempts > maxAttempts) {
      const retryAfterSeconds = computeLockoutSeconds(nextAttempts, maxAttempts);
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

async function runBuckets(
  input: {
    ip: string;
    email?: string;
    action: 'login' | 'register' | 'password_reset';
    now?: number;
  },
  increment: boolean
): Promise<void> {
  const now = input.now ?? Date.now();
  const buckets = buildRateLimitBuckets(input);
  const useRedis = Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );

  for (const bucket of buckets) {
    let result: { allowed: boolean; retryAfterSeconds: number };
    try {
      result = useRedis
        ? await checkRedisLimit(bucket.scopeKey, bucket.maxAttempts, now, increment)
        : checkSqliteLimit(bucket.scopeKey, bucket.maxAttempts, now, increment);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError({
        code: 'INTERNAL_ERROR',
        message: 'Bộ giới hạn đăng nhập tạm thời không khả dụng.',
        status: 503,
      });
    }

    if (!result.allowed) {
      const actionLabel =
        input.action === 'register'
          ? 'đăng ký'
          : input.action === 'password_reset'
            ? 'đặt lại mật khẩu'
            : 'đăng nhập';
      throw new AppError({
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Quá nhiều lần thử ${actionLabel}. Vui lòng thử lại sau ${result.retryAfterSeconds} giây.`,
        status: 429,
        details: { retryAfterSeconds: result.retryAfterSeconds },
      });
    }
  }
}

/**
 * Checks whether the (IP + email) pair or IP spray bucket is currently locked without incrementing.
 * Use before credential verification so valid logins do not consume failure quota.
 */
export async function assertAuthRateLimit(input: {
  ip: string;
  email?: string;
  action: 'login' | 'register' | 'password_reset';
  now?: number;
}): Promise<void> {
  await runBuckets(input, false);
}

/**
 * Records a failed auth attempt against the composite (IP + email) bucket and per-IP spray bucket.
 */
export async function recordAuthFailure(input: {
  ip: string;
  email?: string;
  action: 'login' | 'register' | 'password_reset';
  now?: number;
}): Promise<void> {
  const now = input.now ?? Date.now();
  const buckets = buildRateLimitBuckets(input);
  const useRedis = Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );
  for (const bucket of buckets) {
    try {
      if (useRedis) {
        await checkRedisLimit(bucket.scopeKey, bucket.maxAttempts, now, true);
      } else {
        checkSqliteLimit(bucket.scopeKey, bucket.maxAttempts, now, true);
      }
    } catch {
      // Non-fatal on failure recording; subsequent assertAuthRateLimit fails closed
    }
  }
}

/**
 * Enforces composite (IP + email) and per-IP spray rate limits in a single call.
 * Uses Upstash Redis if configured, otherwise durable SQLite `rate_limits` table.
 * Fails closed (503) if the rate-limit backend is unavailable.
 */
export async function enforceAuthRateLimit(input: {
  ip: string;
  email?: string;
  action: 'login' | 'register' | 'password_reset';
  now?: number;
}): Promise<void> {
  await runBuckets(input, true);
}

/**
 * Clears composite (IP + email) rate-limit counter after a successful login.
 */
export function clearAuthRateLimit(input: { ip: string; email: string }): void {
  const normalizedIp = input.ip.trim().toLowerCase() || 'direct';
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail) return;
  try {
    const db = getBusinessDb();
    db.prepare('DELETE FROM rate_limits WHERE scope_key = ?').run(
      `login:pair:${hashScope(`${normalizedIp}|${normalizedEmail}`)}`
    );
  } catch {
    // non-fatal cleanup
  }
}

/**
 * Clears all login rate-limit locks for an email (Owner/Admin unlock path for SEC-8)
 * or resets legacy per-email entries.
 */
export function clearEmailAuthRateLimit(email: string, ip?: string): void {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;
  try {
    const db = getBusinessDb();
    if (ip) {
      const normalizedIp = ip.trim().toLowerCase() || 'direct';
      db.prepare('DELETE FROM rate_limits WHERE scope_key = ?').run(
        `login:pair:${hashScope(`${normalizedIp}|${normalized}`)}`
      );
    } else {
      // Owner unlock: clear legacy email scope and all locked login buckets
      db.prepare(
        "DELETE FROM rate_limits WHERE scope_key = ? OR scope_key LIKE 'login:pair:%'"
      ).run(`login:email:${hashScope(normalized)}`);
    }
  } catch {
    // non-fatal cleanup
  }
}
