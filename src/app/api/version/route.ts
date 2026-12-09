export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(
    {
      name: 'marpilot',
      version: '2.0.0',
      methodologyVersion: 'marpilot-canonical-v2.0',
      workspaceSchemaVersion: 3,
      commitSha:
        process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ||
        process.env.GITHUB_SHA?.slice(0, 12) ||
        'local-build',
      environment: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
