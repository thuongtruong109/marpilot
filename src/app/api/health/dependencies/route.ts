import type { NextRequest } from 'next/server';
import { checkDatabaseHealth, getAppliedSchemaVersion } from '@/server/db/sqlite-store';
import { aiConfiguration } from '@/lib/server/ai-session';
import { environmentAiConnection } from '@/lib/server/ai-environment';
import { CONNECTOR_CAPABILITY_CATALOG } from '@/infrastructure/providers/connectors';
import { DEFAULT_FX_RATES } from '@/lib/market-data';
import { resolveAuthenticatedActor } from '@/server/auth/rbac';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: NextRequest) {
  const dbHealth = checkDatabaseHealth();
  const actor = resolveAuthenticatedActor(request);
  const canInspectInfra =
    actor !== null && (actor.role === 'owner' || actor.role === 'admin');

  if (!canInspectInfra) {
    // SEC-6: Public callers receive minimal liveness status without internal infrastructure details
    return Response.json(
      {
        status: dbHealth.ok ? 'healthy' : 'degraded',
        timestamp: new Date().toISOString(),
      },
      {
        status: dbHealth.ok ? 200 : 503,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }

  const aiConfig = aiConfiguration();
  const aiConn = environmentAiConnection();
  const redisConfigured = Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );

  return Response.json(
    {
      status: dbHealth.ok ? 'healthy' : 'degraded',
      critical: {
        sqliteBusinessStore: {
          status: dbHealth.ok ? 'up' : 'down',
          storageMode: dbHealth.path,
          schemaVersion: getAppliedSchemaVersion(),
          latencyMs: dbHealth.latencyMs,
        },
      },
      optional: {
        aiProvider: {
          status: aiConfig.enabled ? 'configured' : 'unconfigured',
          provider: aiConn?.provider ?? 'byok-only',
          degradationMode:
            'Core analytics, economics, finance, and local/business workspaces operate deterministically without AI.',
        },
        redisQuotaStore: {
          status: redisConfigured ? 'configured' : 'sqlite-durable-fallback',
          requiredInProductionForServerAi: true,
        },
        fxReferenceRates: {
          status: 'static_fallback_reference',
          baseCurrency: 'USD',
          supportedCurrencies: ['USD', ...Object.keys(DEFAULT_FX_RATES)],
        },
        commerceConnectors: CONNECTOR_CAPABILITY_CATALOG,
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: dbHealth.ok ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
