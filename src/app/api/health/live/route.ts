export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(
    {
      status: 'alive',
      application: 'marpilot',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
