import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import {
  createBusinessJob,
  listBusinessJobs,
  withIdempotency,
  type BusinessJobType,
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
    const workspaceId = request.nextUrl.searchParams.get('workspaceId')?.trim();
    if (!workspaceId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Tham số workspaceId là bắt buộc.',
      });
    }
    const limitParam = Number(request.nextUrl.searchParams.get('limit') ?? '30');
    const jobs = listBusinessJobs(
      actor,
      workspaceId,
      Number.isFinite(limitParam) ? limitParam : 30
    );
    const res = apiSuccess({ jobs }, { requestId });
    recordApiTelemetry({
      route: 'GET /api/v1/jobs',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/jobs',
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
    const actor = requireActor(request, 'automation:run');
    let body: Record<string, unknown>;
    try {
      body = await boundedJson(request, 256 * 1024, 8000);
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

    const idempotencyKey = request.headers.get('idempotency-key');
    const result = withIdempotency(
      actor,
      'POST /api/v1/jobs',
      idempotencyKey,
      () => {
        const job = createBusinessJob(
          actor,
          {
            workspaceId,
            type: String(body.type ?? 'analysis') as BusinessJobType,
            payload:
              body.payload &&
              typeof body.payload === 'object' &&
              !Array.isArray(body.payload)
                ? (body.payload as Record<string, unknown>)
                : {},
            deferExecution: body.deferExecution === true,
          },
          requestId
        );
        return {
          statusCode: 201,
          data: { job },
        };
      }
    );

    const res = apiSuccess(result.data, {
      requestId,
      status: result.statusCode,
      headers: result.replayed ? { 'X-Idempotent-Replay': 'true' } : undefined,
    });
    recordApiTelemetry({
      route: 'POST /api/v1/jobs',
      status: result.statusCode,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/jobs',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
