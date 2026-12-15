import { loadGymPairs, saveGymPairs } from '@/pkg/storage';
import type { ScheduleRecord, Slot } from '@/pkg/types';

import { usePersistentKeySet } from './usePersistentKeySet';

// Пользовательская физ-ра, вставленная вместо пустой пары или поверх «не ходить».
// Это отдельный слой над расписанием, независимый от «не ходить»: пару можно и
// исключить, и поставить на неё физ-ру — эти решения друг друга не перекрывают.
export function useGymPairs() {
  const { keys, add, remove, has } = usePersistentKeySet<ScheduleRecord | Slot>(
    loadGymPairs,
    saveGymPairs,
  );

  return { gymPairs: keys, addGym: add, removeGym: remove, isGym: has };
}
