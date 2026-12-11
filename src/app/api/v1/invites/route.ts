import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor, type WorkspaceRole } from '@/server/auth/rbac';
import {
  createOrganizationInvite,
  listOrganizationInvites,
  revokeOrganizationInvite,
} from '@/server/services/workspace-service';
import { boundedJson, RequestError, sameOrigin } from '@/lib/server/request-json';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import { recordApiTelemetry } from '@/infrastructure/telemetry/logger';
import { sendTransactionalEmail } from '@/server/notifications/email-delivery';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    const actor = requireActor(request, 'members:read');
    const invites = listOrganizationInvites(actor);
    const res = apiSuccess({ invites }, { requestId });
    recordApiTelemetry({
      route: 'GET /api/v1/invites',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/invites',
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

    const created = createOrganizationInvite(
      actor,
      {
        email: String(body.email ?? ''),
        role: String(body.role ?? 'viewer') as WorkspaceRole,
        expiresInHours:
          body.expiresInHours !== undefined
            ? Number(body.expiresInHours)
            : undefined,
      },
      requestId
    );
    const appOrigin = (process.env.APP_URL?.trim() || 'http://localhost:3000').replace(
      /\/+$/,
      ''
    );
    const emailDelivery = await sendTransactionalEmail({
      to: created.invite.email,
      subject: `[MarPilot] Lời mời tham gia ${actor.organizationName} (${created.invite.role})`,
      text: `Bạn được ${actor.displayName} mời tham gia tổ chức "${actor.organizationName}" trên MarPilot với vai trò ${created.invite.role}.\n\nTruy cập ${appOrigin}/?tab=sync -> "Chấp nhận lời mời" và nhập mã:\n${created.inviteToken}\n\nMã hết hạn vào: ${created.invite.expiresAt}`,
      html: `<p>Bạn được <strong>${actor.displayName}</strong> mời tham gia tổ chức <strong>${actor.organizationName}</strong> trên MarPilot với vai trò <code>${created.invite.role}</code>.</p><p>Truy cập <a href="${appOrigin}/?tab=sync">MarPilot Business Workspace</a> → <strong>Chấp nhận lời mời</strong> và nhập mã:</p><pre>${created.inviteToken}</pre><p>Hiệu lực đến: ${created.invite.expiresAt}</p>`,
      category: 'org_invite',
      requestId,
    });
    const res = apiSuccess({ ...created, emailDelivery }, { requestId, status: 201 });
    recordApiTelemetry({
      route: 'POST /api/v1/invites',
      status: 201,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/invites',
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
    const inviteId = request.nextUrl.searchParams.get('id')?.trim() ?? '';
    if (!inviteId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Thiếu tham số id lời mời cần thu hồi.',
      });
    }
    const result = revokeOrganizationInvite(actor, inviteId, requestId);
    const res = apiSuccess(result, { requestId });
    recordApiTelemetry({
      route: 'DELETE /api/v1/invites',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'DELETE /api/v1/invites',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
