'use client';

import { useEffect, useState } from 'react';

/** Hydrates after SSR; never overwrites stored data before hydration. */
export function useLocalWorkspace<T>(
  key: string,
  fallback: T,
  validate: (value: unknown) => value is T
) {
  const [value, setValue] = useState<T>(fallback);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (validate(parsed)) setValue(parsed);
        else
          setError(
            'Dữ liệu lưu không đúng định dạng; đang dùng giá trị mặc định.'
          );
      }
    } catch {
      setError('Không đọc được bộ nhớ trình duyệt.');
    }
    setReady(true);
    // Keys and validators are module constants at all call sites.
  }, [key, validate]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      setError(
        'Không lưu được thay đổi. Hãy xuất bản sao trước khi đóng trang.'
      );
    }
  }, [key, ready, value]);
  return [value, setValue, error] as const;
}
