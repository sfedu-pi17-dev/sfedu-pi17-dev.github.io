import { useCallback, useRef, useState } from 'react';
import { pushBackHandler } from '@/pkg/backNavigation.js';

// Состояние полноэкранного слоя (экран ДЗ, просмотр фото). Помимо setState при
// открытии добавляет запись в историю, поэтому системный жест «назад» и стрелка
// в интерфейсе ведут к одному результату — возврату на предыдущий слой.
// Значение — что открыто; null — слоя нет.
export function useBackScreen() {
  const [value, setValue] = useState(null);
  const backRef = useRef(null);

  const open = useCallback((next) => {
    if (next == null) return;
    setValue(next);
    // Запись могла остаться от предыдущего открытия, пока браузер не обработал
    // возврат: второй pushState добавил бы лишний шаг в истории.
    if (backRef.current) return;
    backRef.current = pushBackHandler(() => {
      backRef.current = null;
      setValue(null);
    });
  }, []);

  const close = useCallback(() => {
    if (backRef.current) {
      backRef.current();
      return;
    }
    setValue(null);
  }, []);

  return [value, open, close];
}
