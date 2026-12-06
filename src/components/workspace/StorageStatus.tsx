'use client';

import {
  downloadFile,
  exportRawRecovery,
  latestRecoveryBackup,
} from '@/lib/workspace-storage';

export function StorageStatus({
  error,
  onRetry,
}: {
  error?: string;
  ready?: boolean;
  saving?: boolean;
  onRetry?: () => void;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      data-print-exclude
      className="rounded-xl border border-rose-200 text-rose-700 bg-rose-50 p-3 text-xs"
    >
      <p>{error}</p>
      <button
        type="button"
        className="mt-2 underline font-semibold"
        onClick={async () =>
          downloadFile(
            'marpilot-raw-recovery.json',
            JSON.stringify(await exportRawRecovery(), null, 2)
          )
        }
      >
        Xuất dữ liệu gốc để phục hồi
      </button>
      {onRetry && (
        <button type="button" className="ml-3 underline" onClick={onRetry}>
          Thử đọc lại
        </button>
      )}
    </div>
  );
}

export function RecoveryActions() {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className="workspace-button"
        onClick={async () =>
          downloadFile(
            'marpilot-raw-recovery.json',
            JSON.stringify(await exportRawRecovery(), null, 2)
          )
        }
      >
        Xuất bản phục hồi thô
      </button>
      <button
        type="button"
        className="workspace-button"
        onClick={async (event) => {
          const button = event.currentTarget;
          try {
            downloadFile(
              'marpilot-before-restore.json',
              JSON.stringify(await latestRecoveryBackup(), null, 2)
            );
          } catch (error) {
            button.textContent =
              error instanceof Error ? error.message : 'Chưa có điểm phục hồi.';
          }
        }}
      >
        Tải điểm trước lần khôi phục gần nhất
      </button>
    </div>
  );
}
