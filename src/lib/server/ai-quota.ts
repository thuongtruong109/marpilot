import { randomUUID } from 'node:crypto';

export class QuotaError extends Error {
  constructor(
    message: string,
    public status = 429,
    public retryAfter = 60
  ) {
    super(message);
  }
}
const local = new Map<string, { value: number; expires: number }>();
const active = new Map<string, number>();
const positive = (value: string | undefined, fallback: number, max: number) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, max) : fallback;
};
export const AI_BUDGET_SCRIPT = `
redis.call('ZREMRANGEBYSCORE', KEYS[3], '-inf', ARGV[1])
if tonumber(redis.call('GET', KEYS[1]) or '0') >= tonumber(ARGV[3]) then return {0, 60} end
if tonumber(redis.call('GET', KEYS[2]) or '0') >= tonumber(ARGV[4]) then return {0, 86400} end
if redis.call('ZCARD', KEYS[3]) >= tonumber(ARGV[5]) then return {0, 5} end
redis.call('INCR', KEYS[1]); redis.call('EXPIRE', KEYS[1], 120)
redis.call('INCR', KEYS[2]); redis.call('EXPIRE', KEYS[2], 172800)
redis.call('ZADD', KEYS[3], tonumber(ARGV[1]) + 120000, ARGV[2]); redis.call('EXPIRE', KEYS[3], 180)
return {1, 0}`;
async function redis(command: (string | number)[]) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url?.startsWith('https://') || !token)
    throw new QuotaError('Máy chủ chưa có bộ giới hạn AI bền vững.', 503);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || result.error) throw new Error('quota-provider');
    return result.result;
  } catch {
    throw new QuotaError(
      'Tạm dừng AI vì chưa xác nhận được hạn mức. Hãy thử lại sau.',
      503,
      30
    );
  }
}
export async function consumeLoginAttempt(now = Date.now()) {
  const key = `marpilot:login:${Math.floor(now / 60000)}`;
  if (process.env.UPSTASH_REDIS_REST_URL) {
    const result = await redis([
      'EVAL',
      "local n=redis.call('INCR',KEYS[1]); redis.call('EXPIRE',KEYS[1],120); return n",
      1,
      key,
    ]);
    if (!Number.isSafeInteger(result) || result > 10)
      throw new QuotaError('Quá nhiều lần đăng nhập. Thử lại sau một phút.');
  } else {
    if (!['development', 'test'].includes(process.env.NODE_ENV ?? ''))
      throw new QuotaError('Chưa cấu hình hạn mức đăng nhập.', 503);
    const record = local.get(key);
    const value = record && record.expires > now ? record.value + 1 : 1;
    local.set(key, { value, expires: now + 120000 });
    for (const [id, entry] of local) if (entry.expires < now) local.delete(id);
    if (value > 10)
      throw new QuotaError('Quá nhiều lần đăng nhập. Thử lại sau một phút.');
  }
}
export async function reserveAiCall(
  now = Date.now(),
  scope = 'server',
  personal = false
) {
  const minuteLimit = positive(process.env.AI_REQUESTS_PER_MINUTE, 5, 100);
  const dailyLimit = positive(process.env.AI_DAILY_REQUEST_LIMIT, 50, 10000);
  const concurrency = positive(process.env.AI_MAX_CONCURRENT, 2, 10);
  const id = `${scope}:${randomUUID()}`;
  const minuteKey = `marpilot:ai:${scope}:minute:${Math.floor(now / 60000)}`;
  const dayKey = `marpilot:ai:${scope}:day:${Math.floor(now / 86400000)}`;
  const activeKey = `marpilot:ai:${scope}:active`;
  if (process.env.UPSTASH_REDIS_REST_URL) {
    const result = await redis([
      'EVAL',
      AI_BUDGET_SCRIPT,
      3,
      minuteKey,
      dayKey,
      activeKey,
      now,
      id,
      minuteLimit,
      dailyLimit,
      concurrency,
    ]);
    if (
      !Array.isArray(result) ||
      result.length !== 2 ||
      ![0, 1].includes(result[0])
    )
      throw new QuotaError('Không xác nhận được hạn mức AI.', 503);
    if (result[0] !== 1)
      throw new QuotaError(
        'Đã đạt hạn mức AI hoặc số yêu cầu đồng thời.',
        429,
        Number(result[1]) || 60
      );
    return async () => {
      try {
        await redis(['ZREM', activeKey, id]);
      } catch {
        /* lease expires automatically */
      }
    };
  }
  if (
    !personal &&
    !['development', 'test'].includes(process.env.NODE_ENV ?? '')
  )
    throw new QuotaError(
      'AI yêu cầu cấu hình hạn mức bền vững trong production.',
      503
    );
  for (const [key, entry] of local) if (entry.expires < now) local.delete(key);
  for (const [key, expires] of active) if (expires < now) active.delete(key);
  const minute = local.get(minuteKey)?.value ?? 0,
    day = local.get(dayKey)?.value ?? 0;
  if (
    minute >= minuteLimit ||
    day >= dailyLimit ||
    [...active.keys()].filter((key) => key.startsWith(`${scope}:`)).length >=
      concurrency ||
    active.size >= 20
  )
    throw new QuotaError('Đã đạt hạn mức AI hoặc số yêu cầu đồng thời.');
  if (local.size >= 10000 && !local.has(dayKey))
    throw new QuotaError('Máy chủ đang bận. Thử lại sau.', 503);
  local.set(minuteKey, { value: minute + 1, expires: now + 120000 });
  local.set(dayKey, { value: day + 1, expires: now + 172800000 });
  active.set(id, now + 120000);
  return async () => {
    active.delete(id);
  };
}
