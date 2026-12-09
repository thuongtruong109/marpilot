import type { RegionCode } from '@/types/mmo';
import { buildTwelveMonthForecast, type ForecastParams } from '@/lib/calculations';

export const TAX_RULESET_VERSION = '2026.12-customs-v1';

export interface ShipmentTaxInput {
  market: RegionCode;
  hsCode?: string;
  originCountry?: string;
  productCategory?: string;
  customsValueUsd: number;
  shippingUsd: number;
  incoterms?: 'DDP' | 'DAP' | 'EXW' | 'FOB';
  entityType?: 'llc_corp' | 'sole_prop' | 'non_resident';
  taxRegistration?: 'NONE' | 'IOSS' | 'UK_VAT' | 'CA_GST' | 'AU_GST' | 'US_NEXUS';
  effectiveDate?: string;
}

export interface ShipmentTaxEvaluation {
  determination: 'Estimate' | 'Unknown';
  missingInputs: string[];
  estimatedDutyPct: number | null;
  estimatedDutyUsd: number | null;
  estimatedImportIndirectTaxPct: number | null;
  estimatedImportIndirectTaxUsd: number | null;
  taxBaseDescription: string;
  complianceFlags: string[];
  officialSource: {
    authority: string;
    url: string;
  };
  rulesetVersion: string;
  disclaimer: string;
}

const AUTHORITY_MAP: Record<RegionCode, { authority: string; url: string; indirectTaxPct: number; regime: string }> = {
  US: {
    authority: 'U.S. Customs and Border Protection (HTS)',
    url: 'https://www.cbp.gov/trade/basic-import-export',
    indirectTaxPct: 0,
    regime: 'US HTS Duty + Section 301/IEEPA theo xuất xứ; Sales Tax tính riêng theo Economic Nexus từng bang.',
  },
  EU: {
    authority: 'European Commission TARIC & IOSS',
    url: 'https://taxation-customs.ec.europa.eu/',
    indirectTaxPct: 21,
    regime: 'EU TARIC Duty + Import VAT (19%–27% theo nước thành viên; tham chiếu TB 21%) + phụ phí hải quan hậu cải cách De Minimis.',
  },
  UK: {
    authority: 'GOV.UK Trade Tariff & HMRC',
    url: 'https://www.gov.uk/trade-tariff',
    indirectTaxPct: 20,
    regime: 'UK Global Tariff + UK VAT tiêu chuẩn 20% (thu tại điểm bán ≤ £135 hoặc tại khâu nhập khẩu > £135).',
  },
  CA: {
    authority: 'Canada Border Services Agency (CBSA)',
    url: 'https://www.cbsa-asfc.gc.ca/import/menu-eng.html',
    indirectTaxPct: 5,
    regime: 'CBSA MFN/CUSMA Tariff + Federal GST 5% (chưa gồm PST/HST tỉnh bang 0%–10%).',
  },
  AU: {
    authority: 'Australian Border Force (ABF) & ATO',
    url: 'https://www.abf.gov.au/importing-exporting-and-manufacturing/importing',
    indirectTaxPct: 10,
    regime: 'ABF Customs Tariff (thường 0%–5%) + Australian GST 10% trên hàng nhập khẩu giá trị thấp & lô thương mại.',
  },
};

export function evaluateShipmentTax(input: ShipmentTaxInput): ShipmentTaxEvaluation {
  const missingInputs: string[] = [];
  const hs = (input.hsCode ?? '').trim();
  const origin = (input.originCountry ?? '').trim().toUpperCase();
  const effectiveDate = (input.effectiveDate ?? '').trim();

  if (!hs || !/^\d{4,10}(?:\.\d{2})*$/.test(hs.replace(/\s+/g, ''))) {
    missingInputs.push('Mã HS / HTS (4–10 chữ số)');
  }
  if (!origin || origin.length < 2) {
    missingInputs.push('Nước xuất xứ (ISO Country)');
  }
  if (!effectiveDate) {
    missingInputs.push('Ngày hiệu lực lô hàng');
  }
  if (!(input.customsValueUsd > 0)) {
    missingInputs.push('Trị giá khai báo hải quan > 0 USD');
  }

  const authority = AUTHORITY_MAP[input.market];
  const flags: string[] = [];

  if (input.productCategory === 'Thực phẩm chức năng') {
    flags.push('Yêu cầu hồ sơ FDA Prior Notice / cGMP (US) hoặc Novel Food / Thực phẩm bổ sung (EU/UK).');
  } else if (input.productCategory === 'Mẹ & Bé') {
    flags.push('Yêu cầu chứng nhận an toàn trẻ em CPSIA / CPC / EN71 cho lô hàng.');
  }
  if (input.market === 'EU' && input.taxRegistration !== 'IOSS') {
    flags.push('Chưa khai báo mã IOSS: người nhận có thể bị thu VAT + phí làm thủ tục bưu chính khi giao hàng (DDU).');
  }
  if (input.incoterms === 'DAP' || input.incoterms === 'EXW') {
    flags.push(`Điều kiện ${input.incoterms}: rủi ro phát sinh phí thông quan tại đích làm tăng tỷ lệ từ chối nhận hàng.`);
  }

  if (missingInputs.length > 0) {
    return {
      determination: 'Unknown',
      missingInputs,
      estimatedDutyPct: null,
      estimatedDutyUsd: null,
      estimatedImportIndirectTaxPct: null,
      estimatedImportIndirectTaxUsd: null,
      taxBaseDescription: authority.regime,
      complianceFlags: flags,
      officialSource: { authority: authority.authority, url: authority.url },
      rulesetVersion: TAX_RULESET_VERSION,
      disclaimer:
        'UNKNOWN: Thiếu thông tin bắt buộc (mã HS, nước xuất xứ hoặc ngày hiệu lực). Hệ thống không suy đoán nghĩa vụ thuế pháp lý khi thiếu đầu vào.',
    };
  }

  // Heuristic scenario estimation strictly labeled as Estimate (never final legal determination)
  const cleanHs = hs.replace(/\D/g, '');
  const chapter = Number(cleanHs.slice(0, 2));
  let baseDutyPct = 6.5;
  if ([61, 62, 63, 64].includes(chapter)) baseDutyPct = 14.5; // textiles / apparel / footwear
  else if ([39, 42, 73].includes(chapter)) baseDutyPct = 8.0; // plastics / bags / steel housewares
  else if ([44, 48, 49].includes(chapter)) baseDutyPct = 3.5; // wood / paper / printed art
  else if ([95].includes(chapter)) baseDutyPct = 4.0; // toys / fitness

  if (input.market === 'US' && origin === 'CN') {
    baseDutyPct += 15;
    flags.push('Xuất xứ CN vào US: chịu thuế bổ sung Section 301 / IEEPA tùy phân nhóm HTS 8–10 số.');
  } else if (input.market === 'AU') {
    baseDutyPct = Math.min(baseDutyPct, 5);
  }

  const cifBase = Math.max(0, input.customsValueUsd) + (input.market === 'US' ? 0 : Math.max(0, input.shippingUsd));
  const dutyUsd = (cifBase * baseDutyPct) / 100;
  const indirectTaxBase = cifBase + dutyUsd + (input.market === 'US' ? 0 : 0);
  const indirectTaxUsd = (indirectTaxBase * authority.indirectTaxPct) / 100;

  return {
    determination: 'Estimate',
    missingInputs: [],
    estimatedDutyPct: Number(baseDutyPct.toFixed(2)),
    estimatedDutyUsd: Number(dutyUsd.toFixed(2)),
    estimatedImportIndirectTaxPct: authority.indirectTaxPct,
    estimatedImportIndirectTaxUsd: Number(indirectTaxUsd.toFixed(2)),
    taxBaseDescription: `${authority.regime} Cơ sở tính kịch bản: ${input.market === 'US' ? 'FOB Customs Value' : 'CIF (Customs Value + Freight)'}.`,
    complianceFlags: flags,
    officialSource: { authority: authority.authority, url: authority.url },
    rulesetVersion: TAX_RULESET_VERSION,
    disclaimer:
      'ESTIMATE: Ước tính kịch bản sơ bộ theo chương HS và xuất xứ để lập mô hình tài chính; không thay thế quyết định phân loại hải quan chính thức.',
  };
}

export interface ScenarioSummaryRow {
  id: 'stress' | 'conservative' | 'base' | 'optimistic';
  label: string;
  orders12m: number;
  revenue12m: number;
  operatingProfit12m: number;
  closingCashM12: number;
  minimumCash: number;
  additionalCapitalNeeded: number;
}

/** 4-case deterministic Scenario Matrix (Stress, Conservative, Base, Optimistic) per Audit §14.6 */
export function buildScenarioMatrix(base: ForecastParams): ScenarioSummaryRow[] {
  const cases: {
    id: ScenarioSummaryRow['id'];
    label: string;
    patch: Partial<ForecastParams>;
  }[] = [
    {
      id: 'stress',
      label: 'Stress Case (Sốc CPA + COGS + Hoàn trả)',
      patch: {
        startOrders: Math.round(base.startOrders * 0.7),
        monthlyGrowthPct: Math.max(-50, base.monthlyGrowthPct - 8),
        cogsPct: Math.min(95, base.cogsPct + 4),
        adsPct: Math.min(95, base.adsPct + 5),
        fulfillPerOrder: base.fulfillPerOrder * 1.15,
        returnPct: Math.min(50, base.returnPct + 3),
        reserveMonths: Math.min(12, (base.reserveMonths ?? 3) + 1),
      },
    },
    {
      id: 'conservative',
      label: 'Conservative (Thận trọng)',
      patch: {
        startOrders: Math.round(base.startOrders * 0.85),
        monthlyGrowthPct: Math.max(-50, base.monthlyGrowthPct - 4),
        adsPct: Math.min(95, base.adsPct + 2),
        returnPct: Math.min(50, base.returnPct + 1),
      },
    },
    {
      id: 'base',
      label: 'Base Case (Kịch bản cơ sở)',
      patch: {},
    },
    {
      id: 'optimistic',
      label: 'Optimistic (Tối ưu AOV & MOQ)',
      patch: {
        startOrders: Math.round(base.startOrders * 1.15),
        monthlyGrowthPct: Math.min(100, base.monthlyGrowthPct + 4),
        aov: base.aov * 1.08,
        cogsPct: Math.max(5, base.cogsPct - 2),
        adsPct: Math.max(5, base.adsPct - 2),
      },
    },
  ];

  return cases.map(({ id, label, patch }) => {
    const merged = { ...base, ...patch };
    const rows = buildTwelveMonthForecast(merged);
    const initialCash = merged.initialCash ?? 0;
    const minCash = Math.min(initialCash, ...rows.map((r) => r.closingCash));
    return {
      id,
      label,
      orders12m: rows.reduce((s, r) => s + r.orders, 0),
      revenue12m: rows.reduce((s, r) => s + r.grossRevenue, 0),
      operatingProfit12m: rows.reduce((s, r) => s + r.operatingProfit, 0),
      closingCashM12: rows.at(-1)?.closingCash ?? initialCash,
      minimumCash: minCash,
      additionalCapitalNeeded: Math.max(0, -minCash),
    };
  });
}
