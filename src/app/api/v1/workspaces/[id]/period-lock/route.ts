import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import {
  setWorkspacePeriodLock,
  withIdempotency,
} from '@/server/services/workspace-service';
import { boundedJson, RequestError, sameOrigin } from '@/lib/server/request-json';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import { recordApiTelemetry } from '@/infrastructure/telemetry/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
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
    const { id } = await context.params;
    const actor = requireActor(request, 'finance:approve');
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

    const lockedThroughMonth =
      body.lockedThroughMonth === null || body.lockedThroughMonth === ''
        ? null
        : typeof body.lockedThroughMonth === 'string'
          ? body.lockedThroughMonth.trim()
          : undefined;
    if (lockedThroughMonth === undefined) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Cần cung cấp lockedThroughMonth (YYYY-MM hoặc null).',
      });
    }

    const idempotencyKey = request.headers.get('idempotency-key');
    const result = withIdempotency(
      actor,
      `POST /api/v1/workspaces/${id}/period-lock`,
      idempotencyKey,
      () => ({
        statusCode: 200,
        data: {
          workspace: setWorkspacePeriodLock(
            actor,
            id,
            {
              lockedThroughMonth,
              reason: String(body.reason ?? ''),
            },
            requestId
          ),
        },
      })
    );

    const res = apiSuccess(result.data, {
      requestId,
      status: result.statusCode,
      headers: {
        ETag: `"v${result.data.workspace.version}"`,
        ...(result.replayed ? { 'X-Idempotent-Replay': 'true' } : {}),
      },
    });
    recordApiTelemetry({
      route: 'POST /api/v1/workspaces/[id]/period-lock',
      status: result.statusCode,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/workspaces/[id]/period-lock',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
