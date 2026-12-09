import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import {
  syncConnectorResource,
  testExistingConnector,
  type ConnectorResource,
} from '@/server/connectors/connector-service';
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
    const actor = requireActor(request, 'automation:run');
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

    const connectionId = String(body.connectionId ?? '').trim();
    if (!connectionId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Thiếu connectionId.',
      });
    }

    const action = String(body.action ?? 'sync');
    if (action === 'test') {
      const health = await testExistingConnector(actor, connectionId);
      const res = apiSuccess({ health }, { requestId });
      recordApiTelemetry({
        route: 'POST /api/v1/connectors/sync',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    const resource = String(body.resource ?? 'products') as ConnectorResource;
    const syncResult = await syncConnectorResource(
      actor,
      {
        connectionId,
        resource,
        sinceDate:
          typeof body.sinceDate === 'string' ? body.sinceDate : undefined,
        untilDate:
          typeof body.untilDate === 'string' ? body.untilDate : undefined,
      },
      requestId
    );
    const res = apiSuccess({ sync: syncResult }, { requestId });
    recordApiTelemetry({
      route: 'POST /api/v1/connectors/sync',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/connectors/sync',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
