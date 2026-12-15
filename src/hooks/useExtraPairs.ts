import { loadDisabledExtraDisciplines, saveDisabledExtraDisciplines } from '@/pkg/storage';
import type { ScheduleRecord } from '@/pkg/types';

import { usePersistentKeySet } from './usePersistentKeySet';

// «Доборные» пары (isExtra) выключаются целой дисциплиной: если пользователь не ходит
// на добор по предмету, это действует на все пары этой дисциплины — в обеих неделях,
// во все дни и независимо от подгруппы. Поэтому ключом служит название дисциплины,
// а не слот пары, как у «не ходить» и физ-ры.
export function useExtraPairs() {
  const { keys, toggle, has } = usePersistentKeySet<string>(
    loadDisabledExtraDisciplines,
    saveDisabledExtraDisciplines,
    (discipline) => discipline,
  );

  return {
    disabledExtras: keys,
    toggleExtra: toggle,
    isExtraDisabled: (entry: ScheduleRecord | null | undefined) =>
      !!entry?.isExtra && has(entry.discipline),
  };
}
