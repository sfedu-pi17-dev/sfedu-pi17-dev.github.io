import { useState } from 'react';

import { pairKey } from '@/pkg/domain';
import type { ScheduleRecord, Slot } from '@/pkg/types';

type PairKeyTarget = Pick<ScheduleRecord, 'week' | 'day' | 'lectureNumber'> | Slot;

// Набор ключей, хранимый в localStorage. Общий каркас для «не ходить», «физ-ра» и «добора»:
// отличие только в функции загрузки/сохранения, операциях и том, что считается ключом.
// По умолчанию ключ слота — pairKey(record), поэтому слот можно передать и как реальную
// запись, и как { week, day, lectureNumber } для пустой пары. keyOf позволяет хранить
// произвольные строки (например, название дисциплины для «добора»).
export type PersistentKeySet<T> = {
  keys: Set<string>;
  has: (value: T) => boolean;
  add: (value: T) => void;
  remove: (value: T) => void;
  toggle: (value: T) => void;
};

export function usePersistentKeySet<T>(
  load: () => string[],
  save: (keys: string[]) => void,
  keyOf?: (value: T) => string,
): PersistentKeySet<T> {
  const [keys, setKeys] = useState(() => new Set(load()));
  const keyOfValue = keyOf ?? ((value: T) => pairKey(value as PairKeyTarget));

  const commit = (next: Set<string>) => {
    setKeys(next);
    save([...next]);
  };

  const has = (value: T) => keys.has(keyOfValue(value));
  const add = (value: T) => {
    const key = keyOfValue(value);
    if (!keys.has(key)) commit(new Set([...keys, key]));
  };
  const remove = (value: T) => {
    const key = keyOfValue(value);
    const next = new Set(keys);
    if (next.delete(key)) commit(next);
  };
  const toggle = (value: T) => {
    const key = keyOfValue(value);
    const next = new Set(keys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    commit(next);
  };

  return { keys, has, add, remove, toggle };
}
