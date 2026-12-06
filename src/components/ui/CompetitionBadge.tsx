import type { CompetitionLevel } from '@/types/mmo';

export function CompetitionBadge({ level }: { level: CompetitionLevel }) {
  if (level === 'Thấp') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        Thấp
      </span>
    );
  }
  if (level === 'Cao') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
        Cao
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
      Trung bình
    </span>
  );
}
