import { useState } from 'react';

import { pairKey } from '@/pkg/domain.js';

// Набор ключей, хранимый в localStorage. Общий каркас для «не ходить», «физ-ра» и «добора»:
// отличие только в функции загрузки/сохранения, операциях и том, что считается ключом.
// По умолчанию ключ слота — pairKey(record), поэтому слот можно передать и как реальную
// запись, и как { week, day, lectureNumber } для пустой пары. keyOf позволяет хранить
// произвольные строки (например, название дисциплины для «добора»).
export function usePersistentKeySet(load, save, keyOf = pairKey) {
  const [keys, setKeys] = useState(() => new Set(load()));

  const commit = (next) => {
    setKeys(next);
    save([...next]);
  };

  const has = (value) => keys.has(keyOf(value));
  const add = (value) => {
    const key = keyOf(value);
    if (!keys.has(key)) commit(new Set([...keys, key]));
  };
  const remove = (value) => {
    const key = keyOf(value);
    const next = new Set(keys);
    if (next.delete(key)) commit(next);
  };
  const toggle = (value) => {
    const key = keyOf(value);
    const next = new Set(keys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    commit(next);
  };

  return { keys, has, add, remove, toggle };
}
