import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { CATEGORIES } from '@/lib/market-data';

const MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 30000,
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
  let body: {
    action?: 'fetch_skus' | 'ad_hooks' | 'test';
    prompt?: string;
    region?: string;
    focus?: string;
    skuTitle?: string;
    price?: number | string;
  };

  try {
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ error: 'Nguồn yêu cầu không hợp lệ.' }, { status: 403 });
    if (Number(request.headers.get('content-length')) > 10000) return NextResponse.json({ error: 'Yêu cầu quá lớn.' }, { status: 413 });
    const raw = await request.text();
    if (raw.length > 10000) return NextResponse.json({ error: 'Yêu cầu quá lớn.' }, { status: 413 });
    body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Dữ liệu JSON phải là đối tượng.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Dữ liệu JSON gửi lên không hợp lệ.' }, { status: 400 });
  }

  const action = body.action || 'test';
  if (!['test', 'fetch_skus', 'ad_hooks'].includes(action)) return NextResponse.json({ error: 'Hành động AI không được hỗ trợ.' }, { status: 400 });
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
          systemInstruction: 'Bạn đề xuất ý tưởng nghiên cứu chưa được kiểm chứng. Không có quyền truy cập dữ liệu sàn hoặc quảng cáo trực tiếp. Không bịa nguồn, doanh số, bằng chứng hoặc kết quả đã xác thực. Mọi giá, chi phí, cạnh tranh và tăng trưởng chỉ là giả định. Trường evidence phải mô tả giả thuyết và dữ liệu cần thu thập để xác minh. Không khẳng định sản phẩm an toàn hoặc miễn rủi ro IP.',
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
                evidence: { type: Type.STRING, description: 'Giả thuyết nhu cầu chưa kiểm chứng và cách xác minh' },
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
      if (!Array.isArray(parsed)) throw new Error('Invalid model output');
      const items = parsed.slice(0, 3).filter(it => it && typeof it.name === 'string' && it.name.length <= 300 && validCategories.includes(it.category) &&
        ['price', 'cogs', 'weightKg', 'trendYoY'].every(k => typeof it[k] === 'number' && Number.isFinite(it[k])) && it.price > 0 && it.cogs >= 0 && it.weightKg > 0 && it.weightKg < 1.5 &&
        ['Thấp', 'Trung bình', 'Cao'].includes(it.competition) && ['evidence', 'angle', 'barrier'].every(k => typeof it[k] === 'string' && it[k].length <= 4000));
      if (!items.length) return NextResponse.json({ error: 'AI chưa trả về ý tưởng đúng cấu trúc. Hãy thử lại.' }, { status: 502 });
      return NextResponse.json({ items, model: MODEL_NAME, status: 'estimated', generatedAt: new Date().toISOString(), method: 'LLM hypotheses, no marketplace retrieval' });
    }

    return NextResponse.json({ error: 'Hành động AI không được hỗ trợ.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: 'Không hoàn tất được yêu cầu AI. Kiểm tra cấu hình mô hình, hạn mức hoặc thử lại sau.' }, { status: 502 });
  }
}
