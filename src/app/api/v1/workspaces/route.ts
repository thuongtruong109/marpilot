import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import {
  createBusinessWorkspace,
  listOrganizationWorkspaces,
  withIdempotency,
} from '@/server/services/workspace-service';
import { boundedJson, RequestError, sameOrigin } from '@/lib/server/request-json';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import { recordApiTelemetry } from '@/infrastructure/telemetry/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    const actor = requireActor(request, 'workspace:read');
    const workspaces = listOrganizationWorkspaces(actor);
    const res = apiSuccess({ workspaces }, { requestId });
    recordApiTelemetry({
      route: 'GET /api/v1/workspaces',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/workspaces',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}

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
    const actor = requireActor(request, 'workspace:manage');
    let body: Record<string, unknown>;
    try {
      body = await boundedJson(request, 10 * 1024 * 1024, 15000);
    } catch (err) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: err instanceof Error ? err.message : 'JSON không hợp lệ.',
        status: err instanceof RequestError ? err.status : 400,
      });
    }

    const idempotencyKey = request.headers.get('idempotency-key');
    const result = withIdempotency(
      actor,
      'POST /api/v1/workspaces',
      idempotencyKey,
      () => ({
        statusCode: 201,
        data: {
          workspace: createBusinessWorkspace(
            actor,
            {
              name: String(body.name ?? ''),
              defaultRegion:
                typeof body.defaultRegion === 'string'
                  ? body.defaultRegion
                  : undefined,
              datasetMode:
                typeof body.datasetMode === 'string'
                  ? body.datasetMode
                  : undefined,
              initialSnapshot: body.initialSnapshot,
            },
            requestId
          ),
        },
      })
    );

    const res = apiSuccess(result.data, {
      requestId,
      status: result.statusCode,
      headers: result.replayed ? { 'X-Idempotent-Replay': 'true' } : {},
    });
    recordApiTelemetry({
      route: 'POST /api/v1/workspaces',
      status: result.statusCode,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/workspaces',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
