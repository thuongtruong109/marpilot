'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SetStateAction,
} from 'react';
import {
  mutateWorkspace,
  readWorkspace,
  watchWorkspace,
} from '@/lib/workspace-db';

export function useLocalWorkspace<T>(
  key: string,
  fallback: T,
  validate: (value: unknown) => value is T
) {
  const initial = useRef(fallback);
  const [value, setValue] = useState<T>(fallback);
  const draft = useRef(fallback);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  const loaded = useRef(false);
  const initialLoadPromise = useRef<Promise<void> | null>(null);
  const pending = useRef(0);
  const sequence = useRef(0);
  const mutation = useRef(0);
  const refresh = useCallback(
    async (clearError = true) => {
      if (pending.current > 0) return;
      const request = ++sequence.current;
      try {
        const current = await readWorkspace(key, initial.current, validate);
        if (
          mounted.current &&
          request === sequence.current &&
          pending.current === 0
        ) {
          draft.current = current;
          setValue(current);
          if (clearError) setError('');
          setReady(true);
          loaded.current = true;
        }
      } catch (err) {
        if (mounted.current && request === sequence.current) {
          setError(
            err instanceof Error
              ? err.message
              : 'Không đọc được dữ liệu. Bản gốc được giữ nguyên.'
          );
          setReady(true);
          loaded.current = false;
        }
      }
    },
    [key, validate]
  );
  useEffect(() => {
    mounted.current = true;
    loaded.current = false;
    setReady(false);
    const unwatch = watchWorkspace(key, () => {
      void refresh();
    });
    initialLoadPromise.current = refresh();
    return () => {
      mounted.current = false;
      sequence.current++;
      unwatch();
    };
  }, [key, refresh]);
  const update = useCallback(
    async (
      action: SetStateAction<T>,
      options: { optimistic?: boolean } = {}
    ): Promise<boolean> => {
      // Apply optimistic update synchronously when possible so immediate subsequent reads see latest state
      if (options.optimistic !== false && loaded.current) {
        try {
          const optimistic =
            typeof action === 'function'
              ? (action as (current: T) => T)(structuredClone(draft.current))
              : action;
          if (validate(optimistic)) {
            draft.current = optimistic;
            setValue(optimistic);
          }
        } catch {
          // Will be validated below
        }
      }
      // STB-1 & STB-2: Wait for initial IndexedDB hydration instead of dropping early user mutations
      if (!loaded.current && initialLoadPromise.current) {
        await initialLoadPromise.current;
      }
      if (!loaded.current && mounted.current) {
        // Retry once in case StrictMode remount or a watchWorkspace broadcast superseded the first sequence
        await refresh(false);
      }
      if (!loaded.current) {
        setError(
          'Dữ liệu chưa sẵn sàng hoặc cần phục hồi. Thay đổi chưa được lưu.'
        );
        return false;
      }
      pending.current++;
      sequence.current++;
      const operation = ++mutation.current;
      setSaving(true);
      try {
        // Controlled inputs must reflect each keystroke synchronously. The same pure
        // updater is applied to the latest committed record inside the transaction.
        if (options.optimistic !== false) {
          const optimistic =
            typeof action === 'function'
              ? (action as (current: T) => T)(structuredClone(draft.current))
              : action;
          if (!validate(optimistic))
            throw new Error(
              'Thay đổi vượt giới hạn hoặc không hợp lệ. Dữ liệu trước đó vẫn được giữ.'
            );
          draft.current = optimistic;
          setValue(optimistic);
        }
        const next = await mutateWorkspace(
          key,
          initial.current,
          validate,
          action
        );
        if (mounted.current && operation === mutation.current) {
          draft.current = next;
          setValue(next);
          setError('');
        }
        return true;
      } catch (err) {
        if (mounted.current)
          setError(
            err instanceof Error
              ? err.message
              : 'Không lưu được thay đổi. Dữ liệu trước đó vẫn được giữ.'
          );
        return false;
      } finally {
        pending.current--;
        if (mounted.current && pending.current === 0) await refresh(false);
        if (mounted.current) setSaving(pending.current > 0);
      }
    },
    [key, validate, refresh]
  );
  return [value, update, error, { ready, saving, retry: refresh }] as const;
}
