import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import {
  beginTotpSetup,
  BIZ_SESSION_COOKIE,
  bizCookieOptions,
  changeBusinessPassword,
  confirmPasswordResetAsync,
  confirmTotpSetup,
  disableTotpAsync,
  getTotpStatus,
  loginBusinessUserAsync,
  registerOrganizationOwnerAsync,
  requestPasswordReset,
  requireActor,
  resolveAuthenticatedActor,
  revokeAllUserSessions,
  revokeSessionByRequest,
} from '@/server/auth/rbac';
import {
  assertAuthRateLimit,
  clearAuthRateLimit,
  clearEmailAuthRateLimit,
  enforceAuthRateLimit,
  extractClientIp,
  recordAuthFailure,
} from '@/server/auth/rate-limit';
import { getBusinessDb } from '@/server/db/sqlite-store';
import { listOrganizationWorkspaces } from '@/server/services/workspace-service';
import { boundedJson, RequestError, sameOrigin } from '@/lib/server/request-json';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import {
  logStructured,
  recordApiTelemetry,
} from '@/infrastructure/telemetry/logger';
import { sendTransactionalEmail } from '@/server/notifications/email-delivery';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    const actor = resolveAuthenticatedActor(request);
    const workspaces = actor ? listOrganizationWorkspaces(actor) : [];
    const totpStatus = actor ? getTotpStatus(actor.userId) : { enabled: false, enabledAt: null };
    const res = apiSuccess(
      {
        authenticated: Boolean(actor),
        actor,
        totpEnabled: totpStatus.enabled,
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
        code:
          err instanceof RequestError && err.status === 408
            ? 'REQUEST_TIMEOUT'
            : 'VALIDATION_ERROR',
        message: err instanceof Error ? err.message : 'JSON không hợp lệ.',
        status: err instanceof RequestError ? err.status : 400,
      });
    }

    const mode = String(body.mode ?? body.action ?? 'login');
    const email = String(body.email ?? '');
    const clientIp = extractClientIp(request);

    if (mode === 'register') {
      await enforceAuthRateLimit({
        ip: clientIp,
        email,
        action: 'register',
      });
    } else if (mode === 'login') {
      // SEC-8: Check-only before verifying credentials so valid logins never consume failure quota
      await assertAuthRateLimit({
        ip: clientIp,
        email,
        action: 'login',
      });
    } else if (
      mode === 'request_password_reset' ||
      mode === 'confirm_password_reset'
    ) {
      await enforceAuthRateLimit({
        ip: clientIp,
        email,
        action: 'password_reset',
      });
    }

    if (mode === 'register') {
      const created = await registerOrganizationOwnerAsync({
        email,
        password: String(body.password ?? ''),
        displayName: String(body.displayName ?? ''),
        organizationName: String(body.organizationName ?? ''),
        workspaceName:
          typeof body.workspaceName === 'string'
            ? body.workspaceName
            : undefined,
        bootstrapToken:
          typeof body.bootstrapToken === 'string'
            ? body.bootstrapToken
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
      let loggedIn;
      try {
        loggedIn = await loginBusinessUserAsync({
          email,
          password: String(body.password ?? ''),
          organizationId:
            typeof body.organizationId === 'string'
              ? body.organizationId
              : undefined,
          totpCode:
            typeof body.totpCode === 'string' ? body.totpCode : undefined,
          requestId,
        });
      } catch (loginErr) {
        if (loginErr instanceof AppError && loginErr.status === 401) {
          await recordAuthFailure({
            ip: clientIp,
            email,
            action: 'login',
          });
        }
        throw loginErr;
      }
      clearAuthRateLimit({ ip: clientIp, email });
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

    if (mode === 'request_password_reset') {
      // Never leak whether email exists; optionally deliver via configured Resend/webhook
      const issued = requestPasswordReset(email, requestId);
      if (issued) {
        const appOrigin = (
          process.env.APP_URL?.trim() || 'http://localhost:3000'
        ).replace(/\/+$/, '');
        await sendTransactionalEmail({
          to: email.trim().toLowerCase(),
          subject: '[MarPilot] Mã đặt lại mật khẩu (hiệu lực 30 phút)',
          text: `Mã đặt lại mật khẩu MarPilot của bạn (hiệu lực 30 phút):\n${issued.resetToken}\n\nNhập mã này tại ${appOrigin}/?tab=sync -> "Quên mật khẩu". Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
          html: `<p>Mã đặt lại mật khẩu MarPilot của bạn (hiệu lực 30 phút):</p><pre>${issued.resetToken}</pre><p>Nhập mã này tại <a href="${appOrigin}/?tab=sync">MarPilot Business Workspace</a> → <strong>Quên mật khẩu</strong>.</p>`,
          category: 'password_reset',
          requestId,
        });
      }
      const res = apiSuccess(
        {
          requested: true,
          message:
            'Nếu email tồn tại trong hệ thống, mã đặt lại mật khẩu (hiệu lực 30 phút) đã được tạo.',
          ...(process.env.NODE_ENV !== 'production' && issued
            ? { devResetToken: issued.resetToken, expiresAt: issued.expiresAt }
            : {}),
        },
        { requestId }
      );
      recordApiTelemetry({
        route: 'POST /api/v1/auth',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    if (mode === 'confirm_password_reset') {
      const result = await confirmPasswordResetAsync({
        token: String(body.token ?? ''),
        newPassword: String(body.newPassword ?? ''),
        requestId,
      });
      const res = apiSuccess(result, { requestId });
      recordApiTelemetry({
        route: 'POST /api/v1/auth',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    throw new AppError({
      code: 'VALIDATION_ERROR',
      message:
        'Chế độ xác thực phải là "login", "register", "request_password_reset" hoặc "confirm_password_reset".',
    });
  } catch (err) {
    const res = apiFailure(err, requestId);
    if (
      err instanceof AppError &&
      err.status === 429 &&
      err.details &&
      typeof err.details.retryAfterSeconds === 'number'
    ) {
      res.headers.set('Retry-After', String(err.details.retryAfterSeconds));
    }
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

export async function PATCH(request: NextRequest) {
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
    const actor = requireActor(request);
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

    const action = String(body.action ?? '');
    if (action === 'change_password') {
      const result = await changeBusinessPassword(
        actor,
        String(body.currentPassword ?? ''),
        String(body.newPassword ?? ''),
        requestId
      );
      const res = apiSuccess(result, { requestId });
      recordApiTelemetry({
        route: 'PATCH /api/v1/auth',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    if (action === 'revoke_all_sessions') {
      const result = revokeAllUserSessions(actor, requestId);
      const res = apiSuccess({ ...result, authenticated: false }, { requestId });
      res.cookies.set(BIZ_SESSION_COOKIE, '', {
        ...bizCookieOptions,
        maxAge: 0,
      });
      recordApiTelemetry({
        route: 'PATCH /api/v1/auth',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    if (action === 'unlock_rate_limit') {
      if (actor.role !== 'owner' && actor.role !== 'admin') {
        throw new AppError({
          code: 'PERMISSION_DENIED',
          message: 'Chỉ Owner hoặc Admin mới được mở khóa giới hạn đăng nhập.',
          status: 403,
        });
      }
      const targetEmail = String(body.email ?? '').trim().toLowerCase();
      if (!targetEmail || !targetEmail.includes('@')) {
        throw new AppError({
          code: 'VALIDATION_ERROR',
          message: 'Email cần mở khóa không hợp lệ.',
        });
      }
      clearEmailAuthRateLimit(targetEmail);
      const db = getBusinessDb();
      db.prepare(
        `INSERT INTO audit_logs
         (id, organization_id, workspace_id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, request_id, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, 'auth.rate_limit_unlocked', 'auth', ?, ?, ?, ?)`
      ).run(
        `aud_${randomUUID()}`,
        actor.organizationId,
        actor.userId,
        actor.email,
        actor.role,
        targetEmail,
        `Mở khóa giới hạn đăng nhập cho ${targetEmail}.`,
        requestId,
        new Date().toISOString()
      );
      const res = apiSuccess({ unlocked: true, email: targetEmail }, { requestId });
      recordApiTelemetry({
        route: 'PATCH /api/v1/auth',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    if (action === 'totp_setup') {
      const setup = beginTotpSetup(actor);
      const res = apiSuccess(setup, { requestId });
      recordApiTelemetry({
        route: 'PATCH /api/v1/auth',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    if (action === 'totp_confirm') {
      const confirmed = confirmTotpSetup(
        actor,
        String(body.code ?? ''),
        requestId
      );
      const res = apiSuccess(confirmed, { requestId });
      recordApiTelemetry({
        route: 'PATCH /api/v1/auth',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    if (action === 'totp_disable') {
      const disabled = await disableTotpAsync(
        actor,
        String(body.currentPassword ?? ''),
        String(body.code ?? ''),
        requestId
      );
      const res = apiSuccess(disabled, { requestId });
      recordApiTelemetry({
        route: 'PATCH /api/v1/auth',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    throw new AppError({
      code: 'VALIDATION_ERROR',
      message:
        'Thao tác phải là "change_password", "revoke_all_sessions", "unlock_rate_limit", "totp_setup", "totp_confirm" hoặc "totp_disable".',
    });
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'PATCH /api/v1/auth',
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
