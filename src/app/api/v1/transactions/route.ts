import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import {
  createBusinessTransaction,
  listBusinessTransactions,
  reconcileWorkspaceLedger,
  withIdempotency,
  type CreateTransactionInput,
} from '@/server/services/workspace-service';
import { boundedJson, RequestError, sameOrigin } from '@/lib/server/request-json';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import { recordApiTelemetry } from '@/infrastructure/telemetry/logger';
import type { SupportedCurrency } from '@/domain/accounting/money';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    const actor = requireActor(request, 'finance:read');
    const workspaceId = request.nextUrl.searchParams.get('workspaceId') ?? '';
    if (!workspaceId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Thiếu tham số workspaceId.',
      });
    }
    const transactions = listBusinessTransactions(actor, workspaceId, {
      month: request.nextUrl.searchParams.get('month') ?? '',
      project: request.nextUrl.searchParams.get('project') ?? '',
      limit: Number(request.nextUrl.searchParams.get('limit') ?? 100),
    });
    const includeReconcile =
      request.nextUrl.searchParams.get('reconcile') === 'true';
    const reconciliation = includeReconcile
      ? reconcileWorkspaceLedger(actor, workspaceId, {}, requestId)
      : undefined;
    const res = apiSuccess(
      reconciliation ? { transactions, reconciliation } : { transactions },
      { requestId }
    );
    recordApiTelemetry({
      route: 'GET /api/v1/transactions',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/transactions',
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
    const actor = requireActor(request, 'finance:write');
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

    if (body.action === 'reconcile_backfill') {
      const workspaceId = String(body.workspaceId ?? '').trim();
      if (!workspaceId) {
        throw new AppError({
          code: 'VALIDATION_ERROR',
          message: 'Thiếu tham số workspaceId.',
        });
      }
      const reconciliation = reconcileWorkspaceLedger(
        actor,
        workspaceId,
        { backfillToTransactions: true },
        requestId
      );
      const res = apiSuccess({ reconciliation }, { requestId });
      recordApiTelemetry({
        route: 'POST /api/v1/transactions',
        status: 200,
        durationMs: performance.now() - started,
        requestId,
      });
      return res;
    }

    const idempotencyKey =
      request.headers.get('idempotency-key') ??
      (typeof body.idempotencyKey === 'string' ? body.idempotencyKey : null);

    const result = withIdempotency(
      actor,
      'POST /api/v1/transactions',
      idempotencyKey,
      () => ({
        statusCode: 201,
        data: {
          transaction: createBusinessTransaction(
            actor,
            {
              workspaceId: String(body.workspaceId ?? ''),
              accountId:
                typeof body.accountId === 'string' ? body.accountId : undefined,
              targetAccountId:
                typeof body.targetAccountId === 'string'
                  ? body.targetAccountId
                  : undefined,
              date: String(body.date ?? ''),
              project: String(body.project ?? ''),
              category:
                typeof body.category === 'string' ? body.category : undefined,
              description: String(body.description ?? ''),
              type: String(
                body.type ?? 'income'
              ) as CreateTransactionInput['type'],
              direction:
                body.direction === 'income' || body.direction === 'expense'
                  ? body.direction
                  : undefined,
              amount: Number(body.amount),
              currency:
                typeof body.currency === 'string'
                  ? (body.currency.toUpperCase() as SupportedCurrency)
                  : 'USD',
              fxRatePerUsd:
                body.fxRatePerUsd !== undefined
                  ? Number(body.fxRatePerUsd)
                  : undefined,
              externalSource:
                typeof body.externalSource === 'string'
                  ? body.externalSource
                  : undefined,
              externalId:
                typeof body.externalId === 'string'
                  ? body.externalId
                  : undefined,
              reversalOfId:
                typeof body.reversalOfId === 'string'
                  ? body.reversalOfId
                  : undefined,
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
      route: 'POST /api/v1/transactions',
      status: result.statusCode,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/transactions',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
