'use client';

import { useState } from 'react';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { CustomCheckbox, CustomSelect } from '@/components/ui/CustomControls';
import {
  applyImportDuplicatePolicy,
  autoGuessMapping,
  parseRawImportContent,
  previewImportWizard,
  WIZARD_MAPPABLE_FIELDS,
  type DuplicatePolicy,
  type ImportWizardPreview,
  type WizardFieldKey,
} from '@/domain/products/import-wizard';
import type { FxRates, SkuItem } from '@/types/mmo';
import {
  detectSuggestedLocale,
  type NumberLocale,
} from '@/lib/number-parse';

interface ImportWizardPanelProps {
  fxRates: FxRates;
  fxUpdatedAt: string;
  defaultLocale?: NumberLocale;
  onCommitImport: (
    incoming: SkuItem[],
    policy: DuplicatePolicy,
    sourceName: string
  ) => Promise<{ added: number; updated: number; skipped: number }>;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}

export function ImportWizardPanel({
  fxRates,
  fxUpdatedAt,
  defaultLocale = 'en-US',
  onCommitImport,
  onToast,
}: ImportWizardPanelProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sourceName, setSourceName] = useState('wizard-import.csv');
  const [rawText, setRawText] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<Partial<Record<WizardFieldKey, string>>>(
    {}
  );
  const [allowFxConversion, setAllowFxConversion] = useState(true);
  const [numberLocale, setNumberLocale] = useState<NumberLocale>(defaultLocale);
  const [duplicatePolicy, setDuplicatePolicy] =
    useState<DuplicatePolicy>('merge');
  const [preview, setPreview] = useState<ImportWizardPreview | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [committing, setCommitting] = useState(false);

  function resetWizard() {
    setStep(1);
    setRawText('');
    setHeaders([]);
    setRows([]);
    setMapping({});
    setPreview(null);
    setErrorMsg('');
  }

  function handleParseStep1(content: string, name: string) {
    setErrorMsg('');
    try {
      const parsed = parseRawImportContent(content, name);
      if (parsed.rows.length === 0) {
        throw new Error('Không tìm thấy dòng dữ liệu nào để ánh xạ cột.');
      }
      setSourceName(name);
      setHeaders(parsed.headers);
      setRows(parsed.rows);
      setMapping(autoGuessMapping(parsed.headers));
      setNumberLocale(detectSuggestedLocale(parsed.rows));
      setStep(2);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Nội dung tệp không hợp lệ.'
      );
    }
  }

  function handleRunDryRun() {
    setErrorMsg('');
    try {
      const result = previewImportWizard({
        rows,
        sourceName,
        headers,
        columnMapping: mapping,
        allowFxConversion,
        fxRates,
        fxUpdatedAt,
        numberLocale,
      });
      setPreview(result);
      setStep(3);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Lỗi kiểm tra trước khi nạp.'
      );
    }
  }

  async function handleCommit() {
    if (!preview || preview.validSkus.length === 0 || committing) return;
    setCommitting(true);
    setErrorMsg('');
    try {
      const stats = await onCommitImport(
        preview.validSkus,
        duplicatePolicy,
        sourceName
      );
      onToast?.(
        `Hoàn tất Import Wizard (${sourceName}): thêm mới ${stats.added}, cập nhật ${stats.updated}, bỏ qua ${stats.skipped} SKU.`
      );
      resetWizard();
      setOpen(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể lưu dữ liệu import.'
      );
    } finally {
      setCommitting(false);
    }
  }

  return (
    <section
      data-testid="import-wizard-panel"
      className="enterprise-card rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionTitle
            as="h3"
            icon="sliders"
            className="text-sm sm:text-base font-bold text-slate-900"
          >
            Trình thuật sĩ Import 5 Bước (Ánh xạ Cột, Đa tiền tệ &amp; Kiểm lỗi)
          </SectionTitle>
          <p className="text-xs text-slate-600 mt-0.5">
            Dành cho tệp CSV/JSON có tên cột tùy chỉnh, báo giá ngoại tệ
            (EUR/GBP/CAD/AUD/VND → USD) hoặc cần chọn chính sách xử lý trùng SKU.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (open) resetWizard();
            setOpen((prev) => !prev);
          }}
          className="workspace-button"
        >
          {open ? 'Đóng trình thuật sĩ' : 'Mở Trình thuật sĩ Import 5 bước'}
        </button>
      </div>

      {open && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-4 text-xs">
          <div className="flex flex-wrap gap-2 text-[11px] font-bold mono">
            <span
              className={`px-2.5 py-1 rounded-lg ${
                step === 1
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              1. Tải / Dán dữ liệu
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg ${
                step === 2
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              2–3. Ánh xạ Cột &amp; Quy đổi FX
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg ${
                step === 3
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              4–5. Kiểm lỗi Từng Dòng &amp; Ghi nhận
            </span>
          </div>

          {step === 1 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="workspace-button cursor-pointer">
                  <span>Chọn tệp cho Wizard (.csv / .json)</span>
                  <input
                    data-testid="wizard-file-input"
                    type="file"
                    accept=".csv,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        const txt = String(ev.target?.result ?? '');
                        setRawText(txt);
                        handleParseStep1(txt, f.name);
                      };
                      reader.readAsText(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <span className="text-slate-500">
                  hoặc dán trực tiếp dữ liệu CSV/JSON vào ô bên dưới:
                </span>
              </div>
              <textarea
                aria-label="Nội dung CSV hoặc JSON cho Import Wizard"
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={'item_title,retail_price,curr,unit_cost\n"Bamboo Organizer",68.00,CAD,14.50'}
                className="workspace-input w-full min-h-28 mono"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!rawText.trim()}
                  onClick={() =>
                    handleParseStep1(rawText, 'pasted-wizard-data.csv')
                  }
                  className="workspace-button"
                >
                  Tiếp tục Ánh xạ Cột →
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-900">
                  Đã đọc {rows.length} dòng từ {sourceName} ({headers.length}{' '}
                  cột gốc)
                </span>
                <div className="flex items-center gap-2">
                  <CustomCheckbox
                    ariaLabel="Cho phép quy đổi ngoại tệ sang USD"
                    checked={allowFxConversion}
                    onChange={setAllowFxConversion}
                  />
                  <span>
                    Quy đổi ngoại tệ (EUR, GBP, CAD, AUD, VND) sang USD theo tỷ
                    giá hiện hành
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {WIZARD_MAPPABLE_FIELDS.map((field) => (
                  <div key={field.key} className="space-y-1">
                    <span className="block text-[11px] font-semibold text-slate-700">
                      {field.label}
                    </span>
                    <CustomSelect
                      size="sm"
                      className="w-full"
                      ariaLabel={`Ánh xạ ${field.label}`}
                      value={mapping[field.key] ?? ''}
                      onChange={(val) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: val || undefined,
                        }))
                      }
                      options={[
                        { value: '', label: '— Không ánh xạ —' },
                        ...headers.map((h) => ({ value: h, label: h })),
                      ]}
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Định dạng số trong tệp:
                  </span>
                  <CustomSelect
                    size="sm"
                    ariaLabel="Định dạng số trong tệp"
                    value={numberLocale}
                    onChange={(v) => setNumberLocale(v as NumberLocale)}
                    options={[
                      { value: 'en-US', label: 'en-US (1,234.56)' },
                      { value: 'vi-VN', label: 'vi-VN / EU (1.234,56)' },
                    ]}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-3 py-1.5 rounded-lg font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                  >
                    ← Quay lại
                  </button>
                  <button
                    type="button"
                    onClick={handleRunDryRun}
                    className="workspace-button"
                  >
                    Chạy Kiểm lỗi Dry-Run →
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                  <div className="text-[11px] text-emerald-800">
                    Dòng hợp lệ
                  </div>
                  <div className="text-lg font-extrabold text-emerald-900 mono">
                    {preview.validSkus.length}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                  <div className="text-[11px] text-amber-800">
                    Dòng có cảnh báo
                  </div>
                  <div className="text-lg font-extrabold text-amber-900 mono">
                    {preview.warningCount}
                  </div>
                </div>
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3">
                  <div className="text-[11px] text-rose-800">
                    Dòng lỗi bị loại
                  </div>
                  <div className="text-lg font-extrabold text-rose-900 mono">
                    {preview.invalidCount}
                  </div>
                </div>
              </div>

              {preview.issues.length > 0 && (
                <div className="rounded-xl bg-white border border-slate-200 p-3 max-h-36 overflow-y-auto space-y-1">
                  {preview.issues.slice(0, 25).map((iss, idx) => (
                    <div
                      key={`${iss.rowNumber}-${idx}`}
                      className={
                        iss.severity === 'error'
                          ? 'text-rose-700'
                          : 'text-amber-800'
                      }
                    >
                      [{iss.severity.toUpperCase()}] {iss.message}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700">
                    Chính sách xử lý trùng SKU:
                  </span>
                  <CustomSelect
                    size="sm"
                    ariaLabel="Chính sách xử lý trùng SKU"
                    value={duplicatePolicy}
                    onChange={(v) => setDuplicatePolicy(v as DuplicatePolicy)}
                    options={[
                      {
                        value: 'merge',
                        label: 'Gộp & cập nhật SKU trùng (Giữ ID theo dõi)',
                      },
                      {
                        value: 'skip',
                        label: 'Bỏ qua SKU đã tồn tại (Chỉ thêm mới)',
                      },
                      {
                        value: 'create_new',
                        label: 'Tạo bản ghi độc lập mới',
                      },
                    ]}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-3 py-1.5 rounded-lg font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                  >
                    ← Sửa ánh xạ
                  </button>
                  <button
                    type="button"
                    disabled={preview.validSkus.length === 0 || committing}
                    onClick={handleCommit}
                    className="workspace-button"
                  >
                    {committing
                      ? 'Đang ghi nhận…'
                      : `Ghi nhận ${preview.validSkus.length} SKU hợp lệ`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="text-rose-700 font-semibold">
              {errorMsg}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export { applyImportDuplicatePolicy };
