'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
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
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tags,
  Truck,
  UserCog,
} from 'lucide-react';
import { AnalyticsTab } from '@/components/AnalyticsTab';
import {
  CompareModal,
  PriceTierModal,
  ReanalyzeModal,
  SettingsModal,
  UnitEconomicsModal,
} from '@/components/DashboardModals';
import { DataHubTab } from '@/components/DataHubTab';
import { ForecastTab } from '@/components/ForecastTab';
import { MarketingTab } from '@/components/MarketingTab';
import { OverviewTab } from '@/components/OverviewTab';
import { PlaybookTab } from '@/components/PlaybookTab';
import { SkuExplorerTab } from '@/components/SkuExplorerTab';
import { SupplyChainTab } from '@/components/SupplyChainTab';
import { TaxTab } from '@/components/TaxTab';
import { CustomSelect, SegmentedControl } from '@/components/ui/CustomControls';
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

const PLATFORM_BUTTONS = ['all', 'Shopify', 'Amazon', 'TikTok Shop', 'Walmart', 'Etsy'] as const;
const COMP_BUTTONS = ['all', 'Thấp', 'Trung bình', 'Cao'] as const;

export function CommandCenterClient({
  initialFx,
  initialRegion,
  initialTab,
  aiConfigured,
}: CommandCenterClientProps) {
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
  const [priceTiers, setPriceTiers] = useState<PriceTier[]>(DEFAULT_PRICE_TIERS);
  const [customSkus, setCustomSkus] = useState<SkuItem[]>([]);
  const [importedAdsSummary, setImportedAdsSummary] = useState<ImportedAdsSummary | null>(null);
  const [analysisHistory, setAnalysisHistory] = useState<AnalysisHistoryItem[]>([]);
  const [checkedTasks, setCheckedTasks] = useState<Record<string, boolean>>({});
  const [savedSkuIds, setSavedSkuIds] = useState<string[]>([]);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [lastAnalyzed, setLastAnalyzed] = useState<string>(
    initialFx.isLive ? `SSR Live (${initialFx.updatedAt})` : 'Mặc định 2026'
  );

  // FX state initialized from SSR props
  const [fxRates, setFxRates] = useState<FxRates>(initialFx.rates);
  const [fxIsLive, setFxIsLive] = useState<boolean>(initialFx.isLive);
  const [fxUpdatedAt, setFxUpdatedAt] = useState<string>(initialFx.updatedAt);

  // Modals & Toast state
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [calcSku, setCalcSku] = useState<SkuItem | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [reanalyzeOpen, setReanalyzeOpen] = useState(false);
  const [reanalyzeInitialFocus, setReanalyzeInitialFocus] = useState('');
  const [reanalyzeRunning, setReanalyzeRunning] = useState(false);
  const [reanalyzePct, setReanalyzePct] = useState(0);
  const [reanalyzeStepLabel, setReanalyzeStepLabel] = useState('Đang khởi động pipeline...');
  const [reanalyzeLogs, setReanalyzeLogs] = useState<string[]>([]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const hiddenCsvRef = useRef<HTMLInputElement | null>(null);

  // Hydrate persisted user preferences after mount (zero SSR hydration mismatch)
  useEffect(() => {
    try {
      const savedTiers = localStorage.getItem('mmo_cmd_price_tiers_2026');
      if (savedTiers) {
        const parsed = JSON.parse(savedTiers);
        if (Array.isArray(parsed) && parsed.length > 0) setPriceTiers(parsed);
      }
      const savedChecks = localStorage.getItem('mmo_cmd_checklist_2026');
      if (savedChecks) setCheckedTasks(JSON.parse(savedChecks));
      const savedCustom = localStorage.getItem('mmo_cmd_custom_skus_2026');
      if (savedCustom) setCustomSkus(JSON.parse(savedCustom));
      const savedAds = localStorage.getItem('mmo_cmd_ads_2026');
      if (savedAds) setImportedAdsSummary(JSON.parse(savedAds));
      const savedHist = localStorage.getItem('mmo_cmd_history_2026');
      if (savedHist) setAnalysisHistory(JSON.parse(savedHist));
      const savedWatch = localStorage.getItem('mmo_cmd_watchlist_2026');
      if (savedWatch) setSavedSkuIds(JSON.parse(savedWatch));
      const savedLast = localStorage.getItem('mmo_cmd_last_analyzed');
      if (savedLast) setLastAnalyzed(savedLast);
      const savedTheme = localStorage.getItem('mmo_theme_2026');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        setTheme(savedTheme);
        document.documentElement.classList.toggle('dark', savedTheme === 'dark');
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
        if (fxPayload?.rates) {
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
      const isInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if ((e.key === '/' && !isInput) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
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

  // Derived data
  const allSkus = useMemo(() => [...customSkus, ...BASE_SKUS], [customSkus]);

  const activeTier = useMemo(
    () => (activeTierId === 'native' ? null : priceTiers.find((t) => t.id === activeTierId) || null),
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
  }, [vertical, category, platform, competition, timeMode, search, watchlistOnly]);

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

  function recordAnalysisRun(title: string, summary: string) {
    const now = new Date();
    const timeStr =
      now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) +
      ' · ' +
      now.toLocaleDateString('vi-VN');
    setLastAnalyzed(timeStr);
    setAnalysisHistory((prev) => {
      const next = [{ title, summary, time: timeStr }, ...prev].slice(0, 20);
      try {
        localStorage.setItem('mmo_cmd_history_2026', JSON.stringify(next));
        localStorage.setItem('mmo_cmd_last_analyzed', timeStr);
      } catch {
        // ignore
      }
      return next;
    });
  }

  function persistTiers(next: PriceTier[]) {
    const sorted = [...next].sort((a, b) => Number(a.price) - Number(b.price));
    setPriceTiers(sorted);
    try {
      localStorage.setItem('mmo_cmd_price_tiers_2026', JSON.stringify(sorted));
    } catch {
      // ignore
    }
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
      if (nextTab === 'overview') url.searchParams.delete('tab');
      else url.searchParams.set('tab', nextTab);
      window.history.replaceState({}, '', url.toString());
    }
  }

  function handleChangeRegion(nextRegion: RegionCode) {
    setRegion(nextRegion);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextRegion === 'US') url.searchParams.delete('region');
      else url.searchParams.set('region', nextRegion);
      window.history.replaceState({}, '', url.toString());
    }
  }

  // CSV / JSON import handler
  function handleImportedData(rows: Record<string, string>[], filename: string) {
    if (!rows || rows.length === 0) {
      showToast('Tệp không có dữ liệu hợp lệ.', 'error');
      return;
    }

    const keys = Object.keys(rows[0]).join(' ');
    if (
      keys.includes('spend') ||
      keys.includes('amount spent') ||
      (keys.includes('cost') &&
        (keys.includes('clicks') || keys.includes('purchases') || keys.includes('conversions')))
    ) {
      let totalSpend = 0;
      let totalClicks = 0;
      let totalPurchases = 0;
      let totalValue = 0;
      rows.forEach((r) => {
        totalSpend +=
          parseFloat(String(r['spend'] || r['amount spent'] || r['cost'] || '0').replace(/[^0-9.]/g, '')) || 0;
        totalClicks +=
          parseFloat(String(r['clicks'] || r['link clicks'] || '0').replace(/[^0-9.]/g, '')) || 0;
        totalPurchases +=
          parseFloat(String(r['purchases'] || r['conversions'] || r['results'] || '0').replace(/[^0-9.]/g, '')) || 0;
        totalValue +=
          parseFloat(String(r['purchase value'] || r['conversion value'] || r['revenue'] || '0').replace(/[^0-9.]/g, '')) || 0;
      });
      const summary: ImportedAdsSummary = {
        source: filename,
        rows: rows.length,
        spend: totalSpend,
        purchases: totalPurchases,
        cpa: totalPurchases > 0 ? totalSpend / totalPurchases : 0,
        roas: totalSpend > 0 ? totalValue / totalSpend : 0,
        cpc: totalClicks > 0 ? totalSpend / totalClicks : 0,
      };
      setImportedAdsSummary(summary);
      try {
        localStorage.setItem('mmo_cmd_ads_2026', JSON.stringify(summary));
      } catch {
        // ignore
      }
      recordAnalysisRun(
        `Nạp báo cáo Ads (${filename})`,
        `${rows.length} chiến dịch · Chi tiêu $${totalSpend.toFixed(0)} · ROAS ${summary.roas.toFixed(2)}x`
      );
      handleSwitchTab('marketing');
      showToast(`Đã nạp ${rows.length} chiến dịch từ Ads Manager (${filename})!`);
      return;
    }

    const addedItems: SkuItem[] = [];
    rows.forEach((r, idx) => {
      const name = r['product name'] || r['title'] || r['product'] || r['name'] || r['asin'] || '';
      if (!name) return;
      const priceNum =
        parseFloat(String(r['price'] || r['retail price'] || r['avg price'] || '29.99').replace(/[^0-9.]/g, '')) ||
        29.99;
      const sales = r['sales'] || r['monthly sales'] || r['units sold'] || r['revenue'] || 'N/A';
      const rawCat = r['category'] || r['niche'] || 'Đồ gia dụng & Lưu trữ';
      const matchedCat =
        CATEGORIES.find((c) => c.id !== 'all' && rawCat.toLowerCase().includes(c.id.toLowerCase()))
          ?.id || 'Đồ gia dụng & Lưu trữ';
      const plat = r['platform'] || (keys.includes('asin') ? 'Amazon' : 'TikTok Shop');

      addedItems.push({
        id: `imp_${Date.now()}_${idx}`,
        isCustom: true,
        tag: keys.includes('asin') ? 'HELIUM 10' : 'KALODATA/FM',
        name,
        category: matchedCat,
        price: priceNum,
        priceRange: '$' + priceNum.toFixed(2),
        cogs: Number((priceNum * 0.24).toFixed(2)),
        weightKg: 0.45,
        refPct: plat === 'TikTok Shop' ? 8 : 15,
        fulfill: 4.8,
        adsPct: 17,
        competition: 'Trung bình',
        trendYoY: 32,
        cvrEst: 3.4,
        returnEst: 4,
        ltvMult: 1.6,
        platforms: [plat],
        source: `Import (${filename})`,
        peakQuarters: ['Q1', 'Q2', 'Q3', 'Q4'],
        peakMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        demandByQ: { Q1: 90, Q2: 90, Q3: 90, Q4: 90 },
        keywords: [name.toLowerCase()],
        evidence: `Dữ liệu từ tệp ${filename}: Doanh số/Lượt bán ghi nhận ${sales}.`,
        barrier: 'Kiểm tra kỹ bản quyền IP & đánh giá 1–3 sao đối thủ trước khi nhập lô.',
        angle: 'Tối ưu bán gói $49.99–$79.99 & giá vốn ≤25% bằng kho nội địa.',
      });
    });

    if (addedItems.length > 0) {
      setCustomSkus((prev) => {
        const next = [...addedItems, ...prev];
        try {
          localStorage.setItem('mmo_cmd_custom_skus_2026', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      recordAnalysisRun(
        `Import ${addedItems.length} SKU (${filename})`,
        `Bổ sung ${addedItems.length} SKU mới và tự động chấm điểm lại toàn hệ thống.`
      );
      handleSwitchTab('skus');
      showToast(`Đã nạp thành công ${addedItems.length} SKU từ ${filename} vào Kho SKU!`);
    } else {
      showToast('Không tìm thấy cột Product Name / Title / Price trong tệp.', 'error');
    }
  }

  function processUploadedFile(file: File) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const txt = String(ev.target?.result || '');
      if (file.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(txt);
          const arr = Array.isArray(parsed) ? parsed : parsed.skus || [parsed];
          handleImportedData(arr, file.name);
        } catch {
          showToast('Tệp JSON không đúng định dạng.', 'error');
        }
      } else {
        handleImportedData(parseCSV(txt), file.name);
      }
    };
    reader.readAsText(file);
  }

  // Server-side AI SKU discovery
  async function fetchAiSkusFromServer(prompt?: string, focus?: string): Promise<number> {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
        tag: 'AI LIVE',
        name: String(it.name),
        category:
          CATEGORIES.find((c) => c.id === String(it.category))?.id || 'Đồ gia dụng & Lưu trữ',
        price: p,
        priceRange: '$' + p.toFixed(2),
        cogs: Number(it.cogs) || Number((p * 0.23).toFixed(2)),
        weightKg: Number(it.weightKg) || 0.45,
        refPct: 14,
        fulfill: 5.5,
        adsPct: 16,
        competition: comp,
        trendYoY: Number(it.trendYoY) || 35,
        cvrEst: 3.5,
        returnEst: 4,
        ltvMult: 1.8,
        platforms: ['TikTok Shop', 'Amazon', 'Shopify'],
        source: 'AI Server Sync (Gemini)',
        peakQuarters: ['Q1', 'Q2', 'Q3', 'Q4'],
        peakMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        demandByQ: { Q1: 92, Q2: 91, Q3: 90, Q4: 94 },
        keywords: [String(it.name).toLowerCase()],
        evidence: String(it.evidence || 'Cập nhật mới từ AI Research phía máy chủ.'),
        angle: String(it.angle || 'Bán combo $49.99–$99.99 & UGC hook 2 giây.'),
        barrier: String(it.barrier || 'Kiểm tra kỹ nhãn hiệu & review đối thủ.'),
      });
    });

    if (created.length > 0) {
      setCustomSkus((prev) => {
        const next = [...created, ...prev];
        try {
          localStorage.setItem('mmo_cmd_custom_skus_2026', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
    return created.length;
  }

  // Live Re-Analyze Pipeline
  async function handleRunReanalyze(mode: 'instant' | 'ai' | 'csv', focus: string) {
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
      logStep('Đang đồng bộ tỷ giá FX mới nhất từ Internet (/api/fx?refresh=1)...', 25);
      const latestLive = await syncFreshFxRates();
      await sleep(200);

      let aiAdded = 0;
      if (mode === 'ai') {
        logStep('Đang gọi AI Engine phía máy chủ lấy SKU mới (<1.5kg, phi thương hiệu)...', 55);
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

      logStep('Đang cập nhật 5 Khối lĩnh vực, Opportunity Matrix & Sensitivity P&L...', 85);
      await sleep(180);

      const avgM = filteredSkus.length
        ? (
            filteredSkus.reduce(
              (a, s) => a + getEffectiveSkuMetrics(s, region, activeTier).marginPct,
              0
            ) / filteredSkus.length
          ).toFixed(1)
        : '0.0';

      logStep('Hoàn tất phân tích lại & đồng bộ toàn bộ Dashboard!', 100);
      recordAnalysisRun(
        mode === 'ai'
          ? `Phân tích lại + AI Sync (${region})`
          : `Phân tích lại & FX Sync (${region})`,
        `${filteredSkus.length + aiAdded} SKU khớp · Biên ròng TB ${avgM}% · ${priceTiers.length} mức giá · FX ${latestLive ? 'Live' : 'Chuẩn'}${aiAdded ? ` · +${aiAdded} SKU AI` : ''}`
      );

      await sleep(300);
      setReanalyzeOpen(false);
      showToast(
        `Phân tích lại thành công! (${filteredSkus.length + aiAdded} SKU · Biên ròng TB ${avgM}% · FX ${latestLive ? 'Live' : 'Tham chiếu'})`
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
      ? filteredSkus.reduce((a, s) => a + getEffectiveSkuMetrics(s, region, activeTier).price, 0) /
        filteredSkus.length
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
    const lowCompCount = filteredSkus.filter((s) => s.competition === 'Thấp').length;
    const avgTrend = filteredSkus.length
      ? Math.round(filteredSkus.reduce((a, s) => a + (s.trendYoY || 20), 0) / filteredSkus.length)
      : 0;
    const avgLtvMult = filteredSkus.length
      ? filteredSkus.reduce((a, s) => a + (s.ltvMult || 1.5), 0) / filteredSkus.length
      : 0;

    if (role === 'ads') {
      return [
        { label: 'TikTok Shop Native CVR', val: '4.20%', sub: 'Gấp 2.3x off-platform (1.8%) · DPA 4.8x ROAS', tone: 'text-teal-700' },
        { label: 'Meta Ads ROAS / CPM', val: '1.88x · $15.06', sub: 'CPA trung vị $26–$38.99 (Triple Whale 2026)', tone: 'text-indigo-700' },
        { label: 'Lãi ròng TB ở tệp giá', val: `$${avgProfit.toFixed(2)}/đơn`, sub: `Giá bán TB $${avgPrice.toFixed(2)} · Biên ${avgMargin.toFixed(1)}%`, tone: avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700' },
        { label: 'Cảnh báo IVT & SMS', val: '8.44% IVT', sub: 'Tối ưu Purchase · SMS thu hồi giỏ 24.6–39.4%', tone: 'text-rose-700' },
      ];
    }
    if (role === 'research') {
      return [
        { label: 'SKU khớp bộ lọc', val: `${filteredSkus.length} / ${totalSkus}`, sub: `15 ngành phi thương hiệu · ${customSkus.length} SKU nạp thêm`, tone: 'text-slate-900' },
        { label: 'Ngách xanh (Cạnh tranh Thấp)', val: `${lowCompCount} SKU`, sub: 'Ưu tiên test nhanh trước khi thị trường bão hòa', tone: 'text-teal-700' },
        { label: 'Tốc độ tăng trưởng TB', val: `+${avgTrend}% YoY`, sub: 'Dẫn đầu: Athleisure POD, Matcha/Coffee, TPCN', tone: 'text-indigo-700' },
        { label: 'Giá bán / Biên ròng TB', val: `$${avgPrice.toFixed(2)}`, sub: `Biên ròng ${avgMargin.toFixed(1)}% ($${avgProfit.toFixed(2)}/đơn) tại ${region}`, tone: 'text-emerald-700' },
      ];
    }
    if (role === 'da') {
      return [
        { label: 'Hệ số Tái mua (LTV Mult)', val: `${avgLtvMult.toFixed(2)}x`, sub: 'Mục tiêu DTC chuẩn: LTV:CAC ≥ 3.0 : 1', tone: 'text-teal-700' },
        { label: 'Biên lãi ròng TB bộ lọc', val: `${avgMargin.toFixed(1)}%`, sub: `Lãi $${avgProfit.toFixed(2)}/đơn sau Thuế ${reg.defaultDuty}% & Ads`, tone: avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700' },
        { label: 'Khoảng cách Mobile vs Desktop', val: '84.4% Traffic', sub: 'Mobile CVR 1.8–2.87% vs Desktop 3.2–4.51%', tone: 'text-indigo-700' },
        { label: 'Dữ liệu thực tế đã nạp', val: `${customSkus.length} SKU`, sub: importedAdsSummary ? `Ads: ${importedAdsSummary.rows} camp (ROAS ${importedAdsSummary.roas.toFixed(2)}x)` : 'Sẵn sàng nạp CSV Kalodata / Ads', tone: 'text-slate-900' },
      ];
    }
    if (role === 'ba') {
      return [
        { label: 'Rào cản Thuế / Hải quan', val: reg.taxVal, sub: reg.taxSub, tone: 'text-amber-700' },
        { label: 'Biên ròng TB ở phân khúc', val: `${avgMargin.toFixed(1)}%`, sub: `AOV $${avgPrice.toFixed(2)} · Lãi $${avgProfit.toFixed(2)}/đơn`, tone: avgMargin >= 15 ? 'text-teal-700' : 'text-rose-700' },
        { label: 'Thang giá cấu hình', val: `${priceTiers.length} phân khúc`, sub: `Từ $${Number(priceTiers[0]?.price || 19.99).toFixed(2)} đến $${Number(priceTiers[priceTiers.length - 1]?.price || 149.99).toFixed(2)}+`, tone: 'text-indigo-700' },
        { label: 'Quỹ dự phòng Hoàn hàng', val: '5% – 10%', sub: 'Tỷ lệ hoàn TB ngành 19.3% · Cần trừ vào CPA', tone: 'text-rose-700' },
      ];
    }
    if (role === 'ops') {
      const doneTasks = Object.values(checkedTasks).filter(Boolean).length;
      return [
        { label: 'Phí Fulfillment rẻ nhất Mỹ', val: 'Walmart WFS', sub: '$3.45+ ($0.75/cu ft) · Tổng chi phí 8%–18%', tone: 'text-teal-700' },
        { label: `Yêu cầu Hải quan ${region}`, val: reg.taxVal, sub: reg.taxSub, tone: 'text-amber-700' },
        { label: 'Tiêu chuẩn Trọng lượng', val: '100% <1.5 kg', sub: 'Không điện tử/pin · Tối ưu cước air DDP & 3PL', tone: 'text-emerald-700' },
        { label: 'Tiến độ Launch 4 Tuần', val: `${doneTasks} / 12`, sub: 'Theo dõi đồng bộ trong tab Vận hành & RACI', tone: 'text-indigo-700' },
      ];
    }
    return [
      {
        label: timeMode === 'month' ? `${reg.name} · T${month}/2026 (${activeQ})` : macro.label,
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
      { label: 'Rào cản Thuế / Hải quan', val: reg.taxVal, sub: reg.taxSub, tone: 'text-amber-700' },
      {
        label: activeTier
          ? `Lãi ròng ở tệp $${Number(activeTier.price).toFixed(2)}`
          : 'Biên lãi ròng TB dự kiến',
        val: `${avgMargin.toFixed(1)}% ($${avgProfit.toFixed(2)})`,
        sub: `Giá bán TB $${avgPrice.toFixed(2)} sau Thuế ${reg.defaultDuty}% & Ads`,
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
      (v) => v.name.toLowerCase().includes(q) || v.note.toLowerCase().includes(q)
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
  const hasDeepDive = Boolean(search.trim() || category !== 'all' || vertical !== 'all');
  const deepDiveStats = useMemo(() => {
    if (!hasDeepDive || filteredSkus.length === 0) return null;
    const avgScore = Math.round(
      filteredSkus.reduce((a, x) => a + getSkuScore(x, region, timeMode, quarter, month), 0) /
        filteredSkus.length
    );
    const avgTrend = Math.round(
      filteredSkus.reduce((a, x) => a + (x.trendYoY || 20), 0) / filteredSkus.length
    );
    const avgMargin =
      filteredSkus.reduce(
        (a, x) => a + getEffectiveSkuMetrics(x, region, activeTier).marginPct,
        0
      ) / filteredSkus.length;
    const avgLtv =
      filteredSkus.reduce((a, x) => a + (x.ltvMult || 1.5), 0) / filteredSkus.length;
    const avgWeight =
      filteredSkus.reduce((a, x) => a + (x.weightKg || 0.5), 0) / filteredSkus.length;
    const lowCompPct = Math.round(
      (filteredSkus.filter((x) => x.competition === 'Thấp').length / filteredSkus.length) * 100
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
    { id: 'overview', label: 'Tổng quan', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
    { id: 'marketing', label: 'Ads & MER', icon: <Megaphone className="w-3.5 h-3.5" /> },
    {
      id: 'skus',
      label: `Kho SKU (${filteredSkus.length})`,
      icon: <PackageSearch className="w-3.5 h-3.5" />,
    },
    { id: 'analytics', label: 'DA / BA Lab', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'forecast', label: 'P&L 12 Tháng', icon: <LineChart className="w-3.5 h-3.5" /> },
    { id: 'supply', label: '3PL & Rủi ro', icon: <Truck className="w-3.5 h-3.5" /> },
    { id: 'tax', label: 'Thuế & FX', icon: <Globe2 className="w-3.5 h-3.5" /> },
    { id: 'playbook', label: 'Vận hành', icon: <ListChecks className="w-3.5 h-3.5" /> },
    { id: 'sync', label: 'Data & AI', icon: <DatabaseZap className="w-3.5 h-3.5" /> },
  ];

  return (
    <>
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Radar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight truncate">
                  NexusCommerce 2026
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200/80 mono">
                  ENTERPRISE
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <ShieldCheck className="w-3 h-3" /> Non-Brand · &lt;1.5kg
                </span>
                <span className="hidden xl:inline text-slate-300">·</span>
                <span className="hidden xl:inline-flex items-center gap-1 mono text-[10px] text-slate-500">
                  <Clock className="w-3 h-3 text-teal-600" /> {lastAnalyzed}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              title="Cài đặt Hệ thống, Giao diện, AI Engine & Đồng bộ FX"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cài đặt</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  aiConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </button>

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
                          onChange={(val) => handleChangeRegion(val as RegionCode)}
                          layoutId="filter-region"
                          options={REGION_BUTTONS.map((r) => ({ value: r.code, label: r.label }))}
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
                          options={CATEGORIES.map((c) => ({ value: c.id, label: c.name }))}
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
                              onChange={(val) => setQuarter(val as QuarterCode)}
                              ariaLabel="Chọn quý"
                              options={QUARTER_OPTIONS.map((q) => ({ value: q.value, label: q.label }))}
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
                          <span>Chỉ hiện SKU đã lưu ({savedSkuIds.length})</span>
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
              <RefreshCw className={`w-3.5 h-3.5 ${reanalyzeRunning ? 'spin-icon' : ''}`} />
              <span>Phân tích lại</span>
              <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-emerald-400" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs Strip */}
        <div className="border-t border-slate-100 bg-white/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5">
            <nav
              className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar py-0.5"
              aria-label="Điều hướng phân hệ"
            >
              {navTabs.map((item) => {
                const isActive = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSwitchTab(item.id)}
                    className={`relative shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                      isActive
                        ? 'font-semibold text-teal-900'
                        : 'font-medium text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="active-nav-tab"
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-teal-50 border border-teal-200/90 -z-10"
                      />
                    )}
                    {item.icon} {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 pb-20">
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

        {/* Executive Context & Price Tier Banner */}
        <section className="mb-4 bg-slate-900 bg-exec-grid text-white rounded-2xl p-4 shadow-md border border-slate-800 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-400/30 mono">
                  {roleObj.badge}
                </span>
                <span className="text-[11px] text-slate-300 mono">
                  FX{fxIsLive ? ' Live' : ''}: 1 USD = {fxRates.EUR.toFixed(2)} EUR ·{' '}
                  {fxRates.GBP.toFixed(2)} GBP · {Math.round(fxRates.VND).toLocaleString()}₫
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-white leading-snug">
                {roleObj.headline}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <CustomSelect
                value={region}
                variant="dark"
                size="sm"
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
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition whitespace-nowrap cursor-pointer"
                title="In hoặc lưu PDF báo cáo điều hành"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Xuất PDF</span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchTab(roleObj.actionTab)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-teal-400 hover:bg-teal-300 text-slate-950 transition shadow-sm whitespace-nowrap cursor-pointer"
              >
                {roleObj.actionLabel}
              </button>
            </div>
          </div>

          {/* Customer Segment Price Tier Switcher Bar */}
          <div className="pt-2.5 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[10px] font-semibold text-teal-300 uppercase tracking-wide shrink-0 mono mr-1">
              Phân khúc giá:
            </span>
            <button
              type="button"
              onClick={() => setActiveTierId('native')}
              title="Dùng giá bán lẻ gốc của từng SKU"
              className={`shrink-0 px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer ${
                activeTierId === 'native'
                  ? 'bg-teal-400 text-slate-950 border-teal-300 font-bold'
                  : 'bg-white/10 text-slate-200 border-white/10 hover:bg-white/20 font-medium'
              }`}
            >
              Giá gốc
            </button>
            {priceTiers.map((t, i) => {
              const active = activeTierId === t.id;
              const suffix = i === priceTiers.length - 1 && Number(t.price) >= 149 ? '+' : '';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTierId(t.id)}
                  title={`${t.label} (COGS ${t.cogsPct}%, Ship $${t.fulfill}, Ads ${t.adsPct}%)`}
                  className={`shrink-0 px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer ${
                    active
                      ? 'bg-teal-400 text-slate-950 border-teal-300 font-bold'
                      : 'bg-white/10 text-slate-200 border-white/10 hover:bg-white/20 font-medium'
                  }`}
                >
                  <span className="mono font-bold">
                    ${Number(t.price).toFixed(2)}
                    {suffix}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Smart Spotlight Search + 360° Deep-Dive Intelligence Card */}
        <section className="mb-4 space-y-2.5" aria-label="Tìm kiếm toàn diện theo ngành hàng, ngách hoặc sản phẩm">
          <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 shadow-xs">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <CustomSelect
                value={searchScope}
                variant="subtle"
                icon={<Compass className="w-4 h-4 text-teal-700 shrink-0" />}
                ariaLabel="Phạm vi tìm kiếm"
                onChange={(val) => setSearchScope(val as SearchScope)}
                options={[
                  { value: 'all', label: 'Tất cả (Ngành / Ngách / SP)' },
                  { value: 'category', label: 'Theo Ngành hàng (15)' },
                  { value: 'niche', label: 'Theo Ngách & Từ khóa' },
                  { value: 'product', label: 'Theo Tên Sản phẩm (SKU)' },
                ]}
              />

              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  placeholder="Gõ phím / để tìm nhanh Ngành hàng, Ngách hoặc Sản phẩm (VD: Thú cưng, Matcha, Cà phê, Pilates, Wall Art...)"
                  className="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-teal-600 rounded-xl pl-9 pr-20 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20 transition"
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
                        Không thấy gợi ý sẵn cho &quot;<strong>{search}</strong>&quot;. Bấm &quot;Phân tích lại&quot; để tìm sâu bằng AI.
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
                                <span className="text-[10px] text-teal-700 mono">Khối ngành</span>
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
                                <span className="text-[10px] text-indigo-700 mono">Ngành hàng</span>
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

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                <span className="text-[11px] text-slate-400 hidden xl:inline">Gợi ý:</span>
                {[
                  { q: 'Thú cưng', label: 'Thú cưng' },
                  { q: 'Cà phê', label: 'Cà phê & Matcha' },
                  { q: 'Pilates', label: 'Pilates / POD' },
                  { q: 'Wall Art', label: 'Wall Art' },
                ].map((chip) => (
                  <button
                    key={chip.q}
                    type="button"
                    onClick={() => {
                      setSearch(chip.q);
                      setSearchScope('all');
                      setCategory('all');
                      setVertical('all');
                      setDropdownOpen(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-slate-700 transition whitespace-nowrap cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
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
                      {deepDiveStats ? deepDiveStats.catsMatchedCount : 0} ngành hàng · Khu vực{' '}
                      {reg.name}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                    {deepDiveTitle}
                  </h3>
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
                  Không tìm thấy SKU nào khớp &quot;{search}&quot;. Hãy thử từ khóa rộng hơn (VD:
                  &quot;Thú cưng&quot;, &quot;Cà phê&quot;, &quot;Pilates&quot;, &quot;Gia dụng&quot;) hoặc bấm
                  &quot;Phân tích lại ngách này&quot; để nhờ AI quét thêm dữ liệu mới.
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
                        Biên lãi ròng TB
                      </div>
                      <div
                        className={`text-base font-extrabold mono mt-0.5 ${
                          deepDiveStats.avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700'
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
                        {deepDiveStats.avgLtv.toFixed(1)}x · {deepDiveStats.avgWeight.toFixed(2)}kg
                      </div>
                    </div>
                  </div>

                  {/* Price-tier margin strip */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5">
                    <div className="text-[11px] font-bold text-slate-700 uppercase mono mb-2">
                      Hiệu quả Lãi ròng dự kiến theo từng Mức giá Tệp Khách hàng:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                      {priceTiers.map((t) => {
                        const m = getEffectiveSkuMetrics(deepDiveStats.repSku, region, t);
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
                            <div className="text-[10px] text-slate-500 truncate">{t.label}</div>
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

        {/* Dynamic 4-Card KPI Strip */}
        <section
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4"
          aria-label="Chỉ số KPI trọng tâm"
        >
          {kpiCards.map((c, idx) => (
            <motion.div
              key={c.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
              className="enterprise-card rounded-2xl p-4"
            >
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide truncate">
                {c.label}
              </div>
              <div className={`text-lg sm:text-xl font-extrabold ${c.tone} mt-1 mono leading-tight`}>
                {c.val}
              </div>
              <div className="text-xs text-slate-600 mt-1 line-clamp-2">{c.sub}</div>
            </motion.div>
          ))}
        </section>

        {/* Active Tab View with Smooth Motion Transition */}
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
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

        {tab === 'marketing' && <MarketingTab importedAdsSummary={importedAdsSummary} />}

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
                if (prev.includes(idStr)) return prev.filter((x) => x !== idStr);
                if (prev.length >= 3) {
                  showToast('Chỉ chọn tối đa 3 SKU để so sánh cùng lúc.', 'error');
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
                try {
                  localStorage.setItem('mmo_cmd_watchlist_2026', JSON.stringify(next));
                } catch {
                  // ignore
                }
                return next;
              });
            }}
            onOpenCalcModal={(sku) => setCalcSku(sku)}
            onExportFilteredCsv={() => {
              downloadTextFile(
                `mmo-skus-${region.toLowerCase()}-filtered.csv`,
                skusToCSV(filteredSkus, region, timeMode, quarter, month, activeTier)
              );
              showToast(`Đã xuất ${filteredSkus.length} SKU đang lọc ra tệp CSV!`);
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
          <SupplyChainTab
            region={region}
            fxRates={fxRates}
          />
        )}

        {tab === 'tax' && (
          <TaxTab fxRates={fxRates} fxIsLive={fxIsLive} fxUpdatedAt={fxUpdatedAt} />
        )}

        {tab === 'playbook' && (
          <PlaybookTab
            checkedTasks={checkedTasks}
            onToggleTask={(taskId) => {
              setCheckedTasks((prev) => {
                const next = { ...prev, [taskId]: !prev[taskId] };
                try {
                  localStorage.setItem('mmo_cmd_checklist_2026', JSON.stringify(next));
                } catch {
                  // ignore
                }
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
            onClearImported={() => {
              setCustomSkus([]);
              setImportedAdsSummary(null);
              try {
                localStorage.removeItem('mmo_cmd_custom_skus_2026');
                localStorage.removeItem('mmo_cmd_ads_2026');
              } catch {
                // ignore
              }
              showToast('Đã xóa dữ liệu Import, quay về 45 SKU chuẩn.');
            }}
            onRunAiFetchSkus={async (prompt) => {
              const added = await fetchAiSkusFromServer(prompt);
              if (added > 0) {
                recordAnalysisRun('AI Server Research (Gemini)', `Bổ sung ${added} SKU phi thương hiệu mới.`);
                showToast(`AI đã bổ sung ${added} SKU mới vào bảng điều khiển!`);
                return `Đã thêm ${added} SKU mới từ AI vào Kho SKU!`;
              }
              return 'AI không trả về SKU mới phù hợp.';
            }}
            onClearHistory={() => {
              setAnalysisHistory([]);
              try {
                localStorage.removeItem('mmo_cmd_history_2026');
              } catch {
                // ignore
              }
              showToast('Đã xóa lịch sử phiên phân tích.');
            }}
            onExportJson={() => {
              downloadTextFile(
                'mmo-command-center-2026-backup.json',
                JSON.stringify(
                  {
                    exportedAt: new Date().toISOString(),
                    region,
                    priceTiers,
                    fxRates,
                    skus: allSkus,
                    adsSummary: importedAdsSummary,
                    analysisHistory,
                  },
                  null,
                  2
                )
              );
              showToast('Đã tải xuống tệp sao lưu JSON!');
            }}
            onExportAllCsv={() => {
              downloadTextFile(
                'mmo-skus-all-2026.csv',
                skusToCSV(allSkus, region, timeMode, quarter, month, activeTier)
              );
              showToast(`Đã xuất toàn bộ ${allSkus.length} SKU ra tệp CSV!`);
            }}
          />
        )}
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
            Đã chọn <strong className="text-teal-400 mono">{selectedCompareIds.length}</strong>/3 SKU để so sánh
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
          const next = priceTiers.map((t, i) => (i === idx ? { ...t, [field]: val } : t));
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
          showToast(`Đã thêm mức giá mới $${tier.price.toFixed(2)} (${tier.label})!`);
        }}
        onResetTiers={() => {
          persistTiers(DEFAULT_PRICE_TIERS);
          setActiveTierId('native');
          showToast('Đã khôi phục 6 mức giá mặc định ($19.99 → $149.99+).');
        }}
        onSaveAndClose={() => {
          persistTiers(priceTiers);
          setTierModalOpen(false);
          showToast(`Đã áp dụng ${priceTiers.length} mức giá phân khúc khách hàng trên toàn Dashboard!`);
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
        fxIsLive={fxIsLive}
        fxUpdatedAt={fxUpdatedAt}
        onChangeTheme={handleChangeTheme}
        onSyncFxNow={async () => {
          const ok = await syncFreshFxRates();
          showToast(
            ok
              ? 'Đã cập nhật tỷ giá Live mới nhất từ Internet!'
              : 'Không kết nối được nguồn tỷ giá, đang dùng tỷ giá tham chiếu.',
            ok ? 'success' : 'error'
          );
        }}
        onClose={() => setSettingsModalOpen(false)}
      />
    </>
  );
}
