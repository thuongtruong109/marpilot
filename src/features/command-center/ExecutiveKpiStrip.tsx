'use client';

import { motion } from 'motion/react';

export interface KpiCardItem {
  label: string;
  val: string;
  sub: string;
  tone: string;
}

export function ExecutiveKpiStrip({ cards }: { cards: KpiCardItem[] }) {
  return (
    <section
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4"
      aria-label="Chỉ số KPI trọng tâm"
    >
      {cards.map((c, idx) => (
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
  );
}
