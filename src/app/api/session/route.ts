import { NextRequest, NextResponse } from 'next/server';
import {
  aiConfiguration,
  AI_COOKIE,
  aiCookieOptions,
  issueAiSession,
  matchesPassword,
  verifyAiSession,
} from '@/lib/server/ai-session';
import {
  boundedJson,
  sameOrigin,
  RequestError,
} from '@/lib/server/request-json';
import { consumeLoginAttempt, QuotaError } from '@/lib/server/ai-quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  return NextResponse.json(
    {
      ...aiConfiguration(),
      authenticated: verifyAiSession(
        request.cookies.get(AI_COOKIE)?.value,
        process.env.AI_SESSION_SECRET
      ),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request))
      return NextResponse.json(
        { error: 'Nguồn yêu cầu không hợp lệ.' },
        { status: 403 }
      );
    const body = await boundedJson(request, 1024);
    if (!aiConfiguration().enabled)
      return NextResponse.json(
        {
          error:
            'Quản trị viên cần cấu hình mật khẩu AI, khóa phiên và hạn mức máy chủ.',
        },
        { status: 503 }
      );
    await consumeLoginAttempt();
    if (!matchesPassword(body.password, process.env.AI_ACCESS_PASSWORD!))
      return NextResponse.json(
        { error: 'Mật khẩu không đúng.' },
        { status: 401 }
      );
    const response = NextResponse.json(
      { authenticated: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    response.cookies.set(
      AI_COOKIE,
      issueAiSession(process.env.AI_SESSION_SECRET!),
      aiCookieOptions
    );
    return response;
  } catch (error) {
    const status =
      error instanceof RequestError || error instanceof QuotaError
        ? error.status
        : 503;
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Không đăng nhập được.',
      },
      {
        status,
        headers: {
          'Cache-Control': 'no-store',
          ...(error instanceof QuotaError
            ? { 'Retry-After': String(error.retryAfter) }
            : {}),
        },
      }
    );
  }
}
export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request))
    return NextResponse.json(
      { error: 'Nguồn yêu cầu không hợp lệ.' },
      { status: 403 }
    );
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(AI_COOKIE, '', { ...aiCookieOptions, maxAge: 0 });
  return response;
}
