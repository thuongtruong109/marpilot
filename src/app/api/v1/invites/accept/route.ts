import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { BIZ_SESSION_COOKIE, bizCookieOptions } from '@/server/auth/rbac';
import { enforceAuthRateLimit, extractClientIp } from '@/server/auth/rate-limit';
import {
  acceptOrganizationInviteAsync,
  listOrganizationWorkspaces,
} from '@/server/services/workspace-service';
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

    const clientIp = extractClientIp(request);
    await enforceAuthRateLimit({
      ip: clientIp,
      action: 'register',
    });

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

    const accepted = await acceptOrganizationInviteAsync({
      token: String(body.token ?? ''),
      displayName:
        typeof body.displayName === 'string' ? body.displayName : undefined,
      password: typeof body.password === 'string' ? body.password : undefined,
      requestId,
    });

    const workspaces = listOrganizationWorkspaces(accepted.actor);
    const res = apiSuccess(
      {
        authenticated: true,
        actor: accepted.actor,
        workspaces,
        defaultWorkspaceId: workspaces[0]?.id ?? null,
      },
      { requestId, status: 201 }
    );
    res.cookies.set(BIZ_SESSION_COOKIE, accepted.rawToken, bizCookieOptions);
    recordApiTelemetry({
      route: 'POST /api/v1/invites/accept',
      status: 201,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/invites/accept',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
