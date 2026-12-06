'use client';

import { useEffect, useState } from 'react';

export function usePagedItems<T>(items: T[], scope = '', pageSize = 50) {
  const [requestedPage, setPage] = useState(1);
  useEffect(() => setPage(1), [scope]);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pageCount));
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageCount,
    total: items.length,
    setPage,
  };
}
export function Pagination({
  page,
  pageCount,
  total,
  setPage,
}: Omit<ReturnType<typeof usePagedItems>, 'items'>) {
  return (
    <nav
      aria-label="Phân trang dữ liệu"
      className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-3 text-xs text-slate-500"
    >
      <span>
        {total.toLocaleString('vi-VN')} bản ghi · Trang {page}/{pageCount}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          className="workspace-button"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          Trang trước
        </button>
        <button
          type="button"
          className="workspace-button"
          disabled={page >= pageCount}
          onClick={() => setPage(page + 1)}
        >
          Trang sau
        </button>
      </div>
    </nav>
  );
}
