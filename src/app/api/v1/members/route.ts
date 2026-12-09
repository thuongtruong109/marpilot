import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor, type WorkspaceRole } from '@/server/auth/rbac';
import {
  addOrganizationMember,
  listOrganizationMembers,
  removeOrganizationMember,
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
    const actor = requireActor(request, 'members:read');
    const members = listOrganizationMembers(actor);
    const res = apiSuccess({ members }, { requestId });
    recordApiTelemetry({
      route: 'GET /api/v1/members',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/members',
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
    const actor = requireActor(request, 'members:manage');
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

    const idempotencyKey = request.headers.get('idempotency-key');
    const result = withIdempotency(
      actor,
      'POST /api/v1/members',
      idempotencyKey,
      () => ({
        statusCode: 201,
        data: {
          member: addOrganizationMember(
            actor,
            {
              email: String(body.email ?? ''),
              displayName: String(body.displayName ?? ''),
              password: String(body.password ?? ''),
              role: String(body.role ?? 'viewer') as WorkspaceRole,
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
      route: 'POST /api/v1/members',
      status: result.statusCode,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/members',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}

export async function DELETE(request: NextRequest) {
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
    const actor = requireActor(request, 'members:manage');
    const userId = request.nextUrl.searchParams.get('userId')?.trim() ?? '';
    if (!userId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Thiếu tham số userId cần xóa.',
      });
    }
    const result = removeOrganizationMember(actor, userId, requestId);
    const res = apiSuccess(result, { requestId });
    recordApiTelemetry({
      route: 'DELETE /api/v1/members',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'DELETE /api/v1/members',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
