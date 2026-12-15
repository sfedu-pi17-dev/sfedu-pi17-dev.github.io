import { useCallback, useEffect, useRef, useState } from 'react';

import {
  buildMemoryCategories,
  clearMemoryCategory,
  measureMemory,
  type MemoryCategory,
  type MemoryCategoryId,
  type MemoryParts,
  memoryTotal,
} from '@/pkg/memory';

export type StorageQuota = { usage: number; quota: number };

type UseMemoryUsageResult = {
  categories: MemoryCategory[];
  total: number;
  quota: StorageQuota | null;
  loading: boolean;
  clearingId: MemoryCategoryId | null;
  clearCategory: (id: MemoryCategoryId) => Promise<void>;
};

async function readQuota(): Promise<StorageQuota | null> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (!estimate || typeof estimate.quota !== 'number' || !Number.isFinite(estimate.quota)) {
      return null;
    }
    return { usage: estimate.usage ?? 0, quota: estimate.quota };
  } catch {
    return null;
  }
}

// Замер не мгновенный: оболочка складывается из сотен ответов Cache Storage,
// поэтому экран сначала показывает скелетон, а данные приходят одним обновлением.
export function useMemoryUsage(
  opened: boolean,
  onHomeworkReset: () => void,
  onHomeworkReload: () => void | Promise<void> = () => {},
): UseMemoryUsageResult {
  const [parts, setParts] = useState<MemoryParts | null>(null);
  const [quota, setQuota] = useState<StorageQuota | null>(null);
  const [clearingId, setClearingId] = useState<MemoryCategoryId | null>(null);
  const clearingRef = useRef(false);
  const resetRef = useRef(onHomeworkReset);
  const reloadRef = useRef(onHomeworkReload);

  useEffect(() => {
    resetRef.current = onHomeworkReset;
  }, [onHomeworkReset]);

  useEffect(() => {
    reloadRef.current = onHomeworkReload;
  }, [onHomeworkReload]);

  const refresh = useCallback(async () => {
    const [nextParts, nextQuota] = await Promise.all([measureMemory(), readQuota()]);
    setParts(nextParts);
    setQuota(nextQuota);
  }, []);

  useEffect(() => {
    if (!opened) return;
    // Замер стартует после открытия слоя: синхронный setState в эффекте
    // запускал бы лишний рендер до того, как экран успел появиться.
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [opened, refresh]);

  const clearCategory = useCallback(
    async (id: MemoryCategoryId) => {
      // Повторный тап по корзине запустил бы вторую очистку поверх первой.
      if (clearingRef.current) return;
      clearingRef.current = true;
      setClearingId(id);
      try {
        await clearMemoryCategory(id);
        if (id === 'homework') resetRef.current();
        // После очистки архива активные задания остаются: перечитываем их,
        // а не сбрасываем состояние в пустое.
        if (id === 'archive') await reloadRef.current();
        if (id === 'schedulePrefs') {
          // Пометки пар разошлись по хукам расписания; перезапуск дешевле,
          // чем досылать им пустые значения.
          location.reload();
          return;
        }
        await refresh();
      } finally {
        clearingRef.current = false;
        setClearingId(null);
      }
    },
    [refresh],
  );

  const categories = parts ? buildMemoryCategories(parts) : [];
  return {
    categories,
    total: parts ? memoryTotal(parts) : 0,
    quota,
    loading: parts === null,
    clearingId,
    clearCategory,
  };
}
