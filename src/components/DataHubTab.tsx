'use client';

import { useRef, useState } from 'react';
import { Sparkles, UploadCloud } from 'lucide-react';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { CustomSelect } from '@/components/ui/CustomControls';
import { AiAccessPanel } from './workspace/AiAccessPanel';
import { RecoveryActions } from '@/components/workspace/StorageStatus';
import { BusinessWorkspacePanel } from '@/features/workspace/BusinessWorkspacePanel';
import { ProductRadarPanel } from '@/features/workspace/ProductRadarPanel';
import {
  ImportWizardPanel,
  type applyImportDuplicatePolicy,
} from '@/features/workspace/ImportWizardPanel';
import type { DuplicatePolicy } from '@/domain/products/import-wizard';
import type { NumberLocale } from '@/lib/number-parse';
import type {
  AnalysisHistoryItem,
  FxRates,
  ImportedAdsSummary,
  SkuItem,
} from '@/types/mmo';

interface DataHubTabProps {
  customSkusCount: number;
  filteredSkusCount: number;
  allSkusCount: number;
  importedAdsSummary: ImportedAdsSummary | null;
  analysisHistory: AnalysisHistoryItem[];
  aiConfigured: boolean;
  fxRates: FxRates;
  fxUpdatedAt: string;
  onProcessFile: (file: File, locale?: NumberLocale) => void;
  onCommitWizardImport: (
    incoming: SkuItem[],
    policy: DuplicatePolicy,
    sourceName: string
  ) => Promise<ReturnType<typeof applyImportDuplicatePolicy>>;
  onDownloadSampleSkuCsv: () => void;
  onDownloadSampleAdsCsv: () => void;
  onClearImported: () => void;
  onRunAiFetchSkus: (prompt: string) => Promise<string>;
  onClearHistory: () => void;
  onExportJson: () => void;
  onExportFilteredCsv: () => void;
  onExportAllCsv: () => void;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}

export function DataHubTab({
  customSkusCount,
  filteredSkusCount,
  allSkusCount,
  importedAdsSummary,
  analysisHistory,
  aiConfigured,
  fxRates,
  fxUpdatedAt,
  onProcessFile,
  onCommitWizardImport,
  onDownloadSampleSkuCsv,
  onDownloadSampleAdsCsv,
  onClearImported,
  onRunAiFetchSkus,
  onClearHistory,
  onExportJson,
  onExportFilteredCsv,
  onExportAllCsv,
  onToast,
}: DataHubTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [importLocale, setImportLocale] = useState<NumberLocale>('en-US');
  const [aiPrompt, setAiPrompt] = useState(
    'Tìm 3 SKU dropshipping phi thương hiệu, không điện tử, nhẹ <1kg, bán tốt ở mức $49.99-$99.99 cho thị trường US'
  );
  const [aiBusy, setAiBusy] = useState(false);
  const [aiOutput, setAiOutput] = useState('');

  async function handleAiSubmit() {
    if (!aiPrompt.trim() || aiBusy) return;
    setAiBusy(true);
    setAiOutput('Đang tạo ý tưởng nghiên cứu chưa kiểm chứng…');
    try {
      const msg = await onRunAiFetchSkus(aiPrompt.trim());
      setAiOutput(msg);
    } catch (err) {
      setAiOutput(
        'Lỗi: ' + (err instanceof Error ? err.message : 'Không gọi được AI.')
      );
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="enterprise-card rounded-2xl p-5 space-y-4">
        <SectionTitle as="h2" icon="database" className="text-base font-bold">
          Data Intelligence · Nguồn &amp; kết nối
        </SectionTitle>
        <p className="text-xs text-slate-600">
          Workspace mặc định lưu trong IndexedDB có transaction; dữ liệu
          localStorage cũ được giữ làm bản phục hồi. Khi kích hoạt Business
          Workspace bên dưới, dữ liệu được đồng bộ có kiểm soát phiên bản lên
          kho SQLite ACID đa người dùng.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            [
              'CSV / JSON & Import Wizard',
              'Đang hoạt động trực tiếp',
              'Nạp 1 chạm hoặc qua Wizard 5 bước ánh xạ cột, quy đổi ngoại tệ xác định; tối đa 5 MB / 10.000 dòng; backup JSON tối đa 64 MB.',
            ],
            [
              'Shopify / TikTok / Amazon SP-API',
              'Cần đăng ký OAuth App',
              'Hợp đồng CommerceConnector đã sẵn sàng; cần OAuth credentials để đồng bộ đơn hàng & payout trực tiếp.',
            ],
            [
              'Meta / Google / TikTok Ads',
              'Nhập báo cáo qua tệp',
              'Chưa gắn OAuth Ads trực tiếp; hỗ trợ chuẩn hóa báo cáo Ads Manager không gộp sai conversion đa kênh.',
            ],
            [
              'Business Workspace (SQLite WAL)',
              'Sẵn sàng đa người dùng',
              'Hỗ trợ RBAC 5 vai trò, khóa kỳ kế toán, Idempotency-Key, Outbox ngoại tuyến và nhật ký kiểm toán.',
            ],
          ].map(([name, state, note]) => (
            <div key={name} className="rounded-xl border border-slate-200 p-3">
              <SectionTitle
                as="h3"
                icon="database"
                className="text-sm font-bold"
              >
                {name}
              </SectionTitle>
              <p className="text-xs font-semibold text-teal-700 mt-2">
                {state}
              </p>
              <p className="text-xs text-slate-500 mt-1">{note}</p>
            </div>
          ))}
        </div>
        <div className="border-t border-slate-200 pt-3 text-xs leading-5">
          <strong>Nguồn vĩ mô đã đối chiếu ngày 06/12/2026:</strong> U.S. Census
          Bureau, công bố 19/11/2026: doanh thu TMĐT Mỹ Q3/2026 điều chỉnh mùa
          vụ 347,3 tỷ USD, tăng 10,4% YoY, chiếm 17,9% bán lẻ.{' '}
          <a
            className="text-teal-700 underline"
            href="https://www.census.gov/retail/ecommerce.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            Xem báo cáo gốc ↗
          </a>
          <p className="text-slate-500">
            Đây là ước tính thống kê chính thức của quý, không xác nhận các chỉ
            số SKU hoặc dự báo cả năm trong danh mục.
          </p>
        </div>
      </section>

      <BusinessWorkspacePanel onToast={onToast} />
      <ProductRadarPanel />

      <RecoveryActions />
      <AiAccessPanel />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1-Click CSV / JSON Importer */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div>
            <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 mono">
              NẠP DỮ LIỆU THỰC TẾ (USD CHUẨN)
            </span>
            <SectionTitle
              as="h2"
              icon="database"
              className="text-sm sm:text-base font-bold text-slate-900 mt-1.5"
            >
              Import CSV / JSON (Kalodata, FastMoss, Helium 10, Ads Manager)
            </SectionTitle>
            <p className="text-xs text-slate-600 mt-1">
              Tự động nhận diện cột Sản phẩm (USD) hoặc cột Quảng cáo hoặc tệp
              Backup JSON v2/v3.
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
              if (file) onProcessFile(file, importLocale);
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
                if (file) onProcessFile(file, importLocale);
                e.target.value = '';
              }}
            />
            <UploadCloud className="w-8 h-8 text-teal-600 mx-auto mb-2" />
            <p className="text-xs sm:text-sm font-semibold text-slate-700 mb-3">
              Kéo thả tệp .csv / .json vào đây hoặc chọn từ máy
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
              <span className="text-xs font-semibold text-slate-600">
                Định dạng số:
              </span>
              <CustomSelect
                size="sm"
                ariaLabel="Định dạng số khi nhập tệp nhanh"
                value={importLocale}
                onChange={(v) => setImportLocale(v as NumberLocale)}
                options={[
                  { value: 'en-US', label: 'en-US (1,234.56)' },
                  { value: 'vi-VN', label: 'vi-VN / EU (1.234,56)' },
                ]}
              />
            </div>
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
                : 'Chưa nạp dữ liệu ngoài (đang dùng danh mục mô phỏng).'}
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
                AI · Ý TƯỞNG NGHIÊN CỨU
              </span>
              <SectionTitle
                as="h2"
                icon="sparkles"
                className="text-sm sm:text-base font-bold text-slate-900 mt-1.5"
              >
                Đề xuất SKU &amp; nội dung quảng cáo
              </SectionTitle>
              <p className="text-xs text-slate-600 mt-1">
                AI tạo giả thuyết và gợi ý nội dung, chưa truy cập dữ liệu sàn
                hoặc tài khoản quảng cáo. Giá, xu hướng và nhu cầu phải đối
                chiếu trước khi sử dụng.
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
              {aiConfigured ? 'Đã cấu hình khóa' : 'Cần cấu hình AI'}
            </span>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="ai-prompt-input"
              className="block text-xs font-semibold text-slate-600"
            >
              Yêu cầu AI tìm thêm SKU mới (tự động lọc không thương hiệu/điện
              tử)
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
                disabled={aiBusy || !aiConfigured}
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

      <ImportWizardPanel
        fxRates={fxRates}
        fxUpdatedAt={fxUpdatedAt}
        defaultLocale={importLocale}
        onCommitImport={onCommitWizardImport}
        onToast={onToast}
      />

      {/* Audit Log & Centralized Export Center */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <SectionTitle
              as="h3"
              icon="database"
              className="text-sm font-bold text-slate-900"
            >
              Lịch sử Phiên &quot;Phân tích lại&quot; (Audit Log)
            </SectionTitle>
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
                <strong>Phân tích lại</strong> ở góc trên để chạy phiên đầu
                tiên.
              </div>
            ) : (
              analysisHistory.slice(0, 8).map((h, i) => (
                <div
                  key={`${h.time}-${i}`}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900">{h.title}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {h.summary}
                    </div>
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
            <SectionTitle
              as="h3"
              icon="database"
              className="text-sm font-bold text-slate-900"
            >
              Trung tâm Sao lưu &amp; Xuất Dữ liệu (Export Center)
            </SectionTitle>
            <p className="text-xs text-slate-600 mt-1">
              Phân biệt rõ phạm vi xuất: Snapshot JSON v3 đầy đủ (toàn bộ 10
              phân hệ), tập SKU đang khớp bộ lọc hiện tại (mọi trang), hoặc toàn
              bộ danh mục không phân trang.
            </p>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={onExportJson}
              className="w-full px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer"
            >
              Tải xuống Backup JSON (Snapshot v3)
            </button>
            <button
              type="button"
              onClick={onExportFilteredCsv}
              className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-teal-50 border border-teal-200 text-teal-900 hover:bg-teal-100 transition cursor-pointer"
            >
              Xuất SKU đang lọc ra CSV ({filteredSkusCount} SKU · mọi trang)
            </button>
            <button
              type="button"
              onClick={onExportAllCsv}
              className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 transition cursor-pointer"
            >
              Xuất toàn bộ SKU ra CSV ({allSkusCount} SKU)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
