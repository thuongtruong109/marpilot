'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { useState } from 'react';
import { useLocalWorkspace } from '@/hooks/useLocalWorkspace';
import { DEFAULT_MMO, isMmoSettings } from '@/lib/simulation-settings';
import { StorageStatus } from './StorageStatus';
import { affiliateEconomics } from '@/lib/finance';

export function MmoWorkspace() {
  const [settings, saveSettings, error, storage] = useLocalWorkspace(
    'marpilot_mmo_v1',
    DEFAULT_MMO,
    isMmoSettings
  );
  const {
    model,
    traffic,
    cpc,
    conversion,
    value,
    costPct,
    fixed,
    churn,
    customers,
    cac,
  } = settings;
  const setModel = (value: 'affiliate' | 'digital' | 'saas') =>
    saveSettings((previous) => ({ ...previous, model: value }));
  const setTraffic = (value: number) =>
    saveSettings((previous) => ({ ...previous, traffic: value }));
  const setCpc = (value: number) =>
    saveSettings((previous) => ({ ...previous, cpc: value }));
  const setConversion = (value: number) =>
    saveSettings((previous) => ({ ...previous, conversion: value }));
  const setValue = (value: number) =>
    saveSettings((previous) => ({ ...previous, value: value }));
  const setCostPct = (value: number) =>
    saveSettings((previous) => ({ ...previous, costPct: value }));
  const setFixed = (value: number) =>
    saveSettings((previous) => ({ ...previous, fixed: value }));
  const setChurn = (value: number) =>
    saveSettings((previous) => ({ ...previous, churn: value }));
  const setCustomers = (value: number) =>
    saveSettings((previous) => ({ ...previous, customers: value }));
  const setCac = (value: number) =>
    saveSettings((previous) => ({ ...previous, cac: value }));
  const affiliate = affiliateEconomics(traffic, cpc, conversion, value);
  const revenue = model === 'saas' ? customers * value : affiliate.revenue;
  const gross = model === 'affiliate' ? revenue : revenue * (1 - costPct / 100);
  const spend = model === 'saas' ? 0 : affiliate.cost;
  const profit = gross - spend - fixed;
  const ltv = churn > 0 ? (value * (1 - costPct / 100)) / (churn / 100) : null;
  const fields =
    model === 'saas'
      ? [
          {
            label: 'Khách trả phí hiện tại',
            value: customers,
            set: setCustomers,
            max: 1000000,
          },
          { label: 'ARPU / tháng USD', value, set: setValue, max: 1000000 },
          {
            label: 'Chi phí phục vụ % doanh thu',
            value: costPct,
            set: setCostPct,
            max: 100,
          },
          {
            label: 'Churn khách / tháng %',
            value: churn,
            set: setChurn,
            max: 100,
          },
          { label: 'CAC USD', value: cac, set: setCac, max: 1000000 },
          {
            label: 'Chi phí cố định / tháng USD',
            value: fixed,
            set: setFixed,
            max: 1000000,
          },
        ]
      : [
          {
            label: 'Lượt click / tháng',
            value: traffic,
            set: setTraffic,
            max: 100000000,
          },
          { label: 'CPC USD', value: cpc, set: setCpc, max: 10000 },
          {
            label: 'Tỷ lệ chuyển đổi %',
            value: conversion,
            set: setConversion,
            max: 100,
          },
          {
            label:
              model === 'affiliate'
                ? 'Hoa hồng / đơn USD'
                : 'Giá bán / đơn USD',
            value,
            set: setValue,
            max: 1000000,
          },
          ...(model !== 'affiliate'
            ? [
                {
                  label: 'Chi phí sản phẩm & phí %',
                  value: costPct,
                  set: setCostPct,
                  max: 100,
                },
              ]
            : []),
          {
            label: 'Chi phí cố định / tháng USD',
            value: fixed,
            set: setFixed,
            max: 1000000,
          },
        ];
  const money = (v: number) =>
    v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  return (
    <div className="space-y-5">
      <StorageStatus
        error={error}
        ready={storage.ready}
        saving={storage.saving}
        onRetry={storage.retry}
      />
      <div>
        <SectionTitle as="h2" icon="layers" className="text-xl font-bold">
          MMO Business Lab
        </SectionTitle>
        <p className="text-sm text-slate-600 mt-1">
          So sánh hiệu quả mô hình bằng giả định của bạn. Kết quả là mô phỏng,
          chưa tính thuế thu nhập và rủi ro nền tảng.
        </p>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        {[
          [
            'affiliate',
            'Affiliate Marketing',
            'EPC, chuyển đổi, hoa hồng & traffic trả phí.',
          ],
          [
            'digital',
            'Digital Product / POD',
            'Doanh thu, chi phí biến đổi & điểm hòa vốn.',
          ],
          [
            'saas',
            'SaaS / Subscription',
            'MRR, ARR, churn, LTV và thời gian hoàn CAC.',
          ],
        ].map(([id, name, description]) => (
          <button
            key={id}
            className={`text-left enterprise-card rounded-xl p-4 ${id === model ? 'ring-2 ring-teal-600' : ''}`}
            onClick={() => setModel(id as 'affiliate' | 'digital' | 'saas')}
          >
            <strong className="text-sm">{name}</strong>
            <p className="mt-1 text-xs text-slate-500">{description}</p>
          </button>
        ))}
      </div>
      <section className="enterprise-card rounded-2xl p-5">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {fields.map((f) => (
            <label key={f.label} className="workspace-label">
              {f.label}
              <input
                className="workspace-input w-full"
                type="number"
                min={0}
                max={f.max}
                step="any"
                value={f.value}
                onChange={(e) =>
                  f.set(
                    Math.min(f.max, Math.max(0, Number(e.target.value) || 0))
                  )
                }
              />
            </label>
          ))}
        </div>
      </section>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          [
            model === 'saas' ? 'MRR hiện tại' : 'Doanh thu / tháng',
            money(revenue),
          ],
          ['Đóng góp sau biến phí', money(gross)],
          ['Chi phí traffic / tháng', money(spend)],
          ['Kết quả sau chi phí cố định', money(profit)],
        ].map(([label, text]) => (
          <div key={label} className="enterprise-card rounded-xl p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-lg font-bold mono mt-2">{text}</p>
          </div>
        ))}
      </div>
      <section className="enterprise-card rounded-2xl p-5 space-y-3">
        <SectionTitle as="h3" icon="layers" className="text-sm font-bold">
          Chỉ số quyết định
        </SectionTitle>
        {model === 'saas' ? (
          <>
            <p className="text-sm">
              ARR run rate: <strong>{money(revenue * 12)}</strong> · LTV đơn
              giản:{' '}
              <strong>
                {ltv === null ? 'Không xác định khi churn = 0' : money(ltv)}
              </strong>
            </p>
            <p className="text-sm">
              LTV:CAC:{' '}
              <strong>
                {cac > 0 && ltv !== null
                  ? `${(ltv / cac).toFixed(2)}x`
                  : 'Không xác định'}
              </strong>{' '}
              · Hoàn CAC:{' '}
              <strong>
                {value * (1 - costPct / 100) > 0
                  ? `${(cac / (value * (1 - costPct / 100))).toFixed(1)} tháng`
                  : 'Không thể hoàn vốn'}
              </strong>
            </p>
            <p className="text-xs text-slate-500">
              LTV = ARPU × biên gộp / churn tháng; giả định churn không đổi. ARR
              là MRR × 12, chưa phải doanh thu đã thực hiện. Kết quả tháng chưa
              trừ ngân sách thu hút khách mới.
            </p>
          </>
        ) : (
          <>
            <p className="text-sm">
              Chuyển đổi kỳ vọng:{' '}
              <strong>{affiliate.conversions.toFixed(1)}</strong> · EPC:{' '}
              <strong>{money(affiliate.epc)}</strong> · CPC hòa vốn trước định
              phí:{' '}
              <strong>
                {money(
                  affiliate.breakEvenCpc *
                    (model === 'affiliate' ? 1 : 1 - costPct / 100)
                )}
              </strong>
            </p>
            <p className="text-xs text-slate-500">
              Chuyển đổi = click × CVR; doanh thu = chuyển đổi × hoa hồng hoặc
              giá bán. Chi phí traffic = click × CPC. Với POD cần nhập đủ sản
              xuất, fulfillment, phí sàn và dự phòng hoàn hàng vào tỷ lệ chi
              phí.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
