'use client';

export default function ErrorPage({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="max-w-xl mx-auto p-8 space-y-4">
      <h1 className="font-bold text-xl">Không mở được MarPilot</h1>
      <p>
        Hãy thử lại. Dữ liệu trên thiết bị không bị tự xóa khi trang gặp lỗi.
      </p>
      <button className="workspace-button" onClick={retry}>
        Thử lại
      </button>
      <a className="block underline" href="/?tab=sync">
        Mở trung tâm dữ liệu
      </a>
    </main>
  );
}
