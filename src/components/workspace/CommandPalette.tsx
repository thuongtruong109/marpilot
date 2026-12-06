'use client';

import { useEffect, useRef, useState } from 'react';
import type { SkuItem, TabId } from '@/types/mmo';

export function CommandPalette({
  tabs,
  skus,
  onNavigate,
  onProduct,
}: {
  tabs: { id: TabId; label: string }[];
  skus: SkuItem[];
  onNavigate: (id: TabId) => void;
  onProduct: (sku: SkuItem) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else {
          setQuery('');
          setIndex(0);
          dialog.current?.showModal();
          input.current?.focus();
        }
      }
    }
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, []);
  const items = [
    ...tabs
      .filter((t) => t.label.toLowerCase().includes(query.toLowerCase()))
      .map((t) => ({
        id: t.id,
        label: t.label,
        kind: 'Phân hệ',
        run: () => onNavigate(t.id),
      })),
    ...skus
      .filter(
        (s) =>
          query.trim() &&
          `${s.name} ${s.category}`.toLowerCase().includes(query.toLowerCase())
      )
      .slice(0, 8)
      .map((s) => ({
        id: String(s.id),
        label: s.name,
        kind: 'Sản phẩm · mở mô phỏng',
        run: () => onProduct(s),
      })),
  ];
  const activeIndex = Math.min(index, Math.max(0, items.length - 1));
  function execute(i: number) {
    items[i]?.run();
    dialog.current?.close();
  }
  return (
    <>
      <button
        className="workspace-button"
        title="Ctrl/⌘ K"
        onClick={() => {
          setQuery('');
          setIndex(0);
          dialog.current?.showModal();
          input.current?.focus();
        }}
      >
        Lệnh nhanh <kbd className="ml-2 opacity-70">Ctrl K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Lệnh nhanh MarPilot"
        className="command-dialog rounded-2xl border border-slate-200 p-0 bg-white text-slate-900 shadow-2xl"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="p-4">
          <div className="flex gap-2">
            <input
              ref={input}
              className="workspace-input w-full"
              placeholder="Tìm phân hệ hoặc sản phẩm…"
              aria-label="Tìm lệnh hoặc sản phẩm"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setIndex(Math.min(activeIndex + 1, items.length - 1));
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setIndex(Math.max(0, activeIndex - 1));
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  execute(activeIndex);
                }
              }}
            />
            <button
              aria-label="Đóng lệnh nhanh"
              className="px-2"
              onClick={() => dialog.current?.close()}
            >
              Esc
            </button>
          </div>
          <div className="mt-3 max-h-[55vh] overflow-auto">
            {items.map((item, i) => (
              <button
                key={`${item.kind}:${item.id}`}
                className={`block text-left w-full rounded-lg p-3 text-sm ${i === activeIndex ? 'bg-teal-50 text-teal-800' : 'hover:bg-slate-50'}`}
                onClick={() => execute(i)}
              >
                <span className="text-[10px] text-slate-500 block">
                  {item.kind}
                </span>
                {item.label}
              </button>
            ))}
            {!items.length && (
              <p className="p-4 text-sm text-slate-500">Không có kết quả.</p>
            )}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            ↑ ↓ chọn · Enter mở · Esc đóng
          </p>
        </div>
      </dialog>
    </>
  );
}
