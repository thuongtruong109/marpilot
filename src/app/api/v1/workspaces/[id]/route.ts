import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import {
  getBusinessWorkspace,
  syncBusinessWorkspaceSnapshot,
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

export async function GET(request: NextRequest, context: RouteContext) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    const { id } = await context.params;
    const actor = requireActor(request, 'workspace:read');
    const workspace = getBusinessWorkspace(actor, id);
    const res = apiSuccess(
      { workspace },
      {
        requestId,
        headers: { ETag: `"v${workspace.version}"` },
      }
    );
    recordApiTelemetry({
      route: 'GET /api/v1/workspaces/[id]',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/workspaces/[id]',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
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
    const actor = requireActor(request, 'workspace:read');
    let body: Record<string, unknown>;
    try {
      body = await boundedJson(request, 16 * 1024 * 1024, 15000);
    } catch (err) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: err instanceof Error ? err.message : 'JSON không hợp lệ.',
        status: err instanceof RequestError ? err.status : 400,
      });
    }

    const ifMatch = request.headers.get('if-match')?.replace(/^"v|"$|^v/g, '');
    const expectedVersion =
      body.expectedVersion !== undefined
        ? Number(body.expectedVersion)
        : ifMatch
          ? Number(ifMatch)
          : NaN;

    const idempotencyKey = request.headers.get('idempotency-key');
    const result = withIdempotency(
      actor,
      `PUT /api/v1/workspaces/${id}`,
      idempotencyKey,
      () => {
        const updated = syncBusinessWorkspaceSnapshot(
          actor,
          id,
          {
            expectedVersion,
            snapshot:
              body.snapshot &&
              typeof body.snapshot === 'object' &&
              !Array.isArray(body.snapshot)
                ? (body.snapshot as Record<string, unknown>)
                : {},
            lockedThroughMonth:
              body.lockedThroughMonth === null
                ? null
                : typeof body.lockedThroughMonth === 'string'
                  ? body.lockedThroughMonth
                  : undefined,
            mutationSummary:
              typeof body.mutationSummary === 'string'
                ? body.mutationSummary
                : undefined,
          },
          requestId
        );
        return {
          statusCode: 200,
          data: { workspace: updated },
        };
      }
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
      route: 'PUT /api/v1/workspaces/[id]',
      status: result.statusCode,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'PUT /api/v1/workspaces/[id]',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
