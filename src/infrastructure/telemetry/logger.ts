const SENSITIVE_KEYS = new Set([
  'apikey',
  'api_key',
  'password',
  'passwordhash',
  'password_hash',
  'secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'cookie',
  'set-cookie',
  'authorization',
  'x-api-key',
]);

export function redactSecrets(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[MaxDepth]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/Bearer\s+[A-Za-z0-9._\-+/=]+/gi, 'Bearer [REDACTED]')
      .replace(/AIzaSy[A-Za-z0-9_-]{20,}/g, '[REDACTED_KEY]')
      .replace(/sk-(?:proj-|ant-)?[A-Za-z0-9_-]{16,}/g, '[REDACTED_KEY]');
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSecrets(item, depth + 1));
  }
  const output: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase().replace(/[^a-z0-9_]/g, ''))) {
      output[k] = '[REDACTED]';
    } else {
      output[k] = redactSecrets(v, depth + 1);
    }
  }
  return output;
}

interface OperationalTelemetryState {
  startedAt: string;
  requestsTotal: number;
  requestsByRoute: Record<string, number>;
  errorsByCode: Record<string, number>;
  latencySamplesMs: number[];
}

const telemetry: OperationalTelemetryState = {
  startedAt: new Date().toISOString(),
  requestsTotal: 0,
  requestsByRoute: {},
  errorsByCode: {},
  latencySamplesMs: [],
};

export function recordApiTelemetry(input: {
  route: string;
  status: number;
  durationMs: number;
  errorCode?: string;
  requestId: string;
  action?: string;
}) {
  telemetry.requestsTotal += 1;
  telemetry.requestsByRoute[input.route] =
    (telemetry.requestsByRoute[input.route] ?? 0) + 1;
  if (input.errorCode) {
    telemetry.errorsByCode[input.errorCode] =
      (telemetry.errorsByCode[input.errorCode] ?? 0) + 1;
  }
  if (Number.isFinite(input.durationMs) && input.durationMs >= 0) {
    telemetry.latencySamplesMs.push(Math.round(input.durationMs));
    if (telemetry.latencySamplesMs.length > 500) {
      telemetry.latencySamplesMs.shift();
    }
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return sorted[idx];
}

export function getOperationalMetricsSnapshot() {
  const sorted = [...telemetry.latencySamplesMs].sort((a, b) => a - b);
  const totalErrors = Object.values(telemetry.errorsByCode).reduce(
    (sum, count) => sum + count,
    0
  );
  return {
    startedAt: telemetry.startedAt,
    uptimeSeconds: Math.floor(process.uptime()),
    requestsTotal: telemetry.requestsTotal,
    errorsTotal: totalErrors,
    errorRatePct:
      telemetry.requestsTotal > 0
        ? Number(((totalErrors / telemetry.requestsTotal) * 100).toFixed(2))
        : 0,
    latencyMs: {
      samples: sorted.length,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      max: sorted.at(-1) ?? 0,
    },
    requestsByRoute: { ...telemetry.requestsByRoute },
    errorsByCode: { ...telemetry.errorsByCode },
    memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
  };
}

export function logStructured(
  level: 'info' | 'warn' | 'error',
  event: string,
  payload: Record<string, unknown>
) {
  const sanitized = redactSecrets({
    timestamp: new Date().toISOString(),
    level,
    event,
    ...payload,
  });
  const serialized = JSON.stringify(sanitized);
  if (level === 'error') console.error(serialized);
  else if (level === 'warn') console.warn(serialized);
  else console.info(serialized);
}
