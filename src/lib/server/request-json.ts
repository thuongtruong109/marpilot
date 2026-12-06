export class RequestError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}
export async function boundedJson(
  request: Request,
  maxBytes = 10000,
  timeoutMs = 5000
): Promise<Record<string, unknown>> {
  if (
    !request.headers
      .get('content-type')
      ?.toLowerCase()
      .startsWith('application/json')
  )
    throw new RequestError('Cần gửi JSON.', 415);
  if (Number(request.headers.get('content-length')) > maxBytes)
    throw new RequestError('Yêu cầu quá lớn.', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError('Thiếu dữ liệu JSON.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, timeoutMs);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new RequestError('Yêu cầu quá lớn.', 413);
      }
      chunks.push(value);
    }
    if (timedOut) throw new RequestError('Hết thời gian đọc yêu cầu.', 408);
    const buffer = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const parsed = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    );
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      throw new RequestError('JSON phải là đối tượng.');
    return parsed;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError('JSON không hợp lệ.');
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const expected = process.env.APP_URL || new URL(request.url).origin;
  try {
    return (
      origin !== null && new URL(origin).origin === new URL(expected).origin
    );
  } catch {
    return false;
  }
}
