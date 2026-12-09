'use client';

import type { RefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Compass,
  Database,
  Printer,
  Search,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import { CustomSelect, SegmentedControl } from '@/components/ui/CustomControls';
import {
  CATEGORIES,
  MONTH_OPTIONS,
  QUARTER_OPTIONS,
} from '@/lib/market-data';
import type { DatasetMode } from '@/domain/products/scoring';
import type {
  CategoryItem,
  MacroVertical,
  QuarterCode,
  RegionCode,
  SearchScope,
  SkuItem,
  TimeMode,
} from '@/types/mmo';

const REGION_BUTTONS: { code: RegionCode; label: string }[] = [
  { code: 'US', label: 'US' },
  { code: 'EU', label: 'EU' },
  { code: 'UK', label: 'UK' },
  { code: 'CA', label: 'CA' },
  { code: 'AU', label: 'AU' },
];

const PLATFORM_BUTTONS = [
  'all',
  'Shopify',
  'Amazon',
  'TikTok Shop',
  'Walmart',
  'Etsy',
] as const;

const COMP_BUTTONS = ['all', 'Thấp', 'Trung bình', 'Cao'] as const;

export interface AutocompleteResult {
  matchedVerts: MacroVertical[];
  matchedCats: CategoryItem[];
  matchedSkus: SkuItem[];
}

export interface DatasetHealthCounts {
  actualCount: number;
  estimatedAiCount: number;
  demoCount: number;
  fxIsLive: boolean;
  fxUpdatedAt: string;
}

interface SpotlightFilterBarProps {
  search: string;
  onChangeSearch: (next: string) => void;
  onClearSearchAll: () => void;
  dropdownOpen: boolean;
  setDropdownOpen: (open: boolean) => void;
  autocomplete: AutocompleteResult | null;
  onSelectVerticalFromSearch: (verticalId: string) => void;
  onSelectCategoryFromSearch: (categoryId: string) => void;
  onSelectSkuFromSearch: (skuName: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  dropdownRef: RefObject<HTMLDivElement | null>;
  filterPopoverRef: RefObject<HTMLDivElement | null>;
  filtersOpen: boolean;
  setFiltersOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  activeFilterCount: number;
  onResetFilters: () => void;
  region: RegionCode;
  onChangeRegion: (region: RegionCode) => void;
  datasetMode: DatasetMode;
  onChangeDatasetMode: (mode: DatasetMode) => void;
  healthCounts: DatasetHealthCounts;
  category: string;
  onChangeCategory: (cat: string) => void;
  timeMode: TimeMode;
  onChangeTimeMode: (tm: TimeMode) => void;
  quarter: QuarterCode;
  onChangeQuarter: (q: QuarterCode) => void;
  month: number;
  onChangeMonth: (m: number) => void;
  watchlistOnly: boolean;
  onToggleWatchlistOnly: () => void;
  savedCount: number;
  platform: string;
  onChangePlatform: (p: string) => void;
  competition: string;
  onChangeCompetition: (c: string) => void;
  searchScope: SearchScope;
  onChangeSearchScope: (s: SearchScope) => void;
  printing: boolean;
  onPrintPdf: () => void;
}

export function SpotlightFilterBar({
  search,
  onChangeSearch,
  onClearSearchAll,
  dropdownOpen,
  setDropdownOpen,
  autocomplete,
  onSelectVerticalFromSearch,
  onSelectCategoryFromSearch,
  onSelectSkuFromSearch,
  searchInputRef,
  dropdownRef,
  filterPopoverRef,
  filtersOpen,
  setFiltersOpen,
  activeFilterCount,
  onResetFilters,
  region,
  onChangeRegion,
  datasetMode,
  onChangeDatasetMode,
  healthCounts,
  category,
  onChangeCategory,
  timeMode,
  onChangeTimeMode,
  quarter,
  onChangeQuarter,
  month,
  onChangeMonth,
  watchlistOnly,
  onToggleWatchlistOnly,
  savedCount,
  platform,
  onChangePlatform,
  competition,
  onChangeCompetition,
  searchScope,
  onChangeSearchScope,
  printing,
  onPrintPdf,
}: SpotlightFilterBarProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-2.5 shadow-xs space-y-2">
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            autoComplete="off"
            value={search}
            onChange={(e) => {
              onChangeSearch(e.target.value);
              setDropdownOpen(Boolean(e.target.value.trim()));
            }}
            onFocus={() => {
              if (search.trim()) setDropdownOpen(true);
            }}
            placeholder="Gõ / để tìm Ngành hàng, Ngách hoặc SKU (VD: Thú cưng, Matcha, Pilates...)"
            className="w-full h-9 bg-slate-50 focus:bg-white border border-slate-200 focus:border-teal-600 rounded-xl pl-8 pr-16 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 transition"
          />
          {search.trim() && (
            <button
              type="button"
              onClick={onClearSearchAll}
              className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-rose-700 hover:bg-slate-100 transition cursor-pointer"
            >
              Xóa ✕
            </button>
          )}

          {dropdownOpen && autocomplete && (
            <div
              ref={dropdownRef}
              id="spotlight-dropdown"
              className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl z-40 max-h-72 overflow-y-auto divide-y divide-slate-100"
            >
              {autocomplete.matchedVerts.length === 0 &&
              autocomplete.matchedCats.length === 0 &&
              autocomplete.matchedSkus.length === 0 ? (
                <div className="p-3 text-xs text-slate-500">
                  Không thấy gợi ý sẵn cho &quot;<strong>{search}</strong>
                  &quot;. Bấm &quot;Phân tích lại&quot; để tìm sâu bằng AI.
                </div>
              ) : (
                <>
                  {autocomplete.matchedVerts.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase mono">
                        Khối lĩnh vực
                      </div>
                      {autocomplete.matchedVerts.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => onSelectVerticalFromSearch(v.id)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-teal-50 text-xs font-semibold text-slate-800 flex items-center justify-between cursor-pointer"
                        >
                          <span>{v.name}</span>
                          <span className="text-[10px] text-teal-700 mono">
                            Khối ngành
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {autocomplete.matchedCats.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase mono">
                        Ngành hàng (Category)
                      </div>
                      {autocomplete.matchedCats.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onSelectCategoryFromSearch(c.id)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-teal-50 text-xs font-semibold text-slate-800 flex items-center justify-between cursor-pointer"
                        >
                          <span>{c.id}</span>
                          <span className="text-[10px] text-indigo-700 mono">
                            Ngành hàng
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {autocomplete.matchedSkus.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase mono">
                        Sản phẩm &amp; Ngách (SKU)
                      </div>
                      {autocomplete.matchedSkus.map((x) => (
                        <button
                          key={String(x.id)}
                          type="button"
                          onClick={() => onSelectSkuFromSearch(x.name)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-teal-50 text-xs text-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="truncate font-medium">{x.name}</span>
                          <span className="text-[10px] text-slate-500 mono shrink-0">
                            ${Number(x.price).toFixed(2)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="toolbar-controls flex flex-wrap items-center gap-2 shrink-0">
          <div ref={filterPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                filtersOpen
                  ? 'bg-teal-50 border-teal-300 text-teal-900'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
              aria-expanded={filtersOpen}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Bộ lọc</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-teal-700 text-white mono">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {filtersOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-16 sm:top-full sm:mt-2 sm:w-[680px] rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200 shadow-2xl shadow-slate-900/15 p-4 z-50 space-y-3.5"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-900">
                      Bộ lọc Dữ liệu Toàn hệ thống
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onResetFilters}
                        className="text-[11px] font-semibold text-slate-500 hover:text-rose-700 px-2 py-1 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                      >
                        Đặt lại tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() => setFiltersOpen(false)}
                        className="text-slate-400 hover:text-slate-700 px-1.5 py-0.5 rounded-lg text-sm font-bold cursor-pointer"
                        aria-label="Đóng bộ lọc"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase mono">
                        Thị trường
                      </span>
                      <SegmentedControl
                        value={region}
                        onChange={(val) => onChangeRegion(val as RegionCode)}
                        layoutId="filter-region"
                        options={REGION_BUTTONS.map((r) => ({
                          value: r.code,
                          label: r.label,
                        }))}
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase mono">
                        Ngành hàng (15)
                      </span>
                      <CustomSelect
                        value={category}
                        className="w-full"
                        ariaLabel="Lọc theo ngành hàng"
                        onChange={onChangeCategory}
                        options={CATEGORIES.map((c) => ({
                          value: c.id,
                          label: c.name,
                        }))}
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase mono">
                        Khung thời gian
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SegmentedControl
                          value={timeMode}
                          onChange={(val) => onChangeTimeMode(val as TimeMode)}
                          layoutId="filter-timemode"
                          options={[
                            { value: 'all', label: 'Cả năm' },
                            { value: 'quarter', label: 'Quý' },
                            { value: 'month', label: 'Tháng' },
                          ]}
                        />
                        {timeMode === 'quarter' && (
                          <CustomSelect
                            value={quarter}
                            onChange={(val) =>
                              onChangeQuarter(val as QuarterCode)
                            }
                            ariaLabel="Chọn quý"
                            options={QUARTER_OPTIONS.map((q) => ({
                              value: q.value,
                              label: q.label,
                            }))}
                          />
                        )}
                        {timeMode === 'month' && (
                          <CustomSelect
                            value={String(month)}
                            onChange={(val) => onChangeMonth(Number(val))}
                            ariaLabel="Chọn tháng"
                            options={MONTH_OPTIONS.map((m) => ({
                              value: String(m.value),
                              label: m.label,
                            }))}
                          />
                        )}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="block text-[10px] font-bold text-slate-500 uppercase mono">
                        Danh sách theo dõi
                      </span>
                      <button
                        type="button"
                        onClick={onToggleWatchlistOnly}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          watchlistOnly
                            ? 'bg-amber-50 border-amber-400 text-amber-900'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-400'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5 text-amber-500" />
                        <span>Chỉ hiện SKU đã lưu ({savedCount})</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase mono w-20 shrink-0">
                        Kênh bán:
                      </span>
                      <SegmentedControl
                        value={platform}
                        onChange={onChangePlatform}
                        layoutId="filter-platform"
                        options={PLATFORM_BUTTONS.map((p) => ({
                          value: p,
                          label: p === 'all' ? 'Tất cả' : p,
                        }))}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase mono w-20 shrink-0">
                        Cạnh tranh:
                      </span>
                      <SegmentedControl
                        value={competition}
                        onChange={onChangeCompetition}
                        layoutId="filter-competition"
                        options={COMP_BUTTONS.map((c) => ({
                          value: c,
                          label: c === 'all' ? 'Mọi mức' : c,
                        }))}
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <CustomSelect
            value={datasetMode}
            variant="subtle"
            align="right"
            icon={<Database className="w-3.5 h-3.5 text-teal-700 shrink-0" />}
            ariaLabel="Chế độ nguồn dữ liệu"
            onChange={(val) => onChangeDatasetMode(val as DatasetMode)}
            options={[
              { value: 'all', label: 'Nguồn: Tất cả' },
              {
                value: 'actual',
                label: `Dữ liệu thực (${healthCounts.actualCount})`,
              },
              {
                value: 'estimated_ai',
                label: `Ước tính & AI (${healthCounts.estimatedAiCount})`,
              },
              {
                value: 'demo',
                label: `Danh mục mẫu (${healthCounts.demoCount})`,
              },
            ]}
          />

          <CustomSelect
            value={searchScope}
            variant="subtle"
            align="right"
            icon={<Compass className="w-3.5 h-3.5 text-teal-700 shrink-0" />}
            ariaLabel="Phạm vi tìm kiếm"
            onChange={(val) => onChangeSearchScope(val as SearchScope)}
            options={[
              { value: 'all', label: 'Tất cả (Ngành / Ngách / SP)' },
              { value: 'category', label: 'Theo Ngành hàng (15)' },
              { value: 'niche', label: 'Theo Ngách & Từ khóa' },
              { value: 'product', label: 'Theo Tên Sản phẩm (SKU)' },
            ]}
          />

          <CustomSelect
            value={region}
            variant="subtle"
            align="right"
            ariaLabel="Chuyển nhanh thị trường"
            onChange={(val) => onChangeRegion(val as RegionCode)}
            options={[
              { value: 'US', label: 'Hoa Kỳ (US)' },
              { value: 'EU', label: 'Châu Âu (EU-27)' },
              { value: 'UK', label: 'Anh (UK)' },
              { value: 'CA', label: 'Canada (CA)' },
              { value: 'AU', label: 'Úc (AU)' },
            ]}
          />

          <button
            type="button"
            data-print-exclude
            disabled={printing}
            onClick={onPrintPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200/80 text-slate-800 border border-slate-200 transition whitespace-nowrap cursor-pointer"
            title="In hoặc lưu PDF báo cáo điều hành"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{printing ? 'Đang chuẩn bị…' : 'Xuất PDF'}</span>
          </button>
        </div>
      </div>

      {/* Data Health & Provenance Strip (AUD-02 / AUD-23) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px] text-slate-600 px-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-700">Độ sạch dữ liệu:</span>
          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80 mono">
            Thực tế: {healthCounts.actualCount}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200/80 mono">
            Ước tính/AI: {healthCounts.estimatedAiCount}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80 mono">
            Mô phỏng mẫu: {healthCounts.demoCount}
          </span>
        </div>
        <div className="mono text-[10px] text-slate-500">
          FX:{' '}
          <strong
            className={
              healthCounts.fxIsLive ? 'text-teal-700' : 'text-amber-700'
            }
          >
            {healthCounts.fxIsLive ? 'Live' : 'Tham chiếu dự phòng'}
          </strong>{' '}
          ({healthCounts.fxUpdatedAt})
        </div>
      </div>
    </div>
  );
}
