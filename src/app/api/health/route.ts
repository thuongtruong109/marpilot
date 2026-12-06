export const dynamic = 'force-dynamic';
export function GET() {
  return Response.json(
    {
      status: 'ok',
      application: 'marpilot',
      timestamp: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
