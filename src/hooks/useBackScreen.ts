import { useCallback, useRef, useState } from 'react';

import { pushBackHandler } from '@/pkg/backNavigation';

// Состояние полноэкранного слоя (страница дисциплины, просмотр фото). Помимо setState при
// открытии добавляет запись в историю, поэтому системный жест «назад» и стрелка
// в интерфейсе ведут к одному результату — возврату на предыдущий слой.
// Значение — что открыто; null — слоя нет.
// Закрытие можно сделать анимированным: open(value, onExit) получает функцию,
// которая возвращает promise; слой снимается только после её завершения — так
// анимация закрытия успевает доиграть (и при системном «назад» тоже).
type ExitHandler = () => unknown;

export function useBackScreen<T = unknown>(): [
  T | null,
  (next: T | null | undefined, onExit?: ExitHandler) => void,
  () => void,
] {
  const [value, setValue] = useState<T | null>(null);
  const backRef = useRef<(() => void) | null>(null);
  const exitRef = useRef<ExitHandler | null>(null);
  const closingRef = useRef(false);

  const finish = useCallback(() => {
    if (closingRef.current) return;
    const exit = exitRef.current;
    exitRef.current = null;
    if (typeof exit === 'function') {
      closingRef.current = true;
      void Promise.resolve(exit()).finally(() => {
        closingRef.current = false;
        setValue(null);
      });
      return;
    }
    setValue(null);
  }, []);

  const open = useCallback(
    (next: T | null | undefined, onExit?: ExitHandler) => {
      if (next === null || next === undefined) return;
      exitRef.current = typeof onExit === 'function' ? onExit : null;
      setValue(next);
      // Запись могла остаться от предыдущего открытия, пока браузер не обработал
      // возврат: второй pushState добавил бы лишний шаг в истории.
      if (backRef.current) return;
      backRef.current = pushBackHandler(() => {
        backRef.current = null;
        finish();
      });
    },
    [finish],
  );

  const close = useCallback(() => {
    if (backRef.current) {
      backRef.current();
      return;
    }
    finish();
  }, [finish]);

  return [value, open, close];
}
