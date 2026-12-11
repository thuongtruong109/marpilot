import { getEffectiveSkuMetrics, MARKET_PROFILES } from '@/lib/calculations';
import { REGION_INFO } from '@/lib/market-data';
import type {
  ImportedAdsSummary,
  PriceTier,
  QuarterCode,
  RegionCode,
  RoleId,
  SkuItem,
  TimeMode,
} from '@/types/mmo';

export interface RoleKpiCard {
  label: string;
  val: string;
  sub: string;
  tone: string;
}

export interface BuildRoleKpisInput {
  datasetScopedSkus: SkuItem[];
  filteredSkus: SkuItem[];
  region: RegionCode;
  activeTier: PriceTier | null;
  role: RoleId;
  customSkusCount: number;
  actualCount: number;
  importedAdsSummary: ImportedAdsSummary | null;
  priceTiers: PriceTier[];
  checkedTasks: Record<string, boolean>;
  timeMode: TimeMode;
  month: number;
  activeQ: 'all' | QuarterCode;
}

export function buildRoleKpis(input: BuildRoleKpisInput): RoleKpiCard[] {
  const {
    datasetScopedSkus,
    filteredSkus,
    region,
    activeTier,
    role,
    customSkusCount,
    actualCount,
    importedAdsSummary,
    priceTiers,
    checkedTasks,
    timeMode,
    month,
    activeQ,
  } = input;

  const reg = REGION_INFO[region];
  const macro = reg.macro[activeQ] || reg.macro.all;
  const totalSkus = datasetScopedSkus.length;

  // Compute effective SKU metrics in a single pass (instead of 3 separate loops)
  let sumPrice = 0;
  let sumMargin = 0;
  let sumProfit = 0;
  let lowCompCount = 0;
  let sumTrend = 0;
  let sumLtvMult = 0;

  for (const s of filteredSkus) {
    const m = getEffectiveSkuMetrics(s, region, activeTier);
    sumPrice += m.price;
    sumMargin += m.marginPct;
    sumProfit += m.profit;
    if (s.competition === 'Thấp') lowCompCount += 1;
    sumTrend += s.trendYoY ?? 0;
    sumLtvMult += s.ltvMult || 1.5;
  }

  const count = filteredSkus.length;
  const avgPrice = count ? sumPrice / count : 0;
  const avgMargin = count ? sumMargin / count : 0;
  const avgProfit = count ? sumProfit / count : 0;
  const avgTrend = count ? Math.round(sumTrend / count) : 0;
  const avgLtvMult = count ? sumLtvMult / count : 0;
  const profile = MARKET_PROFILES[region];
  const dutySuffix =
    profile.vatGstPct > 0 ? ` + VAT/GST ${profile.vatGstPct}%` : '';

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
        val: `${count} / ${totalSkus}`,
        sub: `15 ngành phi thương hiệu · ${customSkusCount} SKU nạp thêm`,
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
        sub: `Lãi $${avgProfit.toFixed(2)}/đơn tại ${region} (thuế NK giả định ${profile.defaultDutyPct}%${dutySuffix})`,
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
        val: `${actualCount} SKU`,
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
      val: `${count} / ${totalSkus} SKU`,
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
      sub: `Giá bán TB $${avgPrice.toFixed(2)} tại ${region} · Thuế NK giả định ${profile.defaultDutyPct}%${dutySuffix}`,
      tone: avgMargin >= 15 ? 'text-emerald-700' : 'text-amber-700',
    },
  ];
}
