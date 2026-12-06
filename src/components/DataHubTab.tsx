'use client';

import { useRef, useState } from 'react';
import { Sparkles, UploadCloud } from 'lucide-react';
import type { AnalysisHistoryItem, ImportedAdsSummary } from '@/types/mmo';

interface DataHubTabProps {
  customSkusCount: number;
  importedAdsSummary: ImportedAdsSummary | null;
  analysisHistory: AnalysisHistoryItem[];
  aiConfigured: boolean;
  onProcessFile: (file: File) => void;
  onDownloadSampleSkuCsv: () => void;
  onDownloadSampleAdsCsv: () => void;
  onClearImported: () => void;
  onRunAiFetchSkus: (prompt: string) => Promise<string>;
  onClearHistory: () => void;
  onExportJson: () => void;
  onExportAllCsv: () => void;
}

export function DataHubTab({
  customSkusCount,
  importedAdsSummary,
  analysisHistory,
  aiConfigured,
  onProcessFile,
  onDownloadSampleSkuCsv,
  onDownloadSampleAdsCsv,
  onClearImported,
  onRunAiFetchSkus,
  onClearHistory,
  onExportJson,
  onExportAllCsv,
}: DataHubTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [aiPrompt, setAiPrompt] = useState(
    'Tìm 3 SKU dropshipping phi thương hiệu, không điện tử, nhẹ <1kg, bán tốt ở mức $49.99-$99.99 cho thị trường US'
  );
  const [aiBusy, setAiBusy] = useState(false);
  const [aiOutput, setAiOutput] = useState('');

  async function handleAiSubmit() {
    if (!aiPrompt.trim() || aiBusy) return;
    setAiBusy(true);
    setAiOutput('Đang kết nối AI Research phía máy chủ (Next.js Route Handler)...');
    try {
      const msg = await onRunAiFetchSkus(aiPrompt.trim());
      setAiOutput(msg);
    } catch (err) {
      setAiOutput('Lỗi: ' + (err instanceof Error ? err.message : 'Không gọi được AI.'));
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* CSV / JSON Importer */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div>
            <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 mono">
              NẠP DỮ LIỆU THỰC TẾ
            </span>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 mt-1.5">
              Import CSV / JSON (Kalodata, FastMoss, Helium 10, Ads Manager)
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Tự động nhận diện cột Sản phẩm hoặc cột Quảng cáo để cập nhật toàn hệ thống.
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer?.files?.[0];
              if (file) onProcessFile(file);
            }}
            className={`border-2 border-dashed rounded-xl p-5 text-center transition ${
              dragging
                ? 'border-teal-600 bg-teal-50/40'
                : 'border-slate-300 bg-slate-50 hover:border-teal-500'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onProcessFile(file);
                e.target.value = '';
              }}
            />
            <UploadCloud className="w-8 h-8 text-teal-600 mx-auto mb-2" />
            <p className="text-xs sm:text-sm font-semibold text-slate-700 mb-3">
              Kéo thả tệp .csv / .json vào đây hoặc chọn từ máy
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 transition cursor-pointer"
              >
                Chọn tệp CSV / JSON
              </button>
              <button
                type="button"
                onClick={onDownloadSampleSkuCsv}
                className="px-3 py-2 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                Tải CSV mẫu (SKU)
              </button>
              <button
                type="button"
                onClick={onDownloadSampleAdsCsv}
                className="px-3 py-2 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                Tải CSV mẫu (Ads)
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-100">
            <span>
              {customSkusCount > 0 || importedAdsSummary
                ? `Đã nạp ${customSkusCount} SKU ngoài${importedAdsSummary ? ' + báo cáo Ads Manager' : ''}.`
                : 'Chưa nạp dữ liệu ngoài (đang dùng 45 SKU chuẩn).'}
            </span>
            <button
              type="button"
              onClick={onClearImported}
              className="text-rose-700 font-semibold hover:underline cursor-pointer"
            >
              Xóa dữ liệu nạp
            </button>
          </div>
        </div>

        {/* Server-Side AI Real-Time Research */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 mono">
                SERVER-SIDE AI RESEARCH
              </span>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 mt-1.5">
                Nghiên cứu SKU &amp; Viết Hook Ads Trực tiếp phía Máy chủ
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Chạy qua Next.js Server API (<span className="mono">/api/ai</span>) — sẵn sàng cho nút{' '}
                <strong>&quot;Phân tích lại&quot;</strong>, <strong>&quot;Gọi AI lấy SKU&quot;</strong> và{' '}
                <strong>&quot;Viết 3 Hook Ads&quot;</strong>.
              </p>
            </div>
            <span
              className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                aiConfigured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  aiConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {aiConfigured ? 'Sẵn sàng' : 'Chưa gắn Secret'}
            </span>
          </div>

          <div className="space-y-2">
            <label htmlFor="ai-prompt-input" className="block text-xs font-semibold text-slate-600">
              Yêu cầu AI tìm thêm SKU mới (tự động lọc không thương hiệu/điện tử)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                id="ai-prompt-input"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAiSubmit();
                }}
                className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={aiBusy}
                onClick={handleAiSubmit}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-indigo-700 text-white hover:bg-indigo-800 disabled:opacity-60 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiBusy ? 'Đang gọi AI...' : 'Gọi AI lấy SKU'}
              </button>
            </div>
          </div>

          {aiOutput && (
            <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-700 max-h-36 overflow-y-auto">
              {aiOutput}
            </div>
          )}
        </div>
      </div>

      {/* Audit Log & Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Lịch sử Phiên &quot;Phân tích lại&quot; (Audit Log)
            </h3>
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-slate-500 hover:text-rose-700 font-medium cursor-pointer"
            >
              Xóa lịch sử
            </button>
          </div>

          <div className="space-y-2 text-xs text-slate-600">
            {analysisHistory.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-slate-500">
                Chưa có phiên &quot;Phân tích lại&quot; nào. Hãy bấm nút{' '}
                <strong>Phân tích lại</strong> ở góc trên để chạy phiên đầu tiên.
              </div>
            ) : (
              analysisHistory.slice(0, 8).map((h, i) => (
                <div
                  key={`${h.time}-${i}`}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900">{h.title}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">{h.summary}</div>
                  </div>
                  <span className="mono text-[11px] text-teal-700 font-semibold shrink-0">
                    {h.time}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Sao lưu &amp; Chia sẻ Dữ liệu</h3>
            <p className="text-xs text-slate-600 mt-1">
              Xuất toàn bộ 45+ SKU, cấu hình mức giá tệp khách hàng, tỷ giá FX và lịch sử phân tích.
            </p>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={onExportJson}
              className="w-full px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer"
            >
              Tải xuống Backup JSON
            </button>
            <button
              type="button"
              onClick={onExportAllCsv}
              className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 transition cursor-pointer"
            >
              Xuất toàn bộ SKU ra CSV
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
