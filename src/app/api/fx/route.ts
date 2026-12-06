import { NextRequest, NextResponse } from 'next/server';
import { fetchServerFxRates } from '@/lib/fx-server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const refresh = req.nextUrl.searchParams.get('refresh') === '1';
  const payload = await fetchServerFxRates(refresh ? 0 : 900, refresh);
  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': refresh
        ? 'no-store, no-cache, must-revalidate'
        : 'public, s-maxage=900, stale-while-revalidate=3600',
    },
  });
}
