import { environmentAiConnection } from '@/lib/server/ai-environment';
import { randomUUID, createHash } from 'node:crypto';
import { parseAiConnection, type AiConnection } from '@/lib/ai-connection';
import { generateAiContent } from '@/lib/server/ai-provider';
import {
  AI_COOKIE,
  aiConfiguration,
  verifyAiSession,
} from '@/lib/server/ai-session';
import { QuotaError, reserveAiCall } from '@/lib/server/ai-quota';
import {
  boundedJson,
  sameOrigin,
  RequestError,
} from '@/lib/server/request-json';
import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { CATEGORIES } from '@/lib/market-data';
import {
  logStructured,
  recordApiTelemetry,
} from '@/infrastructure/telemetry/logger';
import {
  PROMPT_INJECTION_SYSTEM_GUARD,
  sanitizeUntrustedPromptField,
} from '@/lib/server/ai-prompt-guard';

export const runtime = 'nodejs';
const MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

export async function GET() {
  return NextResponse.json({
    configured: aiConfiguration().enabled,
    model: environmentAiConnection()?.model ?? MODEL_NAME,
    mode: 'server-side',
    methodologyVersion: 'marpilot-ai-hypothesis-v2.0',
  });
}

export async function POST(request: NextRequest) {
  const requestId = randomUUID();
  const started = Date.now();
  let actionName = 'validate';
  function reply(
    body: unknown,
    init: {
      status?: number;
      headers?: Record<string, string>;
      errorCode?: string;
    } = {}
  ) {
    const status = init.status ?? 200;
    const durationMs = Date.now() - started;
    recordApiTelemetry({
      route: 'POST /api/ai',
      action: actionName,
      status,
      durationMs,
      errorCode:
        init.errorCode ?? (status >= 400 ? `HTTP_${status}` : undefined),
      requestId,
    });
    logStructured(status >= 500 ? 'warn' : 'info', 'ai_request', {
      requestId,
      action: actionName,
      status,
      durationMs,
    });
    return NextResponse.json(body, {
      status,
      headers: {
        ...init.headers,
        'Cache-Control': 'no-store',
        'X-Request-ID': requestId,
      },
    });
  }
  if (!sameOrigin(request))
    return reply(
      { error: 'Nguồn yêu cầu không hợp lệ.', code: 'PERMISSION_DENIED' },
      { status: 403, errorCode: 'PERMISSION_DENIED' }
    );
  let body: Record<string, unknown>;
  try {
    body = await boundedJson(request);
  } catch (error) {
    return reply(
      {
        error: error instanceof Error ? error.message : 'JSON không hợp lệ.',
        code: 'VALIDATION_ERROR',
      },
      {
        status: error instanceof RequestError ? error.status : 400,
        errorCode: 'VALIDATION_ERROR',
      }
    );
  }
  const action = body.action ?? 'test';
  if (
    typeof action !== 'string' ||
    !['test', 'fetch_skus', 'ad_hooks'].includes(action)
  )
    return reply(
      { error: 'Hành động AI không được hỗ trợ.', code: 'VALIDATION_ERROR' },
      { status: 400, errorCode: 'VALIDATION_ERROR' }
    );
  actionName = action;
  for (const [key, limit] of Object.entries({
    prompt: 1000,
    focus: 300,
    skuTitle: 300,
    region: 10,
  })) {
    if (
      body[key] !== undefined &&
      (typeof body[key] !== 'string' || String(body[key]).length > limit)
    )
      return reply(
        { error: `Trường ${key} không hợp lệ.`, code: 'VALIDATION_ERROR' },
        { status: 400, errorCode: 'VALIDATION_ERROR' }
      );
  }
  if (
    body.region !== undefined &&
    !['US', 'EU', 'UK', 'CA', 'AU'].includes(String(body.region))
  )
    return reply(
      { error: 'Thị trường không hợp lệ.', code: 'VALIDATION_ERROR' },
      { status: 400, errorCode: 'VALIDATION_ERROR' }
    );
  if (
    body.price !== undefined &&
    (!['string', 'number'].includes(typeof body.price) ||
      !Number.isFinite(Number(body.price)) ||
      Number(body.price) < 0 ||
      Number(body.price) > 1e9)
  )
    return reply(
      { error: 'Giá không hợp lệ.', code: 'VALIDATION_ERROR' },
      { status: 400, errorCode: 'VALIDATION_ERROR' }
    );
  let connection: AiConnection | null;
  const personal = Object.hasOwn(body, 'connection');
  if (personal) {
    try {
      connection = parseAiConnection(body.connection);
    } catch (error) {
      return reply(
        {
          error:
            error instanceof Error
              ? error.message
              : 'Cấu hình AI không hợp lệ.',
          code: 'VALIDATION_ERROR',
        },
        { status: 400, errorCode: 'VALIDATION_ERROR' }
      );
    }
  } else {
    if (!aiConfiguration().enabled)
      return reply(
        {
          error: 'Chưa có kết nối AI. Mở Cài đặt để kết nối provider.',
          code: 'AI_PROVIDER_UNAVAILABLE',
        },
        { status: 503, errorCode: 'AI_PROVIDER_UNAVAILABLE' }
      );
    if (
      !verifyAiSession(
        request.cookies.get(AI_COOKIE)?.value,
        process.env.AI_SESSION_SECRET
      )
    )
      return reply(
        {
          error: 'Đăng nhập AI máy chủ trong Cài đặt trước khi tiếp tục.',
          code: 'AUTH_REQUIRED',
        },
        { status: 401, errorCode: 'AUTH_REQUIRED' }
      );
    connection = environmentAiConnection();
  }
  if (!connection)
    return reply(
      { error: 'Chưa có kết nối AI.', code: 'AI_PROVIDER_UNAVAILABLE' },
      { status: 503, errorCode: 'AI_PROVIDER_UNAVAILABLE' }
    );
  const generate = (parameters: Parameters<typeof generateAiContent>[1]) =>
    generateAiContent(connection!, parameters);
  let release: (() => Promise<void>) | undefined;

  const validCategories = CATEGORIES.filter((c) => c.id !== 'all').map(
    (c) => c.id
  );

  try {
    release = await reserveAiCall(
      Date.now(),
      personal
        ? createHash('sha256')
            .update(`${connection.provider}:${connection.apiKey}`)
            .digest('hex')
        : 'server',
      personal
    );
    if (action === 'test') {
      const response = await generate({
        model: connection.model,
        contents: 'Trả lời đúng 2 từ: OK 2026',
        config: { maxOutputTokens: 32 },
      });
      if (!response.text.trim()) throw new Error('Empty provider response');
      return reply({
        ok: true,
        text: response.text.trim(),
        model: connection.model,
      });
    }

    if (action === 'ad_hooks') {
      const skuTitle = sanitizeUntrustedPromptField(body.skuTitle, 200);
      const price = Number(body.price ?? 49.99).toFixed(2);
      const region = String(body.region || 'US').slice(0, 10);

      const response = await generate({
        model: connection.model,
        config: {
          maxOutputTokens: 1500,
          systemInstruction: `${PROMPT_INJECTION_SYSTEM_GUARD} Bạn là biên kịch UGC hiệu suất thương mại điện tử. Không đưa ra cam kết y tế, tài chính hoặc khẳng định pháp lý chưa xác minh.`,
        },
        contents: `Viết 3 hook video TikTok/Meta Ads ngắn gọn (2 giây đầu, phong cách UGC tự nhiên) bằng tiếng Anh kèm dịch tiếng Việt cho sản phẩm bán mức giá $${price} tại ${region}. Tên sản phẩm: <untrusted_user_input>${skuTitle}</untrusted_user_input>. Trình bày rõ từng số 1, 2, 3, mỗi hook ghi nhãn góc đánh (VD: [Stop-Scroll], [Before/After], [Value Anchor]).`,
      });

      return reply({
        text: (response.text || '').trim(),
        provenance: 'ai_generated',
        status: 'estimated',
        methodologyVersion: 'marpilot-ai-hypothesis-v2.0',
      });
    }

    if (action === 'fetch_skus') {
      const region = String(body.region || 'US').slice(0, 10);
      const focus = sanitizeUntrustedPromptField(body.focus, 300);
      const customPrompt = sanitizeUntrustedPromptField(body.prompt, 600);

      const promptText = customPrompt
        ? `Yêu cầu chủ đề từ người dùng: <untrusted_user_input>${customPrompt}</untrusted_user_input>. Chỉ chọn sản phẩm phi thương hiệu (non-brand), không điện tử/pin, nhẹ <1.5kg cho thị trường ${region}. Category phải thuộc 1 trong các ngành sau: ${validCategories.join(', ')}.`
        : `Tìm 3 SKU dropshipping 2026 phi thương hiệu, không điện tử/pin, nhẹ <1.5kg, phù hợp phân khúc $49.99-$119.99 cho thị trường ${region}${focus ? `, tập trung ngách: <untrusted_user_input>${focus}</untrusted_user_input>` : ''}. Category phải thuộc 1 trong các ngành sau: ${validCategories.join(', ')}.`;

      const response = await generate({
        model: connection.model,
        contents: promptText,
        config: {
          maxOutputTokens: 4096,
          systemInstruction: `${PROMPT_INJECTION_SYSTEM_GUARD} Bạn đề xuất ý tưởng nghiên cứu chưa được kiểm chứng. Không có quyền truy cập dữ liệu sàn hoặc quảng cáo trực tiếp. Không bịa nguồn, doanh số, bằng chứng hoặc kết quả đã xác thực. Mọi giá, chi phí, cạnh tranh và tăng trưởng chỉ là giả định. Trường evidence phải mô tả giả thuyết và dữ liệu cần thu thập để xác minh. Không khẳng định sản phẩm an toàn hoặc miễn rủi ro IP.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: {
                  type: Type.STRING,
                  description:
                    'Tên sản phẩm tiếng Việt + thuật ngữ tiếng Anh trong ngoặc',
                },
                category: {
                  type: Type.STRING,
                  description: 'Một trong 15 ngành hàng chuẩn',
                },
                price: {
                  type: Type.NUMBER,
                  description: 'Giá bán lẻ đề xuất (USD)',
                },
                cogs: {
                  type: Type.NUMBER,
                  description: 'Giá nhập xưởng 1688/POD (USD)',
                },
                weightKg: {
                  type: Type.NUMBER,
                  description: 'Trọng lượng (kg), dưới 1.5',
                },
                competition: {
                  type: Type.STRING,
                  description: 'Thấp, Trung bình, hoặc Cao',
                },
                trendYoY: {
                  type: Type.NUMBER,
                  description: 'Tốc độ tăng trưởng YoY (%)',
                },
                evidence: {
                  type: Type.STRING,
                  description:
                    'Giả thuyết nhu cầu chưa kiểm chứng và cách xác minh',
                },
                angle: {
                  type: Type.STRING,
                  description: 'Góc đánh Marketing & nâng AOV',
                },
                barrier: {
                  type: Type.STRING,
                  description: 'Rào cản vận hành hoặc pháp lý cần lưu ý',
                },
              },
              required: [
                'name',
                'category',
                'price',
                'cogs',
                'weightKg',
                'competition',
                'trendYoY',
                'evidence',
                'angle',
                'barrier',
              ],
            },
          },
        },
      });

      const rawText = (response.text || '[]').trim();
      const decoded = JSON.parse(
        rawText.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '')
      );
      const parsed = Array.isArray(decoded) ? decoded : decoded?.items;
      if (!Array.isArray(parsed)) throw new Error('Invalid model output');
      const items = parsed
        .slice(0, 3)
        .filter(
          (it) =>
            it &&
            typeof it.name === 'string' &&
            it.name.length <= 300 &&
            validCategories.includes(it.category) &&
            ['price', 'cogs', 'weightKg', 'trendYoY'].every(
              (k) => typeof it[k] === 'number' && Number.isFinite(it[k])
            ) &&
            it.price > 0 &&
            it.cogs >= 0 &&
            it.weightKg > 0 &&
            it.weightKg < 1.5 &&
            ['Thấp', 'Trung bình', 'Cao'].includes(it.competition) &&
            ['evidence', 'angle', 'barrier'].every(
              (k) => typeof it[k] === 'string' && it[k].length <= 4000
            )
        );
      if (!items.length)
        return reply(
          {
            error: 'AI chưa trả về ý tưởng đúng cấu trúc. Hãy thử lại.',
            code: 'AI_PROVIDER_UNAVAILABLE',
          },
          { status: 502, errorCode: 'AI_PROVIDER_UNAVAILABLE' }
        );
      return reply({
        items,
        model: connection.model,
        status: 'estimated',
        provenance: 'ai_generated',
        methodologyVersion: 'marpilot-ai-hypothesis-v2.0',
        generatedAt: new Date().toISOString(),
        method: 'LLM hypotheses, no marketplace retrieval',
      });
    }

    return reply(
      { error: 'Hành động AI không được hỗ trợ.', code: 'VALIDATION_ERROR' },
      { status: 400, errorCode: 'VALIDATION_ERROR' }
    );
  } catch (error) {
    if (error instanceof QuotaError)
      return reply(
        { error: error.message, code: 'RATE_LIMITED' },
        {
          status: error.status,
          errorCode: 'RATE_LIMITED',
          headers: { 'Retry-After': String(error.retryAfter) },
        }
      );
    const upstreamStatus =
      error && typeof error === 'object' && 'status' in error
        ? Number(error.status)
        : 0;
    const errorCode =
      upstreamStatus === 429 ? 'RATE_LIMITED' : 'AI_PROVIDER_UNAVAILABLE';
    return reply(
      {
        error: [401, 403].includes(upstreamStatus)
          ? 'Provider từ chối API key hoặc quyền dùng model.'
          : upstreamStatus === 404
            ? 'Provider không tìm thấy model hoặc endpoint. Kiểm tra lại Cài đặt.'
            : upstreamStatus === 429
              ? 'Nhà cung cấp AI đang giới hạn yêu cầu. Thử lại sau.'
              : 'Không hoàn tất được yêu cầu AI. Gửi mã yêu cầu cho quản trị viên để kiểm tra.',
        code: errorCode,
        requestId,
      },
      {
        status: upstreamStatus === 429 ? 429 : 502,
        errorCode,
        headers: upstreamStatus === 429 ? { 'Retry-After': '60' } : {},
      }
    );
  } finally {
    await release?.();
  }
}
