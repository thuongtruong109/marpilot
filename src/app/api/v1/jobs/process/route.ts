import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import { processQueuedBusinessJobs } from '@/server/services/workspace-service';
import { boundedJson, RequestError, sameOrigin } from '@/lib/server/request-json';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import { recordApiTelemetry } from '@/infrastructure/telemetry/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    if (!sameOrigin(request)) {
      throw new AppError({
        code: 'PERMISSION_DENIED',
        message: 'Nguồn yêu cầu (Origin) không hợp lệ.',
        status: 403,
      });
    }
    const actor = requireActor(request, 'automation:run');
    let body: Record<string, unknown>;
    try {
      body = await boundedJson(request, 4096);
    } catch (err) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: err instanceof Error ? err.message : 'JSON không hợp lệ.',
        status: err instanceof RequestError ? err.status : 400,
      });
    }

    const workspaceId =
      typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
    if (!workspaceId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Trường workspaceId là bắt buộc.',
      });
    }

    const result = processQueuedBusinessJobs(actor, workspaceId, requestId);
    const res = apiSuccess(result, { requestId });
    recordApiTelemetry({
      route: 'POST /api/v1/jobs/process',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/jobs/process',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
