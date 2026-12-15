import { pairKey } from '@/pkg/domain';
import { loadDeselectedPairs, saveDeselectedPairs } from '@/pkg/storage';
import type { ScheduleRecord, Slot } from '@/pkg/types';

import { usePersistentKeySet } from './usePersistentKeySet';

// Пары, на которые НЕ ходим. По умолчанию пара посещаемая (активная), пока пользователь сам
// не исключит её: набор «deselected» хранит только исключённые. Каждая пара включается и
// выключается независимо — исключение одной не отменяет остальные. Хранится в сторе.
export function usePairSelection() {
  const { keys, toggle } = usePersistentKeySet<ScheduleRecord | Slot>(
    loadDeselectedPairs,
    saveDeselectedPairs,
  );

  return {
    deselected: keys,
    toggle,
    isActive: (record: ScheduleRecord | Slot) => !keys.has(pairKey(record)),
    isInactive: (record: ScheduleRecord | Slot) => keys.has(pairKey(record)),
  };
}
