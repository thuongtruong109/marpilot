import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/rbac';
import { getBusinessWorkspace } from '@/server/services/workspace-service';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import { recordApiTelemetry } from '@/infrastructure/telemetry/logger';
import { BASE_SKUS } from '@/lib/market-data';
import { getEffectiveSkuMetrics } from '@/lib/calculations';
import {
  filterSkusByDatasetMode,
  type DatasetMode,
} from '@/domain/products/scoring';
import { cashTotals, type CashLedger } from '@/lib/finance';
import { CANONICAL_METHODOLOGY_VERSION } from '@/domain/economics/canonical-metrics';
import type { RegionCode, SkuItem } from '@/types/mmo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    const actor = requireActor(request, 'workspace:read');
    const workspaceId = request.nextUrl.searchParams.get('workspaceId') ?? '';
    if (!workspaceId) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Thiếu tham số workspaceId.',
      });
    }
    const regionParam = (
      request.nextUrl.searchParams.get('region') ?? 'US'
    ).toUpperCase();
    const region: RegionCode = ['US', 'EU', 'UK', 'CA', 'AU'].includes(
      regionParam
    )
      ? (regionParam as RegionCode)
      : 'US';
    const modeParam = request.nextUrl.searchParams.get('datasetMode') ?? '';
    const monthParam = request.nextUrl.searchParams.get('month') ?? '';

    const ws = getBusinessWorkspace(actor, workspaceId);
    const datasetMode: DatasetMode = ['all', 'actual', 'estimated_ai', 'demo'].includes(
      modeParam
    )
      ? (modeParam as DatasetMode)
      : (ws.datasetMode as DatasetMode) || 'actual';

    const customSkus = Array.isArray(ws.snapshot.customSkus)
      ? (ws.snapshot.customSkus as SkuItem[])
      : [];
    const combined = [...customSkus, ...BASE_SKUS];
    const scopedSkus = filterSkusByDatasetMode(combined, datasetMode);

    const avgMarginPct = scopedSkus.length
      ? Number(
          (
            scopedSkus.reduce(
              (sum, s) =>
                sum + getEffectiveSkuMetrics(s, region, null).marginPct,
              0
            ) / scopedSkus.length
          ).toFixed(2)
        )
      : 0;
    const avgContributionUsd = scopedSkus.length
      ? Number(
          (
            scopedSkus.reduce(
              (sum, s) => sum + getEffectiveSkuMetrics(s, region, null).profit,
              0
            ) / scopedSkus.length
          ).toFixed(2)
        )
      : 0;

    const ledger = (ws.snapshot.ledger as CashLedger | undefined) ?? {
      openingBalance: 0,
      entries: [],
    };
    const cash = cashTotals(ledger, monthParam, '');

    const res = apiSuccess(
      {
        context: {
          workspaceId: ws.id,
          workspaceVersion: ws.version,
          region,
          datasetMode,
          month: monthParam || 'all',
          methodologyVersion: CANONICAL_METHODOLOGY_VERSION,
        },
        catalog: {
          scopedSkuCount: scopedSkus.length,
          actualCustomSkuCount: customSkus.length,
          demoSkuCount: BASE_SKUS.length,
          avgMarginPct,
          avgContributionUsd,
        },
        finance: {
          periodOpeningBalance: cash.periodOpeningBalance,
          inflows: cash.income,
          outflows: cash.expenses,
          transfersVolume: cash.transfersVolume,
          netCashFlow: cash.net,
          periodClosingBalance: cash.periodClosingBalance,
          totalCurrentBalance: cash.totalCurrentBalance,
        },
      },
      { requestId }
    );
    recordApiTelemetry({
      route: 'GET /api/v1/metrics',
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'GET /api/v1/metrics',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
