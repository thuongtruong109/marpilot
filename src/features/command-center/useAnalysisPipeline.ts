'use client';

import { useRef, useState } from 'react';
import { fetchAi } from '@/hooks/useAiConnection';
import { mergeProducts, isSkuArray } from '@/lib/data-import';
import { readWorkspace } from '@/lib/workspace-db';
import {
  filterAndSortSkus,
  getEffectiveSkuMetrics,
} from '@/lib/calculations';
import {
  filterSkusByDatasetMode,
  type DatasetMode,
} from '@/domain/products/scoring';
import { BASE_SKUS, CATEGORIES } from '@/lib/market-data';
import type {
  CompetitionLevel,
  PriceTier,
  QuarterCode,
  RegionCode,
  SearchScope,
  SkuItem,
  SortOption,
  TimeMode,
} from '@/types/mmo';

export interface PinnedAnalysisContext {
  region: RegionCode;
  datasetMode: DatasetMode;
  timeMode: TimeMode;
  quarter: QuarterCode;
  month: number;
  vertical: string;
  category: string;
  platform: string;
  competition: string;
  search: string;
  searchScope: SearchScope;
  watchlistOnly: boolean;
  savedSkuIds: string[];
  sort: SortOption;
  activeTier: PriceTier | null;
  priceTiersCount: number;
  allSkusCount: number;
}

interface UseAnalysisPipelineOptions {
  getContext: () => PinnedAnalysisContext;
  syncFreshFxRates: (signal?: AbortSignal) => Promise<boolean>;
  setCustomSkus: (
    updater: SkuItem[] | ((prev: SkuItem[]) => SkuItem[])
  ) => Promise<boolean>;
  onApplyFocusSearch: (focus: string) => void;
  onTriggerCsvUpload: () => void;
  recordAnalysisRun: (title: string, summary: string) => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function useAnalysisPipeline({
  getContext,
  syncFreshFxRates,
  setCustomSkus,
  onApplyFocusSearch,
  onTriggerCsvUpload,
  recordAnalysisRun,
  showToast,
}: UseAnalysisPipelineOptions) {
  const [open, setOpen] = useState(false);
  const [initialFocus, setInitialFocus] = useState('');
  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [stepLabel, setStepLabel] = useState('Sẵn sàng thực thi pipeline...');
  const [logs, setLogs] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  function openModal(focus = '') {
    setInitialFocus(focus);
    if (!running) {
      setLogs([]);
      setProgressPct(0);
      setStepLabel('Sẵn sàng thực thi pipeline...');
    }
    setOpen(true);
  }

  function cancelReanalyze() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }

  async function fetchAiSkusFromServer(
    region: RegionCode,
    prompt?: string,
    focus?: string,
    externalSignal?: AbortSignal
  ): Promise<number> {
    const timeoutSignal = AbortSignal.timeout(45000);
    const signal = externalSignal
      ? AbortSignal.any([externalSignal, timeoutSignal])
      : timeoutSignal;

    const res = await fetchAi({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        action: 'fetch_skus',
        region,
        prompt,
        focus,
      }),
    });
    const data = (await res.json()) as {
      error?: string;
      items?: Record<string, unknown>[];
    };
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    const items = Array.isArray(data.items) ? data.items : [];
    const created: SkuItem[] = [];
    const collectedAt = new Date().toISOString();

    items.forEach((it, idx) => {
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
          source: 'AI Engine · giả thuyết chưa đối chiếu',
          collectedAt,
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
        source: 'AI Engine · ý tưởng chưa kiểm chứng',
        peakQuarters: ['Q1', 'Q2', 'Q3', 'Q4'],
        peakMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        demandByQ: { Q1: 50, Q2: 50, Q3: 50, Q4: 50 },
        keywords: [String(it.name).toLowerCase()],
        evidence: String(
          it.evidence || 'Giả thuyết nghiên cứu mới từ AI phía máy chủ.'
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
    ) {
      throw new Error('Không lưu được ý tưởng AI; danh mục cũ vẫn được giữ.');
    }
    return created.length;
  }

  async function runReanalyze(
    mode: 'instant' | 'ai' | 'csv',
    focus: string
  ) {
    if (running) return; // Deduplicate concurrent clicks
    if (mode === 'csv') {
      setOpen(false);
      onTriggerCsvUpload();
      return;
    }

    // Pin exact filter context snapshot at start (AUD-22)
    const pinned = getContext();
    const controller = new AbortController();
    abortRef.current = controller;
    const jobStart = performance.now();

    setRunning(true);
    setLogs([
      `[0%] Ghim ngữ cảnh phiên: thị trường ${pinned.region} · chế độ ${pinned.datasetMode} · ${pinned.priceTiersCount} phân khúc giá.`,
    ]);

    const logStep = (msg: string, pct: number, stepMs?: number) => {
      setStepLabel(msg);
      setProgressPct(pct);
      const timing =
        stepMs !== undefined ? ` (${Math.max(1, Math.round(stepMs))}ms)` : '';
      setLogs((prev) => [...prev, `[${pct}%] ${msg}${timing}`]);
    };

    try {
      const fxStart = performance.now();
      setStepLabel('Đang đồng bộ tỷ giá FX từ /api/fx?refresh=1...');
      setProgressPct(25);
      const latestLive = await syncFreshFxRates(controller.signal);
      if (controller.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      logStep(
        `Đồng bộ tỷ giá FX (${latestLive ? 'Trực tuyến' : 'Tham chiếu dự phòng'}) hoàn tất`,
        35,
        performance.now() - fxStart
      );

      let aiAdded = 0;
      const computeStart = performance.now();
      if (mode === 'ai') {
        setStepLabel(
          `Đang gọi AI Engine phía máy chủ tạo giả thuyết SKU cho ${pinned.region}...`
        );
        setProgressPct(60);
        aiAdded = await fetchAiSkusFromServer(
          pinned.region,
          undefined,
          focus,
          controller.signal
        );
        if (controller.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        logStep(
          `AI Engine trả về ${aiAdded} giả thuyết SKU mới (gắn nhãn Estimated)`,
          75,
          performance.now() - computeStart
        );
      } else {
        if (focus.trim()) {
          onApplyFocusSearch(focus.trim());
        }
        logStep(
          `Chuẩn bị tái chấm điểm ${pinned.allSkusCount} SKU theo công thức Canonical v2.0`,
          65,
          performance.now() - computeStart
        );
      }

      const evalStart = performance.now();
      const committedCustom = await readWorkspace<SkuItem[]>(
        'mmo_cmd_custom_skus_2026',
        [],
        isSkuArray
      );
      if (controller.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const modeFiltered = filterSkusByDatasetMode(
        [...committedCustom, ...BASE_SKUS],
        pinned.datasetMode
      );
      const matched = filterAndSortSkus({
        allSkus: modeFiltered,
        region: pinned.region,
        timeMode: pinned.timeMode,
        quarter: pinned.quarter,
        month: pinned.month,
        vertical: pinned.vertical,
        category: pinned.category,
        platform: pinned.platform,
        competition: pinned.competition,
        search: focus.trim() || pinned.search,
        searchScope: pinned.searchScope,
        watchlistOnly: pinned.watchlistOnly,
        savedSkuIds: pinned.savedSkuIds,
        sort: pinned.sort,
        activeTier: pinned.activeTier,
      });

      const avgM = matched.length
        ? (
            matched.reduce(
              (sum, sku) =>
                sum +
                getEffectiveSkuMetrics(sku, pinned.region, pinned.activeTier)
                  .marginPct,
              0
            ) / matched.length
          ).toFixed(1)
        : '0.0';

      const totalMs = Math.max(1, Math.round(performance.now() - jobStart));
      logStep(
        `Hoàn tất tính toán ${matched.length} SKU khớp · Tổng thời gian thực ${totalMs}ms`,
        100,
        performance.now() - evalStart
      );

      await recordAnalysisRun(
        mode === 'ai'
          ? `Phân tích lại + AI Sync (${pinned.region})`
          : `Phân tích lại & FX Sync (${pinned.region})`,
        `${matched.length} SKU khớp (mode=${pinned.datasetMode}) · Biên đóng góp TB ${avgM}% · ${pinned.priceTiersCount} mức giá · FX ${latestLive ? 'Live' : 'Tham chiếu'}${aiAdded ? ` · +${aiAdded} giả thuyết AI` : ''} · ${totalMs}ms`
      );

      setOpen(false);
      showToast(
        `Phân tích lại thành công trong ${totalMs}ms! (${matched.length} SKU · Biên đóng góp TB ${avgM}% · FX ${latestLive ? 'Live' : 'Tham chiếu'})`
      );
    } catch (err) {
      const isAborted =
        (err instanceof DOMException && err.name === 'AbortError') ||
        controller.signal.aborted;
      if (isAborted) {
        setStepLabel('Đã dừng tác vụ theo yêu cầu người dùng.');
        setLogs((prev) => [
          ...prev,
          '[Đã hủy] Phiên phân tích đã dừng an toàn; dữ liệu hiện tại được giữ nguyên.',
        ]);
        showToast('Đã dừng phiên phân tích lại.', 'error');
      } else {
        const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
        logStep('Lỗi: ' + msg, 100);
        showToast('Phân tích lại gặp lỗi: ' + msg, 'error');
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  }

  return {
    reanalyzeOpen: open,
    setReanalyzeOpen: setOpen,
    reanalyzeInitialFocus: initialFocus,
    reanalyzeRunning: running,
    reanalyzePct: progressPct,
    reanalyzeStepLabel: stepLabel,
    reanalyzeLogs: logs,
    openReanalyzeModal: openModal,
    cancelReanalyze,
    runReanalyze,
    fetchAiSkusFromServer,
  };
}
