import { timingSafeEqual } from 'node:crypto';
import { NextRequest } from 'next/server';
import { getOperationalMetricsSnapshot } from '@/infrastructure/telemetry/logger';
import { hasPermission, resolveAuthenticatedActor } from '@/server/auth/rbac';
import { checkDatabaseHealth } from '@/server/db/sqlite-store';
import { AppError, apiFailure, apiSuccess } from '@/shared/errors/error-codes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function verifyMetricsToken(request: NextRequest): boolean {
  const expected = process.env.METRICS_BEARER_TOKEN?.trim();
  if (!expected || expected.length < 16) return false;
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return false;
  const candidate = Buffer.from(header.slice(7).trim(), 'utf8');
  const target = Buffer.from(expected, 'utf8');
  return candidate.length === target.length && timingSafeEqual(candidate, target);
}

export function GET(request: NextRequest) {
  try {
    if (process.env.NODE_ENV === 'production') {
      const actor = resolveAuthenticatedActor(request);
      const allowedByRole = Boolean(
        actor && hasPermission(actor.role, 'workspace:manage')
      );
      if (!allowedByRole && !verifyMetricsToken(request)) {
        throw new AppError({
          code: 'AUTH_REQUIRED',
          message:
            'Endpoint metrics trong môi trường production yêu cầu quyền Owner/Admin hoặc METRICS_BEARER_TOKEN.',
          status: 401,
        });
      }
    }

    const dbHealth = checkDatabaseHealth();
    return apiSuccess({
      telemetry: getOperationalMetricsSnapshot(),
      database: {
        ok: dbHealth.ok,
        latencyMs: dbHealth.latencyMs,
      },
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return apiFailure(err);
  }
}
