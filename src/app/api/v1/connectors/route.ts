import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import {
  CONNECTOR_PROVIDERS,
  connectWithApiToken,
  disconnectConnector,
  getConnectorEnvReadiness,
  listWorkspaceConnectors,
  startConnectorOAuth,
  type ConnectorProvider,
} from '@/server/connectors/connector-service';
import { CONNECTOR_CAPABILITY_CATALOG } from '@/infrastructure/providers/connectors';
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
    const workspaceId = request.nextUrl.searchParams.get('workspaceId')?.trim() ?? '';
    const connections = workspaceId
      ? listWorkspaceConnectors(actor, workspaceId)
      : [];
    const res = apiSuccess(
      {
        connections,
        catalog: CONNECTOR_CAPABILITY_CATALOG,
        readiness: getConnectorEnvReadiness(),
      },
      { requestId }
    );
    recordApiTelemetry({
      route: 'GET /api/v1/connectors',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/connectors',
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
      body = await boundedJson(request, 8192);
    } catch (err) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: err instanceof Error ? err.message : 'JSON không hợp lệ.',
        status: err instanceof RequestError ? err.status : 400,
      });
    }

    const provider = String(body.provider ?? '') as ConnectorProvider;
    if (!CONNECTOR_PROVIDERS.includes(provider)) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: `Nhà cung cấp Connector "${provider}" không hợp lệ.`,
      });
    }
    const workspaceId = String(body.workspaceId ?? '').trim();
    const mode = String(body.mode ?? 'api_token');

    if (mode === 'oauth_start') {
      const appOrigin =
        process.env.APP_URL?.trim() || request.nextUrl.origin;
      const oauth = startConnectorOAuth(actor, {
        workspaceId,
        provider,
        shopDomain:
          typeof body.shopDomain === 'string' ? body.shopDomain : undefined,
        appOrigin,
      });
      const res = apiSuccess(oauth, { requestId });
      recordApiTelemetry({
        route: 'POST /api/v1/connectors',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    const connection = await connectWithApiToken(
      actor,
      {
        workspaceId,
        provider,
        accessToken: String(body.accessToken ?? ''),
        shopDomain:
          typeof body.shopDomain === 'string' ? body.shopDomain : undefined,
        accountExternalId:
          typeof body.accountExternalId === 'string'
            ? body.accountExternalId
            : undefined,
        accountName:
          typeof body.accountName === 'string' ? body.accountName : undefined,
        region: typeof body.region === 'string' ? body.region : undefined,
      },
      requestId
    );

    const res = apiSuccess({ connection }, { requestId, status: 201 });
    recordApiTelemetry({
      route: 'POST /api/v1/connectors',
      status: 201,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/connectors',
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
    const actor = requireActor(request, 'workspace:manage');
    const connectionId =
      request.nextUrl.searchParams.get('connectionId')?.trim() ?? '';
    if (!connectionId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Thiếu tham số connectionId.',
      });
    }
    const result = disconnectConnector(actor, connectionId, requestId);
    const res = apiSuccess(result, { requestId });
    recordApiTelemetry({
      route: 'DELETE /api/v1/connectors',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'DELETE /api/v1/connectors',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
