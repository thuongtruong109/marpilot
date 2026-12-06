'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { fetchAi, useAiConnection } from '@/hooks/useAiConnection';

import { useEffect, useMemo, useRef, useState } from 'react';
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
  Plus,
  Printer,
  Radar,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tags,
  Truck,
  UserCog,
} from 'lucide-react';
import {
  isPriceTiers,
  isAdsSummary,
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
const IntelligenceWorkspace = dynamic(
  () =>
    import('@/components/workspace/IntelligenceWorkspace').then(
      (m) => m.IntelligenceWorkspace
    ),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const FinanceWorkspace = dynamic(
  () =>
    import('@/components/workspace/FinanceWorkspace').then(
      (m) => m.FinanceWorkspace
    ),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const MmoWorkspace = dynamic(
  () =>
    import('@/components/workspace/MmoWorkspace').then((m) => m.MmoWorkspace),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const AutomationWorkspace = dynamic(
  () =>
    import('@/components/workspace/AutomationWorkspace').then(
      (m) => m.AutomationWorkspace
    ),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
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
import { useModalAccessibility } from '@/hooks/useModalAccessibility';
import { readWorkspace } from '@/lib/workspace-db';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import { isNullableAds } from '@/lib/workspace-schema';
import { WorkspaceBoundary } from '@/components/workspace/WorkspaceBoundary';
import { StorageStatus } from '@/components/workspace/StorageStatus';
import { MAX_BACKUP_BYTES, MAX_IMPORT_BYTES } from '@/lib/validation';
import { printCurrentView } from '@/lib/print-view';
import { CommandPalette } from '@/components/workspace/CommandPalette';
import dynamic from 'next/dynamic';
const AnalyticsTab = dynamic(
  () => import('@/components/AnalyticsTab').then((m) => m.AnalyticsTab),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
import {
  CompareModal,
  PriceTierModal,
  ReanalyzeModal,
  SettingsModal,
  UnitEconomicsModal,
} from '@/components/DashboardModals';
const DataHubTab = dynamic(
  () => import('@/components/DataHubTab').then((m) => m.DataHubTab),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const ForecastTab = dynamic(
  () => import('@/components/ForecastTab').then((m) => m.ForecastTab),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const MarketingTab = dynamic(
  () => import('@/components/MarketingTab').then((m) => m.MarketingTab),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const OverviewTab = dynamic(
  () => import('@/components/OverviewTab').then((m) => m.OverviewTab),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const PlaybookTab = dynamic(
  () => import('@/components/PlaybookTab').then((m) => m.PlaybookTab),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const SkuExplorerTab = dynamic(
  () => import('@/components/SkuExplorerTab').then((m) => m.SkuExplorerTab),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const SupplyChainTab = dynamic(
  () => import('@/components/SupplyChainTab').then((m) => m.SupplyChainTab),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
const TaxTab = dynamic(
  () => import('@/components/TaxTab').then((m) => m.TaxTab),
  {
    loading: () => (
      <p role="status" className="p-6 text-sm text-slate-500">
        Đang mở phân hệ…
      </p>
    ),
  }
);
import { CustomSelect, SegmentedControl } from '@/components/ui/CustomControls';
import { MarPilotLogo } from '@/components/ui/MarPilotLogo';
import {
  filterAndSortSkus,
  getActiveQuarter,
  getEffectiveSkuMetrics,
  getSkuScore,
  parseCSV,
  skusToCSV,
} from '@/lib/calculations';
import {
  BASE_SKUS,
  CATEGORIES,
  DEFAULT_PRICE_TIERS,
  MACRO_VERTICALS,
  MONTH_OPTIONS,
  QUARTER_OPTIONS,
  REGION_INFO,
  ROLE_CONFIG,
} from '@/lib/market-data';
import type {
  AnalysisHistoryItem,
  CompetitionLevel,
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

interface CommandCenterClientProps {
  initialFx: FxPayload;
  initialRegion: RegionCode;
  initialTab: TabId;
  aiConfigured: boolean;
}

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
  // Core navigation & filter state
  const [role, setRole] = useState<RoleId>('all');
  const [tab, setTab] = useState<TabId>(initialTab);
  const [region, setRegion] = useState<RegionCode>(initialRegion);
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

  // Persisted workspace data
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
  const [lastAnalyzed, setLastAnalyzed] = useState<string>(
    initialFx.isLive ? `SSR Live (${initialFx.updatedAt})` : 'Mặc định 2026'
  );

  // FX state initialized from SSR props
  const [fxRates, setFxRates] = useState<FxRates>(initialFx.rates);
  const [fxIsLive, setFxIsLive] = useState<boolean>(initialFx.isLive);
  const [fxUpdatedAt, setFxUpdatedAt] = useState<string>(initialFx.updatedAt);

  // Modals & Toast state
  const [toast, setToast] = useState<{
    msg: string;
    type: 'success' | 'error';
  } | null>(null);
  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [calcSku, setCalcSku] = useState<SkuItem | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [researchNoticeOpen, setResearchNoticeOpen] = useState(true);
  const [reanalyzeOpen, setReanalyzeOpen] = useState(false);
  const [reanalyzeInitialFocus, setReanalyzeInitialFocus] = useState('');
  const [reanalyzeRunning, setReanalyzeRunning] = useState(false);
  const [reanalyzePct, setReanalyzePct] = useState(0);
  const [reanalyzeStepLabel, setReanalyzeStepLabel] = useState(
    'Đang khởi động pipeline...'
  );
  const [reanalyzeLogs, setReanalyzeLogs] = useState<string[]>([]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const hiddenCsvRef = useRef<HTMLInputElement | null>(null);

  // Hydrate persisted user preferences after mount (zero SSR hydration mismatch)
  useEffect(() => {
    try {
      const savedLast = localStorage.getItem('mmo_cmd_last_analyzed');
      if (savedLast) setLastAnalyzed(savedLast);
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
      // ignore storage errors
    }
  }, []);

  function handleChangeTheme(next: 'light' | 'dark') {
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem('mmo_theme_2026', next);
    } catch {
      // ignore
    }
  }

  async function syncFreshFxRates(): Promise<boolean> {
    try {
      const fxRes = await fetch('/api/fx?refresh=1', { cache: 'no-store' });
      if (fxRes.ok) {
        const fxPayload = (await fxRes.json()) as FxPayload;
        if (validFxRates(fxPayload?.rates)) {
          setFxRates(fxPayload.rates);
          setFxIsLive(fxPayload.isLive);
          setFxUpdatedAt(fxPayload.updatedAt);
          return fxPayload.isLive;
        }
      }
    } catch {
      // ignore
    }
    return false;
  }

  // Global keyboard shortcuts & click-outside dropdown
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
        if (!reanalyzeRunning) setReanalyzeOpen(false);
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
  }, [reanalyzeRunning]);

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

  // Derived data
  const allSkus = useMemo(() => [...customSkus, ...BASE_SKUS], [customSkus]);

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
        allSkus,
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
      allSkus,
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

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (vertical !== 'all') count++;
    if (category !== 'all') count++;
    if (platform !== 'all') count++;
    if (competition !== 'all') count++;
    if (timeMode !== 'all') count++;
    if (search.trim()) count++;
    if (watchlistOnly) count++;
    return count;
  }, [
    vertical,
    category,
    platform,
    competition,
    timeMode,
    search,
    watchlistOnly,
  ]);

  const compareItems = useMemo(
    () =>
      selectedCompareIds
        .map((id) => allSkus.find((s) => String(s.id) === id))
        .filter((s): s is SkuItem => Boolean(s)),
    [selectedCompareIds, allSkus]
  );

  // Helpers
  function showToast(msg: string, type: 'success' | 'error' = 'success') {
    setToast({ msg, type });
  }

  async function recordAnalysisRun(title: string, summary: string) {
    const time = new Date().toISOString();
    setLastAnalyzed(time);
    await setAnalysisHistory((prev) =>
      [{ title, summary, time }, ...prev].slice(0, 100)
    );
  }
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

  // Shallow URL update when changing tab or region (improves shareability & SEO links)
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

  async function handleImportedData(values: unknown, filename: string) {
    const rows = normalizeImportRows(values);
    if (!rows.length) throw new Error('Tệp không có dữ liệu.');
    const ads = importAds(rows, filename);
    if (ads) {
      if (!(await setImportedAdsSummary(ads)))
        throw new Error('Không lưu được báo cáo quảng cáo.');
      await recordAnalysisRun(
        `Nạp Ads (${filename})`,
        `${ads.rows} dòng · Dữ liệu tiền tệ USD`
      );
      handleSwitchTab('marketing');
      showToast(`Đã lưu ${ads.rows} dòng quảng cáo.`);
      return;
    }
    const incoming = importProducts(rows, filename);
    if (!(await setCustomSkus((prev) => mergeProducts(prev, incoming))))
      throw new Error('Không lưu được danh mục; bản cũ vẫn được giữ.');
    await recordAnalysisRun(
      `Import ${incoming.length} SKU`,
      `${filename} · Giữ nguồn gốc và các giả định theo từng trường.`
    );
    handleSwitchTab('workspace');
    showToast(`Đã lưu ${incoming.length} SKU; bản ghi trùng được cập nhật.`);
  }
  function processUploadedFile(file: File) {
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
            await importWorkspaceBackup(parsed);
            handleSwitchTab('sync');
            showToast(
              'Đã khôi phục toàn bộ snapshot. Điểm phục hồi trước thao tác được lưu trên thiết bị.'
            );
          } else {
            if (file.size > MAX_IMPORT_BYTES)
              throw new Error('Tệp dữ liệu sản phẩm vượt giới hạn 5 MB.');
            await handleImportedData(
              Array.isArray(parsed) ? parsed : (parsed?.skus ?? [parsed]),
              file.name
            );
          }
        } else await handleImportedData(parseCSV(text), file.name);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Tệp không hợp lệ.',
          'error'
        );
      }
    };
    reader.readAsText(file);
  }

  // Server-side AI SKU discovery
  async function fetchAiSkusFromServer(
    prompt?: string,
    focus?: string
  ): Promise<number> {
    const res = await fetchAi({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        action: 'fetch_skus',
        region,
        prompt,
        focus,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    const items = Array.isArray(data.items) ? data.items : [];
    const created: SkuItem[] = [];
    items.forEach((it: Record<string, unknown>, idx: number) => {
      if (!it.name) return;
      const p = Number(it.price) || 49.99;
      const compVal = String(it.competition || 'Thấp');
      const comp: CompetitionLevel =
        compVal === 'Thấp' || compVal === 'Trung bình' || compVal === 'Cao'
          ? compVal
          : 'Thấp';
      created.push({
        id: `ai_${Date.now()}_${idx}`,
        isCustom: true,
        tag: 'AI ƯỚC TÍNH',
        provenance: {
          status: 'estimated',
          source: 'Gemini AI · chưa đối chiếu',
          collectedAt: new Date().toISOString(),
          currency: 'USD',
          confidence: 20,
          suppliedFields: [],
          method:
            'Ý tưởng từ mô hình ngôn ngữ, không thu thập trực tiếp từ sàn; giá, nhu cầu và chi phí phải kiểm chứng.',
        },
        name: String(it.name),
        category:
          CATEGORIES.find((c) => c.id === String(it.category))?.id ||
          'Đồ gia dụng & Lưu trữ',
        price: p,
        priceRange: '$' + p.toFixed(2),
        cogs: Number.isFinite(Number(it.cogs))
          ? Number(it.cogs)
          : Number((p * 0.23).toFixed(2)),
        weightKg: Number(it.weightKg) || 0.45,
        refPct: 14,
        fulfill: 5.5,
        adsPct: 16,
        competition: comp,
        trendYoY: Number.isFinite(Number(it.trendYoY))
          ? Number(it.trendYoY)
          : 0,
        cvrEst: 3.5,
        returnEst: 4,
        ltvMult: 1.8,
        platforms: ['TikTok Shop', 'Amazon', 'Shopify'],
        source: 'Gemini AI · ý tưởng chưa kiểm chứng',
        peakQuarters: ['Q1', 'Q2', 'Q3', 'Q4'],
        peakMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        demandByQ: { Q1: 50, Q2: 50, Q3: 50, Q4: 50 },
        keywords: [String(it.name).toLowerCase()],
        evidence: String(
          it.evidence || 'Cập nhật mới từ AI Research phía máy chủ.'
        ),
        angle: String(it.angle || 'Bán combo $49.99–$99.99 & UGC hook 2 giây.'),
        barrier: String(
          it.barrier || 'Kiểm tra kỹ nhãn hiệu & review đối thủ.'
        ),
      });
    });

    if (
      created.length > 0 &&
      !(await setCustomSkus((prev) => mergeProducts(prev, created)))
    )
      throw new Error('Không lưu được ý tưởng AI; danh mục cũ vẫn được giữ.');
    return created.length;
  }

  // Live Re-Analyze Pipeline
  async function handleRunReanalyze(
    mode: 'instant' | 'ai' | 'csv',
    focus: string
  ) {
    if (mode === 'csv') {
      setReanalyzeOpen(false);
      hiddenCsvRef.current?.click();
      return;
    }

    setReanalyzeRunning(true);
    setReanalyzeLogs([]);
    const logStep = (msg: string, pct: number) => {
      setReanalyzeStepLabel(msg);
      setReanalyzePct(pct);
      setReanalyzeLogs((prev) => [...prev, `[${pct}%] ${msg}`]);
    };
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    try {
      logStep(
        'Đang đồng bộ tỷ giá FX mới nhất từ Internet (/api/fx?refresh=1)...',
        25
      );
      const latestLive = await syncFreshFxRates();
      await sleep(200);

      let aiAdded = 0;
      if (mode === 'ai') {
        logStep(
          'Đang gọi AI Engine phía máy chủ lấy SKU mới (<1.5kg, phi thương hiệu)...',
          55
        );
        aiAdded = await fetchAiSkusFromServer(undefined, focus);
      } else {
        logStep(
          `Đang tái chấm điểm ${allSkus.length} SKU trên ${priceTiers.length} mức giá cho ${region}...`,
          55
        );
        if (focus.trim()) {
          setSearch(focus.trim());
        }
        await sleep(200);
      }

      logStep(
        'Đang kiểm tra danh mục đã lưu và tính lại chỉ số kịch bản...',
        85
      );
      await sleep(180);

      const committedSkus = [
        ...(await readWorkspace<SkuItem[]>(
          'mmo_cmd_custom_skus_2026',
          [],
          isSkuArray
        )),
        ...BASE_SKUS,
      ];
      const matched = filterAndSortSkus({
        allSkus: committedSkus,
        region,
        timeMode,
        quarter,
        month,
        vertical,
        category,
        platform,
        competition,
        search: focus.trim() || search,
        searchScope,
        watchlistOnly,
        savedSkuIds,
        sort,
        activeTier,
      });
      const avgM = matched.length
        ? (
            matched.reduce(
              (sum, sku) =>
                sum + getEffectiveSkuMetrics(sku, region, activeTier).marginPct,
              0
            ) / matched.length
          ).toFixed(1)
        : '0.0';

      logStep('Hoàn tất phân tích lại & đồng bộ toàn bộ Dashboard!', 100);
      recordAnalysisRun(
        mode === 'ai'
          ? `Phân tích lại + AI Sync (${region})`
          : `Phân tích lại & FX Sync (${region})`,
        `${matched.length} SKU khớp · Biên đóng góp TB ${avgM}% · ${priceTiers.length} mức giá · FX ${latestLive ? 'Đã tải trực tuyến' : 'Tham chiếu'}${aiAdded ? ` · ${aiAdded} ý tưởng AI đã xử lý` : ''}`
      );

      await sleep(300);
      setReanalyzeOpen(false);
      showToast(
        `Phân tích lại thành công! (${matched.length} SKU · Biên đóng góp TB ${avgM}% · FX ${latestLive ? 'Live' : 'Tham chiếu'})`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      logStep('Lỗi: ' + msg, 100);
      showToast('Phân tích lại gặp lỗi: ' + msg, 'error');
    } finally {
      setReanalyzeRunning(false);
    }
  }

  // Reset all filters
  function handleResetFilters() {
    handleChangeRegion('US');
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

  // Dynamic KPI strip data
  const roleObj = ROLE_CONFIG[role];
  const reg = REGION_INFO[region];
  const activeQ = getActiveQuarter(timeMode, quarter, month);
  const macro = reg.macro[activeQ] || reg.macro.all;

  const kpiCards = useMemo(() => {
    const totalSkus = allSkus.length;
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
          label: 'TikTok Shop Native CVR',
          val: '4.20%',
          sub: 'Gấp 2.3x off-platform (1.8%) · DPA 4.8x ROAS',
          tone: 'text-teal-700',
        },
        {
          label: 'Meta Ads ROAS / CPM',
          val: '1.88x · $15.06',
          sub: 'CPA trung vị $26–$38.99 (Triple Whale 2026)',
          tone: 'text-indigo-700',
        },
        {
          label: 'Đóng góp TB ở tệp giá',
          val: `$${avgProfit.toFixed(2)}/đơn`,
          sub: `Giá bán TB $${avgPrice.toFixed(2)} · Biên ${avgMargin.toFixed(1)}%`,
          tone: avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700',
        },
        {
          label: 'Cảnh báo IVT & SMS',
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
          sub: `Lãi $${avgProfit.toFixed(2)}/đơn sau thuế NK giả định 12% giá vốn & Ads`,
          tone: avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700',
        },
        {
          label: 'Khoảng cách Mobile vs Desktop',
          val: '84.4% Traffic',
          sub: 'Mobile CVR 1.8–2.87% vs Desktop 3.2–4.51%',
          tone: 'text-indigo-700',
        },
        {
          label: 'Dữ liệu thực tế đã nạp',
          val: `${customSkus.length} SKU`,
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
          sub: 'Tỷ lệ hoàn TB ngành 19.3% · Cần trừ vào CPA',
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
          val: `${allSkus.filter((s) => s.weightKg < 1.5).length} / ${allSkus.length}`,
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
        sub: `Giá bán TB $${avgPrice.toFixed(2)} sau thuế NK giả định 12% giá vốn & Ads`,
        tone: avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700',
      },
    ];
  }, [
    allSkus.length,
    filteredSkus,
    region,
    activeTier,
    role,
    customSkus.length,
    reg,
    importedAdsSummary,
    priceTiers,
    checkedTasks,
    timeMode,
    month,
    activeQ,
    macro,
  ]);

  // Spotlight autocomplete matches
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
    const matchedSkus = allSkus
      .filter(
        (x) =>
          x.name.toLowerCase().includes(q) ||
          x.category.toLowerCase().includes(q) ||
          (x.keywords || []).some((k) => k.toLowerCase().includes(q)) ||
          (x.angle || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
    return { matchedVerts, matchedCats, matchedSkus };
  }, [search, allSkus]);

  // 360° Deep-Dive Intelligence Data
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

  const scopeBadgeMap: Record<SearchScope, string> = {
    all: 'PHÂN TÍCH TOÀN DIỆN 360°',
    category: 'PHÂN TÍCH CHUYÊN SÂU NGÀNH HÀNG',
    niche: 'PHÂN TÍCH NGÁCH & TỪ KHÓA',
    product: 'PHÂN TÍCH SẢN PHẨM (SKU)',
  };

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
      {/* Hidden global CSV input for Re-Analyze mode 3 */}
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

      {/* Sticky Command Header */}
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
              skus={allSkus}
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

            <CustomSelect
              value={tab}
              variant="subtle"
              align="right"
              icon={navTabs.find((t) => t.id === tab)?.icon}
              ariaLabel="Chọn phân hệ hiển thị"
              onChange={(val) => handleSwitchTab(val as TabId)}
              options={navTabs.map((t) => ({ value: t.id, label: t.label }))}
            />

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
              onClick={() => {
                setReanalyzeInitialFocus('');
                setReanalyzeLogs([]);
                setReanalyzePct(0);
                setReanalyzeOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-teal-700 transition shadow-sm cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${reanalyzeRunning ? 'spin-icon' : ''}`}
              />
              <span>Phân tích lại</span>
            </button>
          </div>
        </div>
      </header>

      <main
        data-pdf-root
        className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-4 pb-20"
      >
        {/* Toast Banner */}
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

        {/* Smart Spotlight Search + Filter + Scope + Region/PDF Actions */}
        <section
          className="mb-4 space-y-2.5"
          aria-label="Tìm kiếm toàn diện theo ngành hàng, ngách hoặc sản phẩm"
        >
          <div className="bg-white rounded-2xl border border-slate-200 p-2.5 shadow-xs">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  autoComplete="off"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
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
                    onClick={() => {
                      setSearch('');
                      setCategory('all');
                      setVertical('all');
                      setSearchScope('all');
                      setDropdownOpen(false);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-rose-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    Xóa ✕
                  </button>
                )}

                {/* Instant Autocomplete Dropdown */}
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
                        &quot;. Bấm &quot;Phân tích lại&quot; để tìm sâu bằng
                        AI.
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
                                onClick={() => {
                                  setVertical(v.id);
                                  setCategory('all');
                                  setSearch('');
                                  setSearchScope('all');
                                  setDropdownOpen(false);
                                }}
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
                                onClick={() => {
                                  setCategory(c.id);
                                  setVertical('all');
                                  setSearch('');
                                  setDropdownOpen(false);
                                }}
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
                                onClick={() => {
                                  setSearch(x.name);
                                  setSearchScope('product');
                                  setDropdownOpen(false);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-teal-50 text-xs text-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="truncate font-medium">
                                  {x.name}
                                </span>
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
                        transition={{
                          duration: 0.16,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-16 sm:top-full sm:mt-2 sm:w-[680px] rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200 shadow-2xl shadow-slate-900/15 p-4 z-50 space-y-3.5"
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                          <span className="text-xs font-bold text-slate-900">
                            Bộ lọc Dữ liệu Toàn hệ thống
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleResetFilters}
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
                              onChange={(val) =>
                                handleChangeRegion(val as RegionCode)
                              }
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
                              onChange={(val) => {
                                setCategory(val);
                                if (val !== 'all') setVertical('all');
                              }}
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
                                onChange={(val) => setTimeMode(val as TimeMode)}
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
                                    setQuarter(val as QuarterCode)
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
                                  onChange={(val) => setMonth(Number(val))}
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
                              onClick={() => setWatchlistOnly((prev) => !prev)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                                watchlistOnly
                                  ? 'bg-amber-50 border-amber-400 text-amber-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-amber-400'
                              }`}
                            >
                              <Star className="w-3.5 h-3.5 text-amber-500" />
                              <span>
                                Chỉ hiện SKU đã lưu ({savedSkuIds.length})
                              </span>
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
                              onChange={setPlatform}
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
                              onChange={setCompetition}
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
                  value={searchScope}
                  variant="subtle"
                  align="right"
                  icon={
                    <Compass className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  }
                  ariaLabel="Phạm vi tìm kiếm"
                  onChange={(val) => setSearchScope(val as SearchScope)}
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
                  onChange={(val) => handleChangeRegion(val as RegionCode)}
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
                  onClick={async () => {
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200/80 text-slate-800 border border-slate-200 transition whitespace-nowrap cursor-pointer"
                  title="In hoặc lưu PDF báo cáo điều hành"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{printing ? 'Đang chuẩn bị…' : 'Xuất PDF'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* 360° Deep-Dive Intelligence Card */}
          {hasDeepDive && (
            <div className="bg-white rounded-2xl border-2 border-teal-500/40 p-5 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 mono">
                      {scopeBadgeMap[searchScope]}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {filteredSkus.length} SKU khớp ·{' '}
                      {deepDiveStats ? deepDiveStats.catsMatchedCount : 0} ngành
                      hàng · Khu vực {reg.name}
                    </span>
                  </div>
                  <SectionTitle
                    as="h3"
                    icon="radar"
                    className="text-base sm:text-lg font-extrabold text-slate-900 mt-1"
                  >
                    {deepDiveTitle}
                  </SectionTitle>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setReanalyzeInitialFocus(
                        search.trim() || (category !== 'all' ? category : '')
                      );
                      setReanalyzeLogs([]);
                      setReanalyzePct(0);
                      setReanalyzeOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Phân tích lại ngách này
                  </button>
                  {filteredSkus.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCalcSku(filteredSkus[0])}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-700 text-white hover:bg-teal-800 transition cursor-pointer"
                    >
                      Mô phỏng P&amp;L Top 1
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSwitchTab('skus')}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer"
                  >
                    Xem danh sách SKU →
                  </button>
                </div>
              </div>

              {!deepDiveStats ? (
                <div className="text-xs text-slate-500 py-3">
                  Không tìm thấy SKU nào khớp &quot;{search}&quot;. Hãy thử từ
                  khóa rộng hơn (VD: &quot;Thú cưng&quot;, &quot;Cà phê&quot;,
                  &quot;Pilates&quot;, &quot;Gia dụng&quot;) hoặc bấm &quot;Phân
                  tích lại ngách này&quot; để nhờ AI quét thêm dữ liệu mới.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">
                        Điểm Nhu cầu TB
                      </div>
                      <div className="text-base font-extrabold text-teal-700 mono mt-0.5">
                        {deepDiveStats.avgScore}/100
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">
                        Tăng trưởng YoY
                      </div>
                      <div className="text-base font-extrabold text-indigo-700 mono mt-0.5">
                        +{deepDiveStats.avgTrend}%
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">
                        Biên đóng góp TB
                      </div>
                      <div
                        className={`text-base font-extrabold mono mt-0.5 ${
                          deepDiveStats.avgMargin >= 15
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {deepDiveStats.avgMargin.toFixed(1)}%
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">
                        Ngách Cạnh tranh Thấp
                      </div>
                      <div className="text-base font-extrabold text-slate-900 mono mt-0.5">
                        {deepDiveStats.lowCompPct}%
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">
                        LTV Mult / Trọng lượng
                      </div>
                      <div className="text-base font-extrabold text-slate-900 mono mt-0.5">
                        {deepDiveStats.avgLtv.toFixed(1)}x ·{' '}
                        {deepDiveStats.avgWeight.toFixed(2)}kg
                      </div>
                    </div>
                  </div>

                  {/* Price-tier margin strip */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5">
                    <div className="text-[11px] font-bold text-slate-700 uppercase mono mb-2">
                      Hiệu quả Lãi ròng dự kiến theo từng Mức giá Tệp Khách
                      hàng:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                      {priceTiers.map((t) => {
                        const m = getEffectiveSkuMetrics(
                          deepDiveStats.repSku,
                          region,
                          t
                        );
                        const good = m.marginPct >= 18;
                        return (
                          <div
                            key={t.id}
                            className={`rounded-lg bg-white border ${
                              good ? 'border-teal-200' : 'border-slate-200'
                            } p-2 text-center`}
                          >
                            <div className="mono text-xs font-bold text-slate-900">
                              ${Number(t.price).toFixed(2)}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {t.label}
                            </div>
                            <div
                              className={`mono text-[11px] font-bold mt-1 ${
                                good
                                  ? 'text-teal-700'
                                  : m.marginPct >= 8
                                    ? 'text-amber-700'
                                    : 'text-rose-600'
                              }`}
                            >
                              ${m.profit.toFixed(1)} ({m.marginPct.toFixed(0)}%)
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
                    <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
                      <div className="font-bold text-teal-800 mono text-[11px] uppercase mb-1.5">
                        Kênh mạnh &amp; Từ khóa SEO/Ads
                      </div>
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1">
                          {deepDiveStats.topPlats.map(([p, c]) => (
                            <span
                              key={p}
                              className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 font-semibold"
                            >
                              {p} ({c})
                            </span>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {deepDiveStats.topKws.map((k) => (
                            <span
                              key={k}
                              className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 mono text-[10px]"
                            >
                              #{k}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
                      <div className="font-bold text-indigo-800 mono text-[11px] uppercase mb-1.5">
                        Góc đánh Marketing &amp; Bằng chứng
                      </div>
                      <ul className="space-y-1.5 text-slate-700 list-disc pl-4">
                        {filteredSkus.slice(0, 3).map((x) => (
                          <li key={String(x.id)}>
                            <strong className="text-slate-900">
                              {x.name.split('(')[0].trim()}:
                            </strong>{' '}
                            {x.angle}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-amber-200 p-3.5 bg-amber-50/50">
                      <div className="font-bold text-amber-900 mono text-[11px] uppercase mb-1.5">
                        Rào cản &amp; Lưu ý Vận hành
                      </div>
                      <ul className="space-y-1.5 text-amber-900 list-disc pl-4">
                        {filteredSkus.slice(0, 3).map((x) => (
                          <li key={String(x.id)}>{x.barrier}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        {/* Dynamic 4-Card KPI Strip (Overview Tab Only) */}
        {tab === 'overview' && (
          <section
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4"
            aria-label="Chỉ số KPI trọng tâm"
          >
            {kpiCards.map((c, idx) => (
              <motion.div
                key={c.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: idx * 0.04,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="enterprise-card rounded-2xl p-4"
              >
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide truncate">
                  {c.label}
                </div>
                <div
                  className={`text-lg sm:text-xl font-extrabold ${c.tone} mt-1 mono leading-tight`}
                >
                  {c.val}
                </div>
                <div className="text-xs text-slate-600 mt-1 line-clamp-2">
                  {c.sub}
                </div>
              </motion.div>
            ))}
          </section>
        )}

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
                  // ignore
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
        {/* Active Tab View with Smooth Motion Transition */}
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
              {tab === 'finance' && <FinanceWorkspace />}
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
                  allSkus={allSkus}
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
                  onOpenCalcModal={(sku) => setCalcSku(sku)}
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
                  onToggleStar={(idStr) => {
                    setSavedSkuIds((prev) => {
                      const next = prev.includes(idStr)
                        ? prev.filter((x) => x !== idStr)
                        : [...prev, idStr];
                      return next;
                    });
                  }}
                  onOpenCalcModal={(sku) => setCalcSku(sku)}
                  onExportFilteredCsv={() => {
                    downloadTextFile(
                      `mmo-skus-${region.toLowerCase()}-filtered.csv`,
                      skusToCSV(
                        filteredSkus,
                        region,
                        timeMode,
                        quarter,
                        month,
                        activeTier
                      )
                    );
                    showToast(
                      `Đã xuất ${filteredSkus.length} SKU đang lọc ra tệp CSV!`
                    );
                  }}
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
                    setCheckedTasks((prev) => {
                      const next = { ...prev, [taskId]: !prev[taskId] };
                      return next;
                    });
                  }}
                />
              )}

              {tab === 'sync' && (
                <DataHubTab
                  customSkusCount={customSkus.length}
                  importedAdsSummary={importedAdsSummary}
                  analysisHistory={analysisHistory}
                  aiConfigured={aiConfigured}
                  onProcessFile={processUploadedFile}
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
                    const added = await fetchAiSkusFromServer(prompt);
                    if (added > 0) {
                      recordAnalysisRun(
                        'AI Server Research (Gemini)',
                        `Bổ sung ${added} SKU phi thương hiệu mới.`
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

      {/* Floating Compare Drawer Bar */}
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

      {/* All 5 Modals */}
      <ReanalyzeModal
        open={reanalyzeOpen}
        initialFocus={reanalyzeInitialFocus}
        running={reanalyzeRunning}
        progressPct={reanalyzePct}
        stepLabel={reanalyzeStepLabel}
        logs={reanalyzeLogs}
        onClose={() => setReanalyzeOpen(false)}
        onStart={handleRunReanalyze}
      />

      <PriceTierModal
        open={tierModalOpen}
        priceTiers={priceTiers}
        onClose={() => setTierModalOpen(false)}
        onUpdateTier={(idx, field, val) => {
          const next = priceTiers.map((t, i) =>
            i === idx ? { ...t, [field]: val } : t
          );
          persistTiers(next);
        }}
        onDeleteTier={(idx) => {
          if (priceTiers.length <= 2) return;
          const removed = priceTiers[idx];
          const next = priceTiers.filter((_, i) => i !== idx);
          if (removed && activeTierId === removed.id) setActiveTierId('native');
          persistTiers(next);
        }}
        onAddTier={(tier) => {
          const next = [...priceTiers, { ...tier, id: `t_${Date.now()}` }];
          persistTiers(next);
          showToast(
            `Đã thêm mức giá mới $${tier.price.toFixed(2)} (${tier.label})!`
          );
        }}
        onResetTiers={() => {
          persistTiers(DEFAULT_PRICE_TIERS);
          setActiveTierId('native');
          showToast('Đã khôi phục 6 mức giá mặc định ($19.99 → $149.99+).');
        }}
        onSaveAndClose={() => {
          persistTiers(priceTiers);
          setTierModalOpen(false);
          showToast(
            `Đã áp dụng ${priceTiers.length} mức giá phân khúc khách hàng trên toàn Dashboard!`
          );
        }}
      />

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
