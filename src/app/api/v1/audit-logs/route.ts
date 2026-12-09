import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import {
  getBusinessWorkspace,
  listOrganizationAuditLogs,
} from '@/server/services/workspace-service';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import { recordApiTelemetry } from '@/infrastructure/telemetry/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    const actor = requireActor(request, 'workspace:read');
    const workspaceId = request.nextUrl.searchParams.get('workspaceId') ?? '';
    if (workspaceId) {
      getBusinessWorkspace(actor, workspaceId);
    }
    const limit = Number(request.nextUrl.searchParams.get('limit') ?? 50);
    const logs = listOrganizationAuditLogs(
      actor,
      workspaceId || undefined,
      Number.isFinite(limit) ? limit : 50
    );
    const res = apiSuccess({ logs }, { requestId });
    recordApiTelemetry({
      route: 'GET /api/v1/audit-logs',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/audit-logs',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
