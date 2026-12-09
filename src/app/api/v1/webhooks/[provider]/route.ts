import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { processProviderWebhook } from '@/server/connectors/connector-service';
import { apiFailure, apiSuccess, AppError } from '@/shared/errors/error-codes';
import { recordApiTelemetry } from '@/infrastructure/telemetry/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ provider: string }>;
}

/**
 * Meta Webhook verification challenge (hub.mode=subscribe & hub.verify_token).
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const { provider } = await context.params;
  if (provider !== 'meta_ads') {
    return new Response('Method Not Allowed', { status: 405 });
  }
  const mode = request.nextUrl.searchParams.get('hub.mode');
  const token = request.nextUrl.searchParams.get('hub.verify_token');
  const challenge = request.nextUrl.searchParams.get('hub.challenge');
  const expected = process.env.META_WEBHOOK_VERIFY_TOKEN?.trim();
  if (mode === 'subscribe' && expected && token === expected && challenge) {
    return new Response(challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const requestId = `req_${randomUUID()}`;
  const started = performance.now();
  try {
    const { provider } = await context.params;
    if (provider !== 'shopify_admin' && provider !== 'meta_ads') {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: `Webhook chưa hỗ trợ provider "${provider}".`,
        status: 404,
      });
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, 'utf8') > 2 * 1024 * 1024) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        message: 'Payload webhook vượt quá 2 MB.',
        status: 413,
      });
    }

    const signatureHeader =
      provider === 'shopify_admin'
        ? request.headers.get('x-shopify-hmac-sha256')
        : request.headers.get('x-hub-signature-256');
    const externalEventId =
      request.headers.get('x-shopify-webhook-id') ??
      request.headers.get('x-shopify-event-id') ??
      request.headers.get('x-meta-event-id') ??
      `evt_${requestId}`;
    const topic =
      request.headers.get('x-shopify-topic') ??
      request.headers.get('x-meta-topic') ??
      'unknown';
    const shopDomain = request.headers.get('x-shopify-shop-domain');

    const result = processProviderWebhook({
      provider,
      rawBody,
      signatureHeader,
      externalEventId,
      topic,
      shopDomain,
    });

    const res = apiSuccess(result, { requestId });
    recordApiTelemetry({
      route: `POST /api/v1/webhooks/${provider}`,
      status: 200,
      durationMs: performance.now() - started,
      requestId,
    });
    return res;
  } catch (err) {
    const res = apiFailure(err, requestId);
    recordApiTelemetry({
      route: 'POST /api/v1/webhooks/[provider]',
      status: res.status,
      durationMs: performance.now() - started,
      errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
      requestId,
    });
    return res;
  }
}
