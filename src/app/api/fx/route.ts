import { NextResponse } from 'next/server';
import { fetchServerFxRates } from '@/lib/fx-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const payload = await fetchServerFxRates(900);
  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
    },
  });
}
