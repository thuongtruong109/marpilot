'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  CheckCircle2,
  Compass,
  DatabaseZap,
  Globe2,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Megaphone,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  RefreshCw,
  Settings,
  Tags,
  Truck,
  UserCog,
} from 'lucide-react';
import { useAiConnection } from '@/hooks/useAiConnection';
import { useModalAccessibility } from '@/hooks/useModalAccessibility';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import {
  isPriceTiers,
  isHistory,
  isStringArray,
  isChecks,
} from '@/lib/workspace-validation';
import {
  navigationFromParams,
  isViewFilters,
  DEFAULT_TAB,
  type ViewFilters,
} from '@/lib/navigation';
import { validFxRates } from '@/lib/fx-validation';
import {
  normalizeImportRows,
  importAds,
  importProducts,
  mergeProducts,
  isSkuArray,
} from '@/lib/data-import';
import {
  importWorkspaceBackup,
  exportWorkspaceBackup,
  restoreWorkspace,
} from '@/lib/workspace-storage';
import { isNullableAds } from '@/lib/workspace-schema';
import { MAX_BACKUP_BYTES, MAX_IMPORT_BYTES } from '@/lib/validation';
import { printCurrentView } from '@/lib/print-view';
import {
  filterAndSortSkus,
  getActiveQuarter,
  getEffectiveSkuMetrics,
  getSkuScore,
  MARKET_PROFILES,
  parseCSV,
  skusToCSV,
} from '@/lib/calculations';
import {
  BASE_SKUS,
  CATEGORIES,
  DEFAULT_PRICE_TIERS,
  MACRO_VERTICALS,
  REGION_INFO,
  ROLE_CONFIG,
} from '@/lib/market-data';
import {
  classifySkuDataset,
  filterSkusByDatasetMode,
  type DatasetMode,
} from '@/domain/products/scoring';
import {
  applyImportDuplicatePolicy,
  type DuplicatePolicy,
} from '@/domain/products/import-wizard';
import { WorkspaceBoundary } from '@/components/workspace/WorkspaceBoundary';
import { StorageStatus } from '@/components/workspace/StorageStatus';
import { CommandPalette } from '@/components/workspace/CommandPalette';
import { CustomSelect } from '@/components/ui/CustomControls';
import { MarPilotLogo } from '@/components/ui/MarPilotLogo';
import {
  CompareModal,
  PriceTierModal,
  ReanalyzeModal,
  SettingsModal,
  UnitEconomicsModal,
} from '@/components/DashboardModals';
import { useAnalysisPipeline } from '@/features/command-center/useAnalysisPipeline';
import { SpotlightFilterBar } from '@/features/command-center/SpotlightFilterBar';
import { DeepDiveCard } from '@/features/command-center/DeepDiveCard';
import { ExecutiveKpiStrip } from '@/features/command-center/ExecutiveKpiStrip';
import type {
  AnalysisHistoryItem,
  FxPayload,
  FxRates,
  ImportedAdsSummary,
  PriceTier,
  QuarterCode,
  RegionCode,
  RoleId,
  SearchScope,
  SkuItem,
  SkuViewMode,
  SortOption,
  TabId,
  TimeMode,
} from '@/types/mmo';

const loadingFallback = () => (
  <p role="status" className="p-6 text-sm text-slate-500">
    Đang mở phân hệ…
  </p>
);

const IntelligenceWorkspace = dynamic(
  () =>
    import('@/components/workspace/IntelligenceWorkspace').then(
      (m) => m.IntelligenceWorkspace
    ),
  { loading: loadingFallback }
);
const FinanceWorkspace = dynamic(
  () =>
    import('@/components/workspace/FinanceWorkspace').then(
      (m) => m.FinanceWorkspace
    ),
  { loading: loadingFallback }
);
const MmoWorkspace = dynamic(
  () =>
    import('@/components/workspace/MmoWorkspace').then((m) => m.MmoWorkspace),
  { loading: loadingFallback }
);
const AutomationWorkspace = dynamic(
  () =>
    import('@/components/workspace/AutomationWorkspace').then(
      (m) => m.AutomationWorkspace
    ),
  { loading: loadingFallback }
);
const AnalyticsTab = dynamic(
  () => import('@/components/AnalyticsTab').then((m) => m.AnalyticsTab),
  { loading: loadingFallback }
);
const DataHubTab = dynamic(
  () => import('@/components/DataHubTab').then((m) => m.DataHubTab),
  { loading: loadingFallback }
);
const ForecastTab = dynamic(
  () => import('@/components/ForecastTab').then((m) => m.ForecastTab),
  { loading: loadingFallback }
);
const MarketingTab = dynamic(
  () => import('@/components/MarketingTab').then((m) => m.MarketingTab),
  { loading: loadingFallback }
);
const OverviewTab = dynamic(
  () => import('@/components/OverviewTab').then((m) => m.OverviewTab),
  { loading: loadingFallback }
);
const PlaybookTab = dynamic(
  () => import('@/components/PlaybookTab').then((m) => m.PlaybookTab),
  { loading: loadingFallback }
);
const SkuExplorerTab = dynamic(
  () => import('@/components/SkuExplorerTab').then((m) => m.SkuExplorerTab),
  { loading: loadingFallback }
);
const SupplyChainTab = dynamic(
  () => import('@/components/SupplyChainTab').then((m) => m.SupplyChainTab),
  { loading: loadingFallback }
);
const TaxTab = dynamic(
  () => import('@/components/TaxTab').then((m) => m.TaxTab),
  { loading: loadingFallback }
);

interface CommandCenterClientProps {
  initialFx: FxPayload;
  initialRegion: RegionCode;
  initialTab: TabId;
  aiConfigured: boolean;
}

export function CommandCenterClient({
  initialFx,
  initialRegion,
  initialTab,
  aiConfigured: serverAiConfigured,
}: CommandCenterClientProps) {
  useModalAccessibility();
  const [printing, setPrinting] = useState(false);
  const personalConnection = useAiConnection();
  const aiConfigured = !!personalConnection || serverAiConfigured;

  // Navigation & Filter State
  const [role, setRole] = useState<RoleId>('all');
  const [tab, setTab] = useState<TabId>(initialTab);
  const [region, setRegion] = useState<RegionCode>(initialRegion);
  const [datasetMode, setDatasetMode] = useState<DatasetMode>('all');
  const [timeMode, setTimeMode] = useState<TimeMode>('all');
  const [quarter, setQuarter] = useState<QuarterCode>('Q4');
  const [month, setMonth] = useState<number>(12);
  const [vertical, setVertical] = useState<string>('all');
  const [category, setCategory] = useState<string>('all');
  const [platform, setPlatform] = useState<string>('all');
  const [competition, setCompetition] = useState<string>('all');
  const [activeTierId, setActiveTierId] = useState<string>('native');
  const [search, setSearch] = useState<string>('');
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [watchlistOnly, setWatchlistOnly] = useState<boolean>(false);
  const [sort, setSort] = useState<SortOption>('score');
  const [skuView, setSkuView] = useState<SkuViewMode>('grid');
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);

  // Persisted Local Workspace State
  const [priceTiers, setPriceTiers, tiersError, tiersStorage] =
    useLocalWorkspace<PriceTier[]>(
      'mmo_cmd_price_tiers_2026',
      DEFAULT_PRICE_TIERS,
      isPriceTiers
    );
  const [customSkus, setCustomSkus, productsError, productsStorage] =
    useLocalWorkspace<SkuItem[]>('mmo_cmd_custom_skus_2026', [], isSkuArray);
  const [importedAdsSummary, setImportedAdsSummary, adsError, adsStorage] =
    useLocalWorkspace<ImportedAdsSummary | null>(
      'mmo_cmd_ads_2026',
      null,
      isNullableAds
    );
  const [analysisHistory, setAnalysisHistory, historyError, historyStorage] =
    useLocalWorkspace<AnalysisHistoryItem[]>(
      'mmo_cmd_history_2026',
      [],
      isHistory
    );
  const [checkedTasks, setCheckedTasks, checksError, checksStorage] =
    useLocalWorkspace<Record<string, boolean>>(
      'mmo_cmd_checklist_2026',
      {},
      isChecks
    );
  const [savedSkuIds, setSavedSkuIds, watchError, watchStorage] =
    useLocalWorkspace<string[]>('mmo_cmd_watchlist_2026', [], isStringArray);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);

  // FX State
  const [fxRates, setFxRates] = useState<FxRates>(initialFx.rates);
  const [fxIsLive, setFxIsLive] = useState<boolean>(initialFx.isLive);
  const [fxUpdatedAt, setFxUpdatedAt] = useState<string>(initialFx.updatedAt);

  // Modals & Toast
  const [toast, setToast] = useState<{
    msg: string;
    type: 'success' | 'error';
  } | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [calcSku, setCalcSku] = useState<SkuItem | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [researchNoticeOpen, setResearchNoticeOpen] = useState(true);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const hiddenCsvRef = useRef<HTMLInputElement | null>(null);

  function showToast(msg: string, type: 'success' | 'error' = 'success') {
    setToast({ msg, type });
  }

  async function recordAnalysisRun(title: string, summary: string) {
    const time = new Date().toISOString();
    try {
      localStorage.setItem('mmo_cmd_last_analyzed', time);
    } catch {
      /* ignore */
    }
    await setAnalysisHistory((prev) =>
      [{ title, summary, time }, ...prev].slice(0, 100)
    );
  }

  async function syncFreshFxRates(signal?: AbortSignal): Promise<boolean> {
    try {
      const fxRes = await fetch('/api/fx?refresh=1', {
        cache: 'no-store',
        signal,
      });
      if (fxRes.ok) {
        const fxPayload = (await fxRes.json()) as FxPayload;
        if (validFxRates(fxPayload?.rates)) {
          setFxRates(fxPayload.rates);
          setFxIsLive(fxPayload.isLive);
          setFxUpdatedAt(fxPayload.updatedAt);
          return fxPayload.isLive;
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
    }
    return false;
  }

  // DAT-8: Deduplicate BASE_SKUS when a re-imported custom SKU matches a base SKU
  const allSkus = useMemo(() => {
    const norm = (s: SkuItem) =>
      `${s.name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')}|${[...new Set(s.platforms)].sort().join(';').toLowerCase()}`;
    const customKeys = new Set(customSkus.map(norm));
    const uniqueBase = BASE_SKUS.filter((b) => !customKeys.has(norm(b)));
    return [...customSkus, ...uniqueBase];
  }, [customSkus]);

  const datasetScopedSkus = useMemo(
    () => filterSkusByDatasetMode(allSkus, datasetMode),
    [allSkus, datasetMode]
  );

  const healthCounts = useMemo(() => {
    let actualCount = 0;
    let estimatedAiCount = 0;
    let demoCount = 0;
    for (const sku of allSkus) {
      const cls = classifySkuDataset(sku);
      if (cls === 'actual') actualCount += 1;
      else if (cls === 'estimated_ai') estimatedAiCount += 1;
      else demoCount += 1;
    }
    return {
      actualCount,
      estimatedAiCount,
      demoCount,
      fxIsLive,
      fxUpdatedAt,
    };
  }, [allSkus, fxIsLive, fxUpdatedAt]);

  const activeTier = useMemo(
    () =>
      activeTierId === 'native'
        ? null
        : priceTiers.find((t) => t.id === activeTierId) || null,
    [activeTierId, priceTiers]
  );

  const filteredSkus = useMemo(
    () =>
      filterAndSortSkus({
        allSkus: datasetScopedSkus,
        region,
        timeMode,
        quarter,
        month,
        vertical,
        category,
        platform,
        competition,
        search,
        searchScope,
        watchlistOnly,
        savedSkuIds,
        sort,
        activeTier,
      }),
    [
      datasetScopedSkus,
      region,
      timeMode,
      quarter,
      month,
      vertical,
      category,
      platform,
      competition,
      search,
      searchScope,
      watchlistOnly,
      savedSkuIds,
      sort,
      activeTier,
    ]
  );

  const pipeline = useAnalysisPipeline({
    getContext: () => ({
      region,
      datasetMode,
      timeMode,
      quarter,
      month,
      vertical,
      category,
      platform,
      competition,
      search,
      searchScope,
      watchlistOnly,
      savedSkuIds,
      sort,
      activeTier,
      priceTiersCount: priceTiers.length,
      allSkusCount: datasetScopedSkus.length,
    }),
    syncFreshFxRates,
    setCustomSkus,
    onApplyFocusSearch: setSearch,
    onTriggerCsvUpload: () => hiddenCsvRef.current?.click(),
    recordAnalysisRun,
    showToast,
  });

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('mmo_theme_2026');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        setTheme(savedTheme);
        document.documentElement.classList.toggle(
          'dark',
          savedTheme === 'dark'
        );
      }
      if (localStorage.getItem('mmo_research_notice_dismissed_2026') === '1') {
        setResearchNoticeOpen(false);
      }
    } catch {
      /* ignore */
    }
  }, []);

  function handleChangeTheme(next: 'light' | 'dark') {
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem('mmo_theme_2026', next);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (e.key === '/' && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setFiltersOpen(false);
        setTierModalOpen(false);
        setCalcSku(null);
        setCompareModalOpen(false);
        setSettingsModalOpen(false);
        if (!pipeline.reanalyzeRunning) pipeline.setReanalyzeOpen(false);
      }
    }

    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        e.target !== searchInputRef.current
      ) {
        setDropdownOpen(false);
      }
      if (
        filterPopoverRef.current &&
        !filterPopoverRef.current.contains(e.target as Node)
      ) {
        setFiltersOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('click', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('click', handleClickOutside);
    };
  }, [pipeline]);

  useEffect(() => {
    const sync = () => {
      const params = new URL(location.href).searchParams;
      const next = navigationFromParams({
        region: params.getAll('region'),
        tab: params.getAll('tab'),
      });
      setRegion(next.region);
      setTab(next.tab);
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/fx', { signal: controller.signal })
      .then((response) => response.json())
      .then((payload: FxPayload) => {
        if (validFxRates(payload.rates)) {
          setFxRates(payload.rates);
          setFxIsLive(payload.isLive);
          setFxUpdatedAt(payload.updatedAt);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  function captureView(): ViewFilters {
    return {
      region,
      role,
      timeMode,
      quarter,
      month,
      vertical,
      category,
      platform,
      competition,
      activeTierId,
      search,
      searchScope,
      watchlistOnly,
      sort,
      skuView,
    };
  }

  function applyView(value: ViewFilters) {
    if (!isViewFilters(value)) {
      showToast('Góc nhìn chứa bộ lọc không hợp lệ.', 'error');
      return;
    }
    handleChangeRegion(value.region);
    setRole(value.role);
    setTimeMode(value.timeMode);
    setQuarter(value.quarter);
    setMonth(value.month);
    setVertical(value.vertical);
    setCategory(value.category);
    setPlatform(value.platform);
    setCompetition(value.competition);
    setActiveTierId(
      value.activeTierId === 'native' ||
        priceTiers.some((tier) => tier.id === value.activeTierId)
        ? value.activeTierId
        : 'native'
    );
    setSearch(value.search);
    setSearchScope(value.searchScope);
    setWatchlistOnly(value.watchlistOnly);
    setSort(value.sort);
    setSkuView(value.skuView);
  }

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (vertical !== 'all') count++;
    if (category !== 'all') count++;
    if (platform !== 'all') count++;
    if (competition !== 'all') count++;
    if (timeMode !== 'all') count++;
    if (search.trim()) count++;
    if (watchlistOnly) count++;
    if (datasetMode !== 'all') count++;
    return count;
  }, [
    vertical,
    category,
    platform,
    competition,
    timeMode,
    search,
    watchlistOnly,
    datasetMode,
  ]);

  const compareItems = useMemo(
    () =>
      selectedCompareIds
        .map((id) => allSkus.find((s) => String(s.id) === id))
        .filter((s): s is SkuItem => Boolean(s)),
    [selectedCompareIds, allSkus]
  );

  function persistTiers(next: PriceTier[]) {
    return setPriceTiers([...next].sort((a, b) => a.price - b.price));
  }

  function toggleWatch(id: string) {
    return setSavedSkuIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function downloadTextFile(filename: string, content: string) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleSwitchTab(nextTab: TabId) {
    setTab(nextTab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextTab === DEFAULT_TAB) url.searchParams.delete('tab');
      else url.searchParams.set('tab', nextTab);
      window.history.pushState({}, '', url.toString());
    }
  }

  function handleChangeRegion(nextRegion: RegionCode) {
    setRegion(nextRegion);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextRegion === 'US') url.searchParams.delete('region');
      else url.searchParams.set('region', nextRegion);
      window.history.pushState({}, '', url.toString());
    }
  }

  async function handleImportedData(
    values: unknown,
    filename: string,
    locale: 'en-US' | 'vi-VN' = 'en-US'
  ) {
    const rows = normalizeImportRows(values);
    if (!rows.length) throw new Error('Tệp không có dữ liệu.');
    const ads = importAds(rows, filename, { locale });
    if (ads) {
      if (!(await setImportedAdsSummary(ads)))
        throw new Error('Không lưu được báo cáo quảng cáo.');
      await recordAnalysisRun(
        `Nạp Ads (${filename})`,
        `${ads.rows} dòng · Dữ liệu tiền tệ USD (${locale})`
      );
      handleSwitchTab('marketing');
      showToast(`Đã lưu ${ads.rows} dòng quảng cáo.`);
      return;
    }
    const incoming = importProducts(rows, filename, { locale });
    if (!(await setCustomSkus((prev) => mergeProducts(prev, incoming))))
      throw new Error('Không lưu được danh mục; bản cũ vẫn được giữ.');
    await recordAnalysisRun(
      `Import ${incoming.length} SKU`,
      `${filename} · Giữ nguồn gốc và các giả định theo từng trường.`
    );
    handleSwitchTab('workspace');
    showToast(`Đã lưu ${incoming.length} SKU; bản ghi trùng được cập nhật.`);
  }

  async function handleCommitWizardImport(
    incoming: SkuItem[],
    policy: DuplicatePolicy,
    sourceName: string
  ) {
    let stats = {
      merged: [] as SkuItem[],
      added: 0,
      updated: 0,
      skipped: 0,
    };
    const ok = await setCustomSkus((prev) => {
      stats = applyImportDuplicatePolicy(prev, incoming, policy);
      return stats.merged;
    });
    if (!ok) {
      throw new Error('Không lưu được danh mục từ Import Wizard.');
    }
    await recordAnalysisRun(
      `Import Wizard (${sourceName})`,
      `Chính sách=${policy} · Thêm ${stats.added}, cập nhật ${stats.updated}, bỏ qua ${stats.skipped} SKU.`
    );
    return stats;
  }

  const [pendingBackupRestore, setPendingBackupRestore] = useState<{
    fileName: string;
    parsed: unknown;
    skuCount: number;
    ledgerCount: number;
  } | null>(null);

  async function handleConfirmBackupRestore(downloadCurrentFirst: boolean) {
    if (!pendingBackupRestore) return;
    try {
      if (downloadCurrentFirst) {
        downloadTextFile(
          `marpilot-backup-before-restore-${new Date().toISOString().slice(0, 10)}.json`,
          JSON.stringify(await exportWorkspaceBackup(), null, 2)
        );
      }
      await importWorkspaceBackup(pendingBackupRestore.parsed);
      setPendingBackupRestore(null);
      handleSwitchTab('sync');
      showToast(
        'Đã khôi phục toàn bộ snapshot. Điểm phục hồi trước thao tác được lưu trên thiết bị.'
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Khôi phục tệp sao lưu thất bại.',
        'error'
      );
    }
  }

  function processUploadedFile(
    file: File,
    locale: 'en-US' | 'vi-VN' = 'en-US'
  ) {
    const json = /\.json$/i.test(file.name);
    if (!/\.(csv|json)$/i.test(file.name)) {
      showToast('Chỉ nhận CSV hoặc JSON.', 'error');
      return;
    }
    if (file.size > (json ? MAX_BACKUP_BYTES : MAX_IMPORT_BYTES)) {
      showToast(
        json ? 'JSON vượt giới hạn 64 MB.' : 'CSV vượt giới hạn 5 MB.',
        'error'
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => showToast('Không đọc được tệp.', 'error');
    reader.onload = async (event) => {
      try {
        const text = String(event.target?.result ?? '');
        if (json) {
          const parsed = JSON.parse(text);
          if (parsed?.schemaVersion === 2 || parsed?.schemaVersion === 3) {
            // DAT-3: Require explicit confirmation with summary before overwriting workspace
            const snap = (parsed?.snapshot ?? parsed?.data ?? {}) as Record<
              string,
              unknown
            >;
            const skuCount = Array.isArray(snap.customSkus)
              ? snap.customSkus.length
              : 0;
            const ledgerCount =
              snap.ledger &&
              typeof snap.ledger === 'object' &&
              Array.isArray((snap.ledger as { entries?: unknown[] }).entries)
                ? (snap.ledger as { entries: unknown[] }).entries.length
                : 0;
            setPendingBackupRestore({
              fileName: file.name,
              parsed,
              skuCount,
              ledgerCount,
            });
          } else {
            if (file.size > MAX_IMPORT_BYTES)
              throw new Error('Tệp dữ liệu sản phẩm vượt giới hạn 5 MB.');
            await handleImportedData(
              Array.isArray(parsed) ? parsed : (parsed?.skus ?? [parsed]),
              file.name,
              locale
            );
          }
        } else await handleImportedData(parseCSV(text), file.name, locale);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Tệp không hợp lệ.',
          'error'
        );
      }
    };
    reader.readAsText(file);
  }

  function handleResetFilters() {
    setDatasetMode('all');
    setTimeMode('all');
    setVertical('all');
    setCategory('all');
    setPlatform('all');
    setCompetition('all');
    setActiveTierId('native');
    setSearch('');
    setSearchScope('all');
    setWatchlistOnly(false);
    setSort('score');
  }

  const reg = REGION_INFO[region];
  const activeQ = getActiveQuarter(timeMode, quarter, month);
  const macro = reg.macro[activeQ] || reg.macro.all;

  const kpiCards = useMemo(() => {
    const totalSkus = datasetScopedSkus.length;
    const avgPrice = filteredSkus.length
      ? filteredSkus.reduce(
          (a, s) => a + getEffectiveSkuMetrics(s, region, activeTier).price,
          0
        ) / filteredSkus.length
      : 0;
    const avgMargin = filteredSkus.length
      ? filteredSkus.reduce(
          (a, s) => a + getEffectiveSkuMetrics(s, region, activeTier).marginPct,
          0
        ) / filteredSkus.length
      : 0;
    const avgProfit = filteredSkus.length
      ? filteredSkus.reduce(
          (a, s) => a + getEffectiveSkuMetrics(s, region, activeTier).profit,
          0
        ) / filteredSkus.length
      : 0;
    const lowCompCount = filteredSkus.filter(
      (s) => s.competition === 'Thấp'
    ).length;
    const avgTrend = filteredSkus.length
      ? Math.round(
          filteredSkus.reduce((a, s) => a + (s.trendYoY ?? 0), 0) /
            filteredSkus.length
        )
      : 0;
    const avgLtvMult = filteredSkus.length
      ? filteredSkus.reduce((a, s) => a + (s.ltvMult || 1.5), 0) /
        filteredSkus.length
      : 0;

    if (role === 'ads') {
      return [
        {
          label: 'TikTok Shop Native CVR (Benchmark)',
          val: '4.20%',
          sub: 'Gấp 2.3x off-platform (1.8%) · Tham chiếu nghiên cứu ngành',
          tone: 'text-teal-700',
        },
        {
          label: 'Meta Ads ROAS / CPM (Benchmark)',
          val: '1.88x · $15.06',
          sub: 'CPA trung vị $26–$38.99 (Tham chiếu ngành 2026)',
          tone: 'text-indigo-700',
        },
        {
          label: 'Đóng góp TB ở tệp giá',
          val: `$${avgProfit.toFixed(2)}/đơn`,
          sub: `Giá bán TB $${avgPrice.toFixed(2)} · Biên ${avgMargin.toFixed(1)}%`,
          tone: avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700',
        },
        {
          label: 'Cảnh báo IVT & SMS (Benchmark)',
          val: '8.44% IVT',
          sub: 'Tối ưu Purchase · SMS thu hồi giỏ 24.6–39.4%',
          tone: 'text-rose-700',
        },
      ];
    }
    if (role === 'research') {
      return [
        {
          label: 'SKU khớp bộ lọc',
          val: `${filteredSkus.length} / ${totalSkus}`,
          sub: `15 ngành phi thương hiệu · ${customSkus.length} SKU nạp thêm`,
          tone: 'text-slate-900',
        },
        {
          label: 'Ngách xanh (Cạnh tranh Thấp)',
          val: `${lowCompCount} SKU`,
          sub: 'Ưu tiên test nhanh trước khi thị trường bão hòa',
          tone: 'text-teal-700',
        },
        {
          label: 'Tốc độ tăng trưởng TB',
          val: `+${avgTrend}% YoY`,
          sub: 'Dẫn đầu: Athleisure POD, Matcha/Coffee, TPCN',
          tone: 'text-indigo-700',
        },
        {
          label: 'Giá bán / Biên đóng góp TB',
          val: `$${avgPrice.toFixed(2)}`,
          sub: `Biên đóng góp ${avgMargin.toFixed(1)}% ($${avgProfit.toFixed(2)}/đơn) tại ${region}`,
          tone: 'text-emerald-700',
        },
      ];
    }
    if (role === 'da') {
      return [
        {
          label: 'Hệ số Tái mua (LTV Mult)',
          val: `${avgLtvMult.toFixed(2)}x`,
          sub: 'Mục tiêu DTC chuẩn: LTV:CAC ≥ 3.0 : 1',
          tone: 'text-teal-700',
        },
        {
          label: 'Biên đóng góp TB bộ lọc',
          val: `${avgMargin.toFixed(1)}%`,
          sub: `Lãi $${avgProfit.toFixed(2)}/đơn tại ${region} (thuế NK giả định ${MARKET_PROFILES[region].defaultDutyPct}%${MARKET_PROFILES[region].vatGstPct > 0 ? ` + VAT/GST ${MARKET_PROFILES[region].vatGstPct}%` : ''})`,
          tone: avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700',
        },
        {
          label: 'Tham chiếu Mobile vs Desktop',
          val: '84.4% Traffic',
          sub: 'Tham chiếu ngành (Statista Mobile Share · không phải số đo của bạn)',
          tone: 'text-indigo-700',
        },
        {
          label: 'Dữ liệu thực tế đã nạp',
          val: `${healthCounts.actualCount} SKU`,
          sub: importedAdsSummary
            ? `Ads: ${importedAdsSummary.rows} dòng (ROAS ${!importedAdsSummary.availableMetrics || importedAdsSummary.availableMetrics.includes('revenue') ? importedAdsSummary.roas.toFixed(2) + 'x' : 'N/A'})`
            : 'Sẵn sàng nạp CSV Kalodata / Ads',
          tone: 'text-slate-900',
        },
      ];
    }
    if (role === 'ba') {
      return [
        {
          label: 'Rào cản Thuế / Hải quan',
          val: reg.taxVal,
          sub: reg.taxSub,
          tone: 'text-amber-700',
        },
        {
          label: 'Biên đóng góp TB ở phân khúc',
          val: `${avgMargin.toFixed(1)}%`,
          sub: `AOV $${avgPrice.toFixed(2)} · Lãi $${avgProfit.toFixed(2)}/đơn`,
          tone: avgMargin >= 15 ? 'text-teal-700' : 'text-rose-700',
        },
        {
          label: 'Thang giá cấu hình',
          val: `${priceTiers.length} phân khúc`,
          sub: `Từ $${Number(priceTiers[0]?.price || 19.99).toFixed(2)} đến $${Number(priceTiers[priceTiers.length - 1]?.price || 149.99).toFixed(2)}+`,
          tone: 'text-indigo-700',
        },
        {
          label: 'Quỹ dự phòng Hoàn hàng',
          val: '5% – 10%',
          sub: 'Tham chiếu NRF Retail Returns ~19.3% (ước tính ngành US)',
          tone: 'text-rose-700',
        },
      ];
    }
    if (role === 'ops') {
      const doneTasks = Object.values(checkedTasks).filter(Boolean).length;
      return [
        {
          label: 'Ví dụ tuyến Fulfillment',
          val: 'Walmart WFS',
          sub: '$3.45+ ($0.75/cu ft) · Tổng chi phí 8%–18%',
          tone: 'text-teal-700',
        },
        {
          label: `Yêu cầu Hải quan ${region}`,
          val: reg.taxVal,
          sub: reg.taxSub,
          tone: 'text-amber-700',
        },
        {
          label: 'SKU dưới 1.5 kg',
          val: `${datasetScopedSkus.filter((s) => s.weightKg < 1.5).length} / ${datasetScopedSkus.length}`,
          sub: 'Không điện tử/pin · Tối ưu cước air DDP & 3PL',
          tone: 'text-emerald-700',
        },
        {
          label: 'Tiến độ Launch 4 Tuần',
          val: `${doneTasks} / 12`,
          sub: 'Theo dõi đồng bộ trong tab Vận hành & RACI',
          tone: 'text-indigo-700',
        },
      ];
    }
    return [
      {
        label:
          timeMode === 'month'
            ? `${reg.name} · T${month}/2026 (${activeQ})`
            : macro.label,
        val: macro.val,
        sub: macro.sub,
        tone: 'text-slate-900',
      },
      {
        label: 'Quy mô Danh mục (5 Khối)',
        val: `${filteredSkus.length} / ${totalSkus} SKU`,
        sub: `${lowCompCount} ngách cạnh tranh Thấp · +${avgTrend}% YoY`,
        tone: 'text-teal-700',
      },
      {
        label: 'Rào cản Thuế / Hải quan',
        val: reg.taxVal,
        sub: reg.taxSub,
        tone: 'text-amber-700',
      },
      {
        label: activeTier
          ? `Đóng góp ở tệp $${Number(activeTier.price).toFixed(2)}`
          : 'Biên đóng góp TB dự kiến',
        val: `${avgMargin.toFixed(1)}% ($${avgProfit.toFixed(2)})`,
        sub: `Giá bán TB $${avgPrice.toFixed(2)} tại ${region} · Thuế NK giả định ${MARKET_PROFILES[region].defaultDutyPct}%${MARKET_PROFILES[region].vatGstPct > 0 ? ` · VAT/GST ${MARKET_PROFILES[region].vatGstPct}%` : ''}`,
        tone: avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700',
      },
    ];
  }, [
    datasetScopedSkus,
    filteredSkus,
    region,
    activeTier,
    role,
    customSkus.length,
    healthCounts.actualCount,
    reg,
    importedAdsSummary,
    priceTiers,
    checkedTasks,
    timeMode,
    month,
    activeQ,
    macro,
  ]);

  const autocomplete = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const matchedVerts = MACRO_VERTICALS.filter(
      (v) =>
        v.name.toLowerCase().includes(q) || v.note.toLowerCase().includes(q)
    ).slice(0, 2);
    const matchedCats = CATEGORIES.filter(
      (c) =>
        c.id !== 'all' &&
        (c.id.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
    ).slice(0, 4);
    const matchedSkus = datasetScopedSkus
      .filter(
        (x) =>
          x.name.toLowerCase().includes(q) ||
          x.category.toLowerCase().includes(q) ||
          (x.keywords || []).some((k) => k.toLowerCase().includes(q)) ||
          (x.angle || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
    return { matchedVerts, matchedCats, matchedSkus };
  }, [search, datasetScopedSkus]);

  const hasDeepDive = Boolean(
    search.trim() || category !== 'all' || vertical !== 'all'
  );
  const deepDiveStats = useMemo(() => {
    if (!hasDeepDive || filteredSkus.length === 0) return null;
    const avgScore = Math.round(
      filteredSkus.reduce(
        (a, x) => a + getSkuScore(x, region, timeMode, quarter, month),
        0
      ) / filteredSkus.length
    );
    const avgTrend = Math.round(
      filteredSkus.reduce((a, x) => a + (x.trendYoY ?? 0), 0) /
        filteredSkus.length
    );
    const avgMargin =
      filteredSkus.reduce(
        (a, x) => a + getEffectiveSkuMetrics(x, region, activeTier).marginPct,
        0
      ) / filteredSkus.length;
    const avgLtv =
      filteredSkus.reduce((a, x) => a + (x.ltvMult || 1.5), 0) /
      filteredSkus.length;
    const avgWeight =
      filteredSkus.reduce((a, x) => a + (x.weightKg || 0.5), 0) /
      filteredSkus.length;
    const lowCompPct = Math.round(
      (filteredSkus.filter((x) => x.competition === 'Thấp').length /
        filteredSkus.length) *
        100
    );

    const platCounts: Record<string, number> = {};
    const kwSet = new Set<string>();
    filteredSkus.forEach((x) => {
      (x.platforms || []).forEach((p) => {
        platCounts[p] = (platCounts[p] || 0) + 1;
      });
      (x.keywords || []).forEach((k) => kwSet.add(k));
    });
    const topPlats = Object.entries(platCounts).sort((a, b) => b[1] - a[1]);
    const topKws = [...kwSet].slice(0, 8);
    const catsMatchedCount = new Set(filteredSkus.map((x) => x.category)).size;

    return {
      avgScore,
      avgTrend,
      avgMargin,
      avgLtv,
      avgWeight,
      lowCompPct,
      topPlats,
      topKws,
      catsMatchedCount,
      repSku: filteredSkus[0],
    };
  }, [hasDeepDive, filteredSkus, region, timeMode, quarter, month, activeTier]);

  const activeVertObj =
    vertical !== 'all' ? MACRO_VERTICALS.find((v) => v.id === vertical) : null;
  const deepDiveTitle = search.trim()
    ? `Kết quả toàn diện cho "${search.trim()}"`
    : category !== 'all'
      ? `Ngành hàng: ${category}`
      : `Khối lĩnh vực: ${activeVertObj ? activeVertObj.name : ''}`;

  const navTabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    {
      id: 'overview',
      label: 'Thị trường',
      icon: <LayoutDashboard className="w-3.5 h-3.5" />,
    },
    {
      id: 'workspace',
      label: 'Command Center',
      icon: <Radar className="w-3.5 h-3.5" />,
    },
    {
      id: 'marketing',
      label: 'Ads & MER',
      icon: <Megaphone className="w-3.5 h-3.5" />,
    },
    {
      id: 'skus',
      label: `Kho SKU (${filteredSkus.length})`,
      icon: <PackageSearch className="w-3.5 h-3.5" />,
    },
    {
      id: 'analytics',
      label: 'DA / BA Lab',
      icon: <BarChart3 className="w-3.5 h-3.5" />,
    },
    {
      id: 'finance',
      label: 'Sổ thu chi',
      icon: <LineChart className="w-3.5 h-3.5" />,
    },
    { id: 'mmo', label: 'MMO Lab', icon: <Compass className="w-3.5 h-3.5" /> },
    {
      id: 'automation',
      label: 'Quy tắc & Hành động',
      icon: <ListChecks className="w-3.5 h-3.5" />,
    },
    {
      id: 'forecast',
      label: 'P&L 12 Tháng',
      icon: <LineChart className="w-3.5 h-3.5" />,
    },
    {
      id: 'supply',
      label: '3PL & Rủi ro',
      icon: <Truck className="w-3.5 h-3.5" />,
    },
    { id: 'tax', label: 'Thuế & FX', icon: <Globe2 className="w-3.5 h-3.5" /> },
    {
      id: 'playbook',
      label: 'Vận hành',
      icon: <ListChecks className="w-3.5 h-3.5" />,
    },
    {
      id: 'sync',
      label: 'Data & AI',
      icon: <DatabaseZap className="w-3.5 h-3.5" />,
    },
  ];

  const navGroups: { label: string; tabIds: TabId[] }[] = [
    { label: 'Tổng quan', tabIds: ['workspace', 'overview'] },
    { label: 'Sản phẩm & Lab', tabIds: ['skus', 'analytics'] },
    { label: 'Marketing & Luật', tabIds: ['marketing', 'automation'] },
    {
      label: 'Tài chính & Vận hành',
      tabIds: ['finance', 'forecast', 'mmo', 'supply', 'tax', 'playbook'],
    },
    { label: 'Dữ liệu & Kết nối', tabIds: ['sync'] },
  ];

  function exportFilteredCsv() {
    downloadTextFile(
      `mmo-skus-${region.toLowerCase()}-filtered.csv`,
      skusToCSV(filteredSkus, region, timeMode, quarter, month, activeTier)
    );
    showToast(`Đã xuất ${filteredSkus.length} SKU đang lọc ra tệp CSV!`);
  }

  return (
    <>
      <StorageStatus
        error={
          productsError ||
          tiersError ||
          adsError ||
          historyError ||
          checksError ||
          watchError
        }
        ready={[
          productsStorage,
          tiersStorage,
          adsStorage,
          historyStorage,
          checksStorage,
          watchStorage,
        ].every((s) => s.ready)}
        saving={[
          productsStorage,
          tiersStorage,
          adsStorage,
          historyStorage,
          checksStorage,
          watchStorage,
        ].some((s) => s.saving)}
      />

      <input
        ref={hiddenCsvRef}
        type="file"
        accept=".csv,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) processUploadedFile(file);
          e.target.value = '';
        }}
      />

      <header className="bg-white/90 backdrop-blur-xl border-b border-slate-200/80 sticky top-0 z-30">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <MarPilotLogo className="h-9 w-9 shrink-0 shadow-sm rounded-xl" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight truncate">
                  MarPilot Ultimate
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200/80 mono">
                  BUSINESS INTELLIGENCE
                </span>
              </div>
            </div>
          </div>

          <div className="toolbar-controls flex flex-wrap items-center gap-2">
            <CommandPalette
              tabs={navTabs}
              skus={datasetScopedSkus}
              onNavigate={handleSwitchTab}
              onProduct={setCalcSku}
            />
            <CustomSelect
              value={role}
              variant="subtle"
              align="right"
              icon={<UserCog className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
              ariaLabel="Chọn góc nhìn vai trò"
              onChange={(nextRole) => {
                setRole(nextRole as RoleId);
                const cfg = ROLE_CONFIG[nextRole as RoleId];
                if (cfg && nextRole !== 'all') handleSwitchTab(cfg.actionTab);
              }}
              options={[
                { value: 'all', label: 'Executive / Lãnh đạo' },
                { value: 'ads', label: 'Media Buyer / Ads' },
                { value: 'research', label: 'Product Research' },
                { value: 'da', label: 'Data Analyst (DA)' },
                { value: 'ba', label: 'Business Analyst (BA)' },
                { value: 'ops', label: 'Ops & Sourcing' },
              ]}
            />

            <div className="lg:hidden">
              <CustomSelect
                value={tab}
                variant="subtle"
                align="right"
                icon={navTabs.find((t) => t.id === tab)?.icon}
                ariaLabel="Chọn phân hệ hiển thị"
                onChange={(val) => handleSwitchTab(val as TabId)}
                options={navTabs.map((t) => ({ value: t.id, label: t.label }))}
              />
            </div>

            <button
              type="button"
              onClick={() => setTierModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-50 border border-teal-200 text-teal-900 hover:bg-teal-100 transition cursor-pointer"
            >
              <Tags className="w-3.5 h-3.5 text-teal-700" />
              <span>Mức giá ({priceTiers.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              title="Cài đặt Hệ thống, Giao diện & AI Engine"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cài đặt</span>
            </button>

            <button
              type="button"
              onClick={() => pipeline.openReanalyzeModal('')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-teal-700 transition shadow-sm cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${pipeline.reanalyzeRunning ? 'spin-icon' : ''}`}
              />
              <span>Phân tích lại</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-4 pb-20 lg:flex lg:items-start lg:gap-5">
        <aside
          data-print-exclude
          className={`hidden lg:flex flex-col shrink-0 sticky top-[72px] max-h-[calc(100vh-88px)] overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/95 shadow-xs transition-all duration-200 ${
            sidebarCollapsed ? 'w-[60px] p-2' : 'w-56 p-3'
          }`}
        >
          <div
            className={`flex items-center mb-2 pb-2 border-b border-slate-100 ${
              sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'
            }`}
          >
            {!sidebarCollapsed && (
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mono">
                Phân hệ
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={
                sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'
              }
              title={sidebarCollapsed ? 'Mở rộng menu trái' : 'Thu gọn menu trái'}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav aria-label="Phân hệ làm việc" className="space-y-3">
            {navGroups.map((group) => (
              <div key={group.label} className="space-y-0.5">
                {!sidebarCollapsed && (
                  <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {group.label}
                  </div>
                )}
                {group.tabIds.map((tabId) => {
                  const item = navTabs.find((t) => t.id === tabId);
                  if (!item) return null;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSwitchTab(item.id)}
                      aria-current={active ? 'page' : undefined}
                      aria-label={item.label}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`w-full flex items-center gap-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        sidebarCollapsed
                          ? 'justify-center p-2.5'
                          : 'px-2.5 py-2 text-left'
                      } ${
                        active
                          ? 'bg-teal-50 text-teal-900 border border-teal-200/90 shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent'
                      }`}
                    >
                      <span
                        className={`shrink-0 ${
                          active ? 'text-teal-700' : 'text-slate-400'
                        }`}
                      >
                        {item.icon}
                      </span>
                      {!sidebarCollapsed && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        <main data-pdf-root className="flex-1 min-w-0">
        {toast && (
          <div
            id="status-toast"
            className={`mb-5 rounded-xl px-4 py-3 text-xs sm:text-sm font-medium border flex items-center justify-between gap-3 shadow-sm ${
              toast.type === 'error'
                ? 'bg-rose-50 text-rose-800 border-rose-200'
                : 'bg-teal-50 text-teal-900 border-teal-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toast.msg}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs font-bold px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <section
          className="mb-4 space-y-2.5"
          aria-label="Tìm kiếm toàn diện theo ngành hàng, ngách hoặc sản phẩm"
        >
          <SpotlightFilterBar
            search={search}
            onChangeSearch={setSearch}
            onClearSearchAll={() => {
              setSearch('');
              setCategory('all');
              setVertical('all');
              setSearchScope('all');
              setDropdownOpen(false);
            }}
            dropdownOpen={dropdownOpen}
            setDropdownOpen={setDropdownOpen}
            autocomplete={autocomplete}
            onSelectVerticalFromSearch={(vId) => {
              setVertical(vId);
              setCategory('all');
              setSearch('');
              setSearchScope('all');
              setDropdownOpen(false);
            }}
            onSelectCategoryFromSearch={(cId) => {
              setCategory(cId);
              setVertical('all');
              setSearch('');
              setDropdownOpen(false);
            }}
            onSelectSkuFromSearch={(skuName) => {
              setSearch(skuName);
              setSearchScope('product');
              setDropdownOpen(false);
            }}
            searchInputRef={searchInputRef}
            dropdownRef={dropdownRef}
            filterPopoverRef={filterPopoverRef}
            filtersOpen={filtersOpen}
            setFiltersOpen={setFiltersOpen}
            activeFilterCount={activeFilterCount}
            onResetFilters={handleResetFilters}
            region={region}
            onChangeRegion={handleChangeRegion}
            datasetMode={datasetMode}
            onChangeDatasetMode={setDatasetMode}
            healthCounts={healthCounts}
            category={category}
            onChangeCategory={(val) => {
              setCategory(val);
              if (val !== 'all') setVertical('all');
            }}
            timeMode={timeMode}
            onChangeTimeMode={setTimeMode}
            quarter={quarter}
            onChangeQuarter={setQuarter}
            month={month}
            onChangeMonth={setMonth}
            watchlistOnly={watchlistOnly}
            onToggleWatchlistOnly={() => setWatchlistOnly((prev) => !prev)}
            savedCount={savedSkuIds.length}
            platform={platform}
            onChangePlatform={setPlatform}
            competition={competition}
            onChangeCompetition={setCompetition}
            searchScope={searchScope}
            onChangeSearchScope={setSearchScope}
            printing={printing}
            onPrintPdf={async () => {
              const source = document.querySelector<HTMLElement>(
                'main[data-pdf-root]'
              );
              if (!source) return;
              setPrinting(true);
              try {
                await printCurrentView(source);
              } catch {
                showToast(
                  'Không chuẩn bị được bản PDF. Hãy thử lại.',
                  'error'
                );
              } finally {
                setPrinting(false);
              }
            }}
          />

          {hasDeepDive && (
            <DeepDiveCard
              searchScope={searchScope}
              filteredSkus={filteredSkus}
              deepDiveStats={deepDiveStats}
              region={region}
              regionName={reg.name}
              deepDiveTitle={deepDiveTitle}
              search={search}
              priceTiers={priceTiers}
              onReanalyzeFocus={() =>
                pipeline.openReanalyzeModal(
                  search.trim() || (category !== 'all' ? category : '')
                )
              }
              onSimulateTopSku={setCalcSku}
              onGotoSkus={() => handleSwitchTab('skus')}
            />
          )}
        </section>

        {tab === 'overview' && <ExecutiveKpiStrip cards={kpiCards} />}

        {researchNoticeOpen && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex items-start sm:items-center justify-between gap-3">
            <p className="leading-relaxed">
              <strong>Chế độ nghiên cứu:</strong> Danh mục gốc, benchmark và dự
              báo là dữ liệu mô phỏng / tham khảo. Các mức thuế, phí và điểm số
              chưa được kiểm chứng cho từng SKU. Dữ liệu nhập tệp không tự trở
              thành dữ liệu đã xác thực.
            </p>
            <button
              type="button"
              onClick={() => {
                setResearchNoticeOpen(false);
                try {
                  localStorage.setItem(
                    'mmo_research_notice_dismissed_2026',
                    '1'
                  );
                } catch {
                  /* ignore */
                }
              }}
              aria-label="Đóng thông báo chế độ nghiên cứu"
              title="Ẩn thông báo"
              className="shrink-0 text-amber-800/70 hover:text-amber-900 hover:bg-amber-200/50 rounded-lg px-1.5 py-0.5 text-xs font-bold transition cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <WorkspaceBoundary
              key={tab}
              onRecover={() => handleSwitchTab('sync')}
            >
              {tab === 'workspace' && (
                <IntelligenceWorkspace
                  skus={filteredSkus}
                  region={region}
                  activeTier={activeTier}
                  timeMode={timeMode}
                  quarter={quarter}
                  month={month}
                  savedIds={savedSkuIds}
                  onWatch={toggleWatch}
                  onCalculate={setCalcSku}
                  onNavigate={handleSwitchTab}
                  onCaptureView={captureView}
                  onApplyView={applyView}
                />
              )}
              {tab === 'finance' && <FinanceWorkspace fxRates={fxRates} />}
              {tab === 'mmo' && <MmoWorkspace />}
              {tab === 'automation' && (
                <AutomationWorkspace
                  skus={filteredSkus}
                  region={region}
                  activeTier={activeTier}
                  timeMode={timeMode}
                  quarter={quarter}
                  month={month}
                />
              )}
              {tab === 'overview' && (
                <OverviewTab
                  allSkus={datasetScopedSkus}
                  filteredSkus={filteredSkus}
                  region={region}
                  timeMode={timeMode}
                  quarter={quarter}
                  month={month}
                  vertical={vertical}
                  category={category}
                  priceTiers={priceTiers}
                  activeTier={activeTier}
                  onSelectVertical={(vid) => {
                    setVertical(vid);
                    setCategory('all');
                  }}
                  onOpenTierModal={() => setTierModalOpen(true)}
                  onOpenCalcModal={setCalcSku}
                  onGotoSkus={() => handleSwitchTab('skus')}
                  onGotoTax={() => handleSwitchTab('tax')}
                />
              )}
              {tab === 'marketing' && (
                <MarketingTab importedAdsSummary={importedAdsSummary} />
              )}
              {tab === 'skus' && (
                <SkuExplorerTab
                  filteredSkus={filteredSkus}
                  region={region}
                  timeMode={timeMode}
                  quarter={quarter}
                  month={month}
                  activeTier={activeTier}
                  skuView={skuView}
                  sort={sort}
                  selectedCompareIds={selectedCompareIds}
                  savedSkuIds={savedSkuIds}
                  onChangeSkuView={setSkuView}
                  onChangeSort={setSort}
                  onToggleCompare={(idStr) => {
                    setSelectedCompareIds((prev) => {
                      if (prev.includes(idStr))
                        return prev.filter((x) => x !== idStr);
                      if (prev.length >= 3) {
                        showToast(
                          'Chỉ chọn tối đa 3 SKU để so sánh cùng lúc.',
                          'error'
                        );
                        return prev;
                      }
                      return [...prev, idStr];
                    });
                  }}
                  onToggleStar={toggleWatch}
                  onOpenCalcModal={setCalcSku}
                  onExportFilteredCsv={exportFilteredCsv}
                />
              )}
              {tab === 'analytics' && (
                <AnalyticsTab
                  filteredSkus={filteredSkus}
                  region={region}
                  timeMode={timeMode}
                  quarter={quarter}
                  month={month}
                  priceTiers={priceTiers}
                  activeTier={activeTier}
                />
              )}
              {tab === 'forecast' && (
                <ForecastTab
                  filteredSkus={filteredSkus}
                  region={region}
                  activeTier={activeTier}
                />
              )}
              {tab === 'supply' && (
                <SupplyChainTab region={region} fxRates={fxRates} />
              )}
              {tab === 'tax' && (
                <TaxTab
                  fxRates={fxRates}
                  fxIsLive={fxIsLive}
                  fxUpdatedAt={fxUpdatedAt}
                  onSyncFxNow={async () => {
                    const ok = await syncFreshFxRates();
                    showToast(
                      ok
                        ? 'Đã cập nhật tỷ giá Live mới nhất từ Internet!'
                        : 'Không kết nối được nguồn tỷ giá, đang dùng tỷ giá tham chiếu.',
                      ok ? 'success' : 'error'
                    );
                  }}
                />
              )}
              {tab === 'playbook' && (
                <PlaybookTab
                  checkedTasks={checkedTasks}
                  onToggleTask={(taskId) => {
                    setCheckedTasks((prev) => ({
                      ...prev,
                      [taskId]: !prev[taskId],
                    }));
                  }}
                />
              )}
              {tab === 'sync' && (
                <DataHubTab
                  customSkusCount={customSkus.length}
                  filteredSkusCount={filteredSkus.length}
                  allSkusCount={allSkus.length}
                  importedAdsSummary={importedAdsSummary}
                  analysisHistory={analysisHistory}
                  aiConfigured={aiConfigured}
                  fxRates={fxRates}
                  fxUpdatedAt={fxUpdatedAt}
                  onProcessFile={processUploadedFile}
                  onCommitWizardImport={handleCommitWizardImport}
                  onToast={showToast}
                  onDownloadSampleSkuCsv={() =>
                    downloadTextFile(
                      'sample-kalodata-helium10.csv',
                      'Product Name,Category,Price,Monthly Sales,Platform\n' +
                        '"Silicone Air Fryer Liner Set 2pcs","Đồ gia dụng & Lưu trữ",19.99,4200,"TikTok Shop"\n' +
                        '"Magnetic Spice Rack 4-Pack","Đồ gia dụng & Lưu trữ",49.99,3100,"Amazon"\n' +
                        '"Matcha Bamboo Whisk & Ceramic Bowl Gift","Cà phê, Trà & Thủ công tại nhà",79.99,2850,"TikTok Shop"\n'
                    )
                  }
                  onDownloadSampleAdsCsv={() =>
                    downloadTextFile(
                      'sample-ads-manager.csv',
                      'Campaign Name,Spend,Impressions,Clicks,Purchases,Purchase Value\n' +
                        '"US_HomeOrg_SparkAds",450.00,42000,780,22,1099.78\n' +
                        '"US_MatchaSet_UGC",600.00,58000,910,31,1549.69\n'
                    )
                  }
                  onClearImported={async () => {
                    try {
                      await restoreWorkspace({
                        customSkus: [],
                        adsSummary: null,
                      });
                      showToast(
                        'Đã xóa dữ liệu nạp và lưu điểm phục hồi trước thao tác.'
                      );
                    } catch (error) {
                      showToast(
                        error instanceof Error
                          ? error.message
                          : 'Không xóa được dữ liệu.',
                        'error'
                      );
                    }
                  }}
                  onRunAiFetchSkus={async (prompt) => {
                    const added = await pipeline.fetchAiSkusFromServer(
                      region,
                      prompt
                    );
                    if (added > 0) {
                      await recordAnalysisRun(
                        'AI Server Research',
                        `Bổ sung ${added} giả thuyết SKU phi thương hiệu mới.`
                      );
                      showToast(
                        `AI đã bổ sung ${added} SKU mới vào bảng điều khiển!`
                      );
                      return `Đã thêm ${added} SKU mới từ AI vào Kho SKU!`;
                    }
                    return 'AI không trả về SKU mới phù hợp.';
                  }}
                  onClearHistory={async () => {
                    if (await setAnalysisHistory([]))
                      showToast('Đã xóa lịch sử phân tích.');
                  }}
                  onExportJson={async () => {
                    try {
                      downloadTextFile(
                        'marpilot-workspace-v3.json',
                        JSON.stringify(await exportWorkspaceBackup(), null, 2)
                      );
                      showToast('Đã xuất snapshot đầy đủ.');
                    } catch (error) {
                      showToast(
                        error instanceof Error
                          ? error.message
                          : 'Không xuất được bản sao lưu.',
                        'error'
                      );
                    }
                  }}
                  onExportFilteredCsv={exportFilteredCsv}
                  onExportAllCsv={() => {
                    downloadTextFile(
                      'mmo-skus-all-2026.csv',
                      skusToCSV(
                        allSkus,
                        region,
                        timeMode,
                        quarter,
                        month,
                        activeTier
                      )
                    );
                    showToast(
                      `Đã xuất toàn bộ ${allSkus.length} SKU ra tệp CSV!`
                    );
                  }}
                />
              )}
            </WorkspaceBoundary>
          </motion.div>
        </AnimatePresence>
      </main>
      </div>

      {selectedCompareIds.length > 0 && (
        <div
          id="compare-bar"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-xl border border-slate-700 flex items-center gap-3 text-xs"
        >
          <span>
            Đã chọn{' '}
            <strong className="text-teal-400 mono">
              {selectedCompareIds.length}
            </strong>
            /3 SKU để so sánh
          </span>
          <button
            type="button"
            onClick={() => setCompareModalOpen(true)}
            className="px-3 py-1.5 rounded-lg font-bold bg-teal-500 text-slate-950 hover:bg-teal-400 transition cursor-pointer"
          >
            So sánh ngay
          </button>
          <button
            type="button"
            onClick={() => setSelectedCompareIds([])}
            className="text-slate-400 hover:text-white px-1.5 py-1 cursor-pointer"
          >
            Bỏ chọn
          </button>
        </div>
      )}

      <ReanalyzeModal
        open={pipeline.reanalyzeOpen}
        initialFocus={pipeline.reanalyzeInitialFocus}
        running={pipeline.reanalyzeRunning}
        progressPct={pipeline.reanalyzePct}
        stepLabel={pipeline.reanalyzeStepLabel}
        logs={pipeline.reanalyzeLogs}
        onClose={() => pipeline.setReanalyzeOpen(false)}
        onCancel={pipeline.cancelReanalyze}
        onStart={pipeline.runReanalyze}
      />

      <PriceTierModal
        open={tierModalOpen}
        priceTiers={priceTiers}
        activeTierId={activeTierId}
        onSelectActiveTier={setActiveTierId}
        onApplyTiers={(nextTiers, nextActiveId) => {
          persistTiers(nextTiers);
          setActiveTierId(nextActiveId);
          showToast(
            `Đã áp dụng ${nextTiers.length} mức giá phân khúc khách hàng trên toàn Dashboard!`
          );
        }}
        onResetTiers={() => {
          persistTiers(DEFAULT_PRICE_TIERS);
          setActiveTierId('native');
          showToast('Đã khôi phục 6 mức giá mặc định ($19.99 → $149.99+).');
        }}
        onClose={() => setTierModalOpen(false)}
      />

      {pendingBackupRestore && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="backup-restore-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingBackupRestore(null);
          }}
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <h3
              id="backup-restore-title"
              className="text-base font-bold text-slate-900"
            >
              Xác nhận khôi phục bản sao lưu Workspace
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Tệp <strong>{pendingBackupRestore.fileName}</strong> sẽ thay thế
              dữ liệu hiện tại trên thiết bị:
            </p>
            <ul className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1 text-slate-700">
              <li>
                SKU tùy chỉnh: hiện tại ({customSkus.length}) → bản sao lưu (
                {pendingBackupRestore.skuCount})
              </li>
              <li>
                Dòng sổ thu chi trong bản sao lưu:{' '}
                {pendingBackupRestore.ledgerCount}
              </li>
            </ul>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPendingBackupRestore(null)}
                className="px-3 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => handleConfirmBackupRestore(false)}
                className="px-3 py-2 rounded-xl font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Khôi phục ngay
              </button>
              <button
                type="button"
                onClick={() => handleConfirmBackupRestore(true)}
                className="px-3.5 py-2 rounded-xl font-bold bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
              >
                Tải backup hiện tại &amp; Khôi phục
              </button>
            </div>
          </div>
        </div>
      )}

      <UnitEconomicsModal
        sku={calcSku}
        region={region}
        priceTiers={priceTiers}
        activeTier={activeTier}
        onClose={() => setCalcSku(null)}
      />

      <CompareModal
        open={compareModalOpen}
        items={compareItems}
        region={region}
        timeMode={timeMode}
        quarter={quarter}
        month={month}
        activeTier={activeTier}
        onClose={() => setCompareModalOpen(false)}
      />

      <SettingsModal
        open={settingsModalOpen}
        aiConfigured={aiConfigured}
        theme={theme}
        onChangeTheme={handleChangeTheme}
        onClose={() => setSettingsModalOpen(false)}
      />
    </>
  );
}
