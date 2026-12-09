import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import {
  BIZ_SESSION_COOKIE,
  bizCookieOptions,
  loginBusinessUser,
  registerOrganizationOwner,
  resolveAuthenticatedActor,
  revokeSessionByRequest,
} from '@/server/auth/rbac';
import { listOrganizationWorkspaces } from '@/server/services/workspace-service';
import { boundedJson, RequestError, sameOrigin } from '@/lib/server/request-json';
import { consumeLoginAttempt, QuotaError } from '@/lib/server/ai-quota';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import {
  logStructured,
  recordApiTelemetry,
} from '@/infrastructure/telemetry/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    const actor = resolveAuthenticatedActor(request);
    const workspaces = actor ? listOrganizationWorkspaces(actor) : [];
    const res = apiSuccess(
      {
        authenticated: Boolean(actor),
        actor,
        workspaces,
      },
      { requestId }
    );
    recordApiTelemetry({
      route: 'GET /api/v1/auth',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/auth',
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

    let body: Record<string, unknown>;
    try {
      body = await boundedJson(request, 8192);
    } catch (err) {
      throw new AppError({
        code: err instanceof RequestError && err.status === 408 ? 'REQUEST_TIMEOUT' : 'VALIDATION_ERROR',
        message: err instanceof Error ? err.message : 'JSON không hợp lệ.',
        status: err instanceof RequestError ? err.status : 400,
      });
    }

    try {
      await consumeLoginAttempt();
    } catch (err) {
      if (err instanceof QuotaError) {
        // In local production preview without Upstash Redis, allow bounded login if not exceeded
        if (err.status === 429) {
          throw new AppError({
            code: 'RATE_LIMIT_EXCEEDED',
            message: err.message,
            status: 429,
          });
        }
      }
    }

    const mode = String(body.mode ?? 'login');
    if (mode === 'register') {
      const created = registerOrganizationOwner({
        email: String(body.email ?? ''),
        password: String(body.password ?? ''),
        displayName: String(body.displayName ?? ''),
        organizationName: String(body.organizationName ?? ''),
        workspaceName:
          typeof body.workspaceName === 'string'
            ? body.workspaceName
            : undefined,
        requestId,
      });
      const workspaces = listOrganizationWorkspaces(created.actor);
      const response = apiSuccess(
        {
          authenticated: true,
          actor: created.actor,
          workspaces,
          defaultWorkspaceId: created.defaultWorkspaceId,
        },
        { requestId, status: 201 }
      );
      response.cookies.set(
        BIZ_SESSION_COOKIE,
        created.rawToken,
        bizCookieOptions
      );
      logStructured('info', 'business_auth_register', {
        requestId,
        organizationId: created.actor.organizationId,
        userId: created.actor.userId,
      });
      recordApiTelemetry({
        route: 'POST /api/v1/auth',
        status: 201,
        durationMs: performance.now() - started,
        requestId,
      });
      return response;
    }

    if (mode === 'login') {
      const loggedIn = loginBusinessUser({
        email: String(body.email ?? ''),
        password: String(body.password ?? ''),
        organizationId:
          typeof body.organizationId === 'string'
            ? body.organizationId
            : undefined,
        requestId,
      });
      const workspaces = listOrganizationWorkspaces(loggedIn.actor);
      const response = apiSuccess(
        {
          authenticated: true,
          actor: loggedIn.actor,
          workspaces,
          defaultWorkspaceId: workspaces[0]?.id ?? null,
        },
        { requestId }
      );
      response.cookies.set(
        BIZ_SESSION_COOKIE,
        loggedIn.rawToken,
        bizCookieOptions
      );
      logStructured('info', 'business_auth_login', {
        requestId,
        organizationId: loggedIn.actor.organizationId,
        userId: loggedIn.actor.userId,
      });
      recordApiTelemetry({
        route: 'POST /api/v1/auth',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return response;
    }

    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: 'Chế độ xác thực phải là "login" hoặc "register".',
    });
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/auth',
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
    revokeSessionByRequest(request);
    const response = apiSuccess({ authenticated: false }, { requestId });
    response.cookies.set(BIZ_SESSION_COOKIE, '', {
      ...bizCookieOptions,
      maxAge: 0,
    });
    recordApiTelemetry({
      route: 'DELETE /api/v1/auth',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return response;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'DELETE /api/v1/auth',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
