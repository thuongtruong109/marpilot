'use client';

export default function GlobalError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="vi">
      <body
        style={{
          fontFamily: 'sans-serif',
          maxWidth: 640,
          margin: '80px auto',
          padding: 24,
        }}
      >
        <h1>MarPilot gặp lỗi khởi tạo</h1>
        <p>Dữ liệu trên thiết bị vẫn được giữ. Hãy thử tải lại ứng dụng.</p>
        <button onClick={retry}>Thử lại</button>
      </body>
    </html>
  );
}
