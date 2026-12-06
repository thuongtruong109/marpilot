import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { CATEGORIES } from '@/lib/market-data';

const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function GET() {
  return NextResponse.json({
    configured: Boolean(process.env.GEMINI_API_KEY),
    model: MODEL_NAME,
    mode: 'server-side',
  });
}

export async function POST(request: NextRequest) {
  const ai = getGeminiClient();
  if (!ai) {
    return NextResponse.json(
      {
        error:
          'Dịch vụ AI phía máy chủ chưa có GEMINI_API_KEY. Hãy kiểm tra khóa trong mục Settings > Secrets.',
      },
      { status: 503 }
    );
  }

  let body: {
    action?: 'fetch_skus' | 'ad_hooks' | 'test';
    prompt?: string;
    region?: string;
    focus?: string;
    skuTitle?: string;
    price?: number | string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu JSON gửi lên không hợp lệ.' }, { status: 400 });
  }

  const action = body.action || 'test';
  const validCategories = CATEGORIES.filter((c) => c.id !== 'all').map((c) => c.id);

  try {
    if (action === 'test') {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: 'Trả lời đúng 2 từ: OK 2026',
      });
      return NextResponse.json({
        ok: true,
        text: (response.text || 'OK 2026').trim(),
        model: MODEL_NAME,
      });
    }

    if (action === 'ad_hooks') {
      const skuTitle = String(body.skuTitle || '').slice(0, 200);
      const price = String(body.price || '49.99').slice(0, 20);
      const region = String(body.region || 'US').slice(0, 10);

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Viết 3 hook video TikTok/Meta Ads ngắn gọn (2 giây đầu, phong cách UGC tự nhiên) bằng tiếng Anh kèm dịch tiếng Việt cho sản phẩm dropshipping bán mức giá $${price} tại ${region}: "${skuTitle}". Trình bày rõ từng số 1, 2, 3, mỗi hook ghi nhãn góc đánh (VD: [Stop-Scroll], [Before/After], [Value Anchor]).`,
      });

      return NextResponse.json({
        text: (response.text || '').trim(),
      });
    }

    if (action === 'fetch_skus') {
      const region = String(body.region || 'US').slice(0, 10);
      const focus = String(body.focus || '').slice(0, 300);
      const customPrompt = String(body.prompt || '').slice(0, 600);

      const promptText = customPrompt
        ? `${customPrompt}. Chỉ chọn sản phẩm phi thương hiệu (non-brand), không điện tử/pin, nhẹ <1.5kg cho thị trường ${region}. Category phải thuộc 1 trong các ngành sau: ${validCategories.join(', ')}.`
        : `Tìm 3 SKU dropshipping 2026 phi thương hiệu, không điện tử/pin, nhẹ <1.5kg, phù hợp phân khúc $49.99-$119.99 cho thị trường ${region}${focus ? `, tập trung ngách: ${focus}` : ''}. Category phải thuộc 1 trong các ngành sau: ${validCategories.join(', ')}.`;

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: promptText,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING, description: 'Tên sản phẩm tiếng Việt + thuật ngữ tiếng Anh trong ngoặc' },
                category: { type: Type.STRING, description: 'Một trong 15 ngành hàng chuẩn' },
                price: { type: Type.NUMBER, description: 'Giá bán lẻ đề xuất (USD)' },
                cogs: { type: Type.NUMBER, description: 'Giá nhập xưởng 1688/POD (USD)' },
                weightKg: { type: Type.NUMBER, description: 'Trọng lượng (kg), dưới 1.5' },
                competition: { type: Type.STRING, description: 'Thấp, Trung bình, hoặc Cao' },
                trendYoY: { type: Type.NUMBER, description: 'Tốc độ tăng trưởng YoY (%)' },
                evidence: { type: Type.STRING, description: 'Bằng chứng nhu cầu thị trường 2026' },
                angle: { type: Type.STRING, description: 'Góc đánh Marketing & nâng AOV' },
                barrier: { type: Type.STRING, description: 'Rào cản vận hành hoặc pháp lý cần lưu ý' },
              },
              required: ['name', 'category', 'price', 'cogs', 'weightKg', 'competition', 'trendYoY', 'evidence', 'angle', 'barrier'],
            },
          },
        },
      });

      const rawText = (response.text || '[]').trim();
      const parsed = JSON.parse(rawText);
      const items = Array.isArray(parsed) ? parsed.slice(0, 3) : [];
      return NextResponse.json({ items, model: MODEL_NAME });
    }

    return NextResponse.json({ error: 'Hành động AI không được hỗ trợ.' }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi không xác định khi gọi Gemini API.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
