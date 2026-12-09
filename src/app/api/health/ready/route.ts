import { checkDatabaseHealth } from '@/server/db/sqlite-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  const dbHealth = checkDatabaseHealth();
  const ready = dbHealth.ok;

  return Response.json(
    {
      status: ready ? 'ready' : 'degraded',
      application: 'marpilot',
      criticalDependencies: {
        sqliteBusinessStore: {
          ok: dbHealth.ok,
          latencyMs: dbHealth.latencyMs,
        },
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: ready ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
