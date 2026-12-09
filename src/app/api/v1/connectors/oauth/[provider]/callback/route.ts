import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  CONNECTOR_PROVIDERS,
  completeConnectorOAuth,
  type ConnectorProvider,
} from '@/server/connectors/connector-service';
import { AppError } from '@/shared/errors/error-codes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ provider: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const requestId = `req_${randomUUID()}`;
  const appOrigin = process.env.APP_URL?.trim() || request.nextUrl.origin;
  try {
    const { provider } = await context.params;
    if (!CONNECTOR_PROVIDERS.includes(provider as ConnectorProvider)) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Nhà cung cấp OAuth không hợp lệ.',
      });
    }
    const code =
      request.nextUrl.searchParams.get('code') ??
      request.nextUrl.searchParams.get('auth_code') ??
      '';
    const state = request.nextUrl.searchParams.get('state') ?? '';
    const shop = request.nextUrl.searchParams.get('shop') ?? undefined;
    if (!code || !state) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Thiếu mã xác thực (code) hoặc tham số state từ nhà cung cấp.',
      });
    }

    await completeConnectorOAuth({
      provider: provider as ConnectorProvider,
      code,
      state,
      shop,
      appOrigin,
      requestId,
    });

    return NextResponse.redirect(
      `${appOrigin.replace(/\/$/, '')}/?tab=sync&connector=connected&provider=${encodeURIComponent(provider)}`
    );
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Kết nối OAuth thất bại.';
    return NextResponse.redirect(
      `${appOrigin.replace(/\/$/, '')}/?tab=sync&connector=error&reason=${encodeURIComponent(msg.slice(0, 160))}`
    );
  }
}
