'use client';

import { CheckSquare, Users2 } from 'lucide-react';
import { CustomCheckbox } from '@/components/ui/CustomControls';
import { PLAYBOOK_WEEKS, RACI_ROLES } from '@/lib/market-data';

interface PlaybookTabProps {
  checkedTasks: Record<string, boolean>;
  onToggleTask: (taskId: string) => void;
}

export function PlaybookTab({ checkedTasks, onToggleTask }: PlaybookTabProps) {
  const totalTasks = PLAYBOOK_WEEKS.reduce((acc, w) => acc + w.tasks.length, 0);
  const doneTasks = PLAYBOOK_WEEKS.reduce(
    (acc, w) => acc + w.tasks.filter((t) => checkedTasks[t.id]).length,
    0
  );
  const pct = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* 6-Role RACI */}
      <div className="enterprise-card rounded-2xl p-4 sm:p-5">
        <h2 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 mb-1">
          <Users2 className="w-4 h-4 text-teal-600 shrink-0" />
          Phân công Phối hợp 6 Vai trò MMO (RACI Framework)
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Đảm bảo Product Research, Media Buyer, DA, BA, Finance và Ops dùng chung một chuẩn đo lường
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {RACI_ROLES.map((r) => (
            <div key={r.title} className="border border-slate-200 rounded-xl p-4 bg-slate-50">
              <div className={`font-bold ${r.tone} mono mb-1.5`}>{r.title}</div>
              <p className="text-slate-700 leading-relaxed">{r.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 4-Week Checklist */}
      <div className="enterprise-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900">
              <CheckSquare className="w-4 h-4 text-indigo-600 shrink-0" />
              Checklist Triển khai 4 Tuần (Tự động lưu tiến độ)
            </h2>
            <p className="text-xs text-slate-500">
              Tick các đầu việc đã hoàn thành trong quá trình test sản phẩm và scale
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-32 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-600 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="text-xs font-bold text-teal-700 mono">
              {doneTasks} / {totalTasks}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PLAYBOOK_WEEKS.map((w) => (
            <div key={w.week} className="border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-bold text-teal-800 mono mb-2">{w.week}</div>
              <div className="space-y-1">
                {w.tasks.map((t) => {
                  const checked = Boolean(checkedTasks[t.id]);
                  return (
                    <div
                      key={t.id}
                      className="p-2 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <CustomCheckbox
                        checked={checked}
                        onChange={() => onToggleTask(t.id)}
                        label={
                          <span className={checked ? 'line-through text-slate-400' : 'text-slate-700'}>
                            {t.text}
                          </span>
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
