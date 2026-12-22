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

type SlideOptions = { slide?: boolean };
type PageTransitionDirection = 'forward' | 'back';

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => { finished: Promise<void> };
};

// Переход между страницами с одинаковым фоном: обе страницы едут в одну сторону,
// как при свайпе. View Transitions снимает и старую, и новую страницу разом;
// браузеры без API и режим уменьшенного движения просто переключают слой сразу.
function runPageTransition(direction: PageTransitionDirection, update: () => void): void {
  const doc = document as ViewTransitionDocument;
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!doc.startViewTransition || reduceMotion) {
    update();
    return;
  }

  const root = document.documentElement;
  root.dataset.pageTransition = direction;
  const transition = doc.startViewTransition(() => {
    update();
    // Даём React коммит после state-update и только потом просим браузер снять
    // новую страницу. requestAnimationFrame здесь не подходит: на время
    // update-колбэка браузер приостанавливает отрисовку.
    return new Promise<void>((resolve) => {
      window.setTimeout(resolve, 0);
    });
  });
  void transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (root.dataset.pageTransition === direction) delete root.dataset.pageTransition;
    });
}

export function useBackScreen<T = unknown>(
  options?: SlideOptions,
): [
  T | null,
  (next: T | null | undefined, onExit?: ExitHandler, openOptions?: SlideOptions) => void,
  () => void,
] {
  const [value, setValue] = useState<T | null>(null);
  const backRef = useRef<(() => void) | null>(null);
  const exitRef = useRef<ExitHandler | null>(null);
  const closingRef = useRef(false);
  const slideDefault = options?.slide ?? false;
  const slideRef = useRef(slideDefault);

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
    if (slideRef.current) {
      runPageTransition('back', () => setValue(null));
    } else {
      setValue(null);
    }
  }, []);

  const open = useCallback(
    (next: T | null | undefined, onExit?: ExitHandler, openOptions?: SlideOptions) => {
      if (next === null || next === undefined) return;
      exitRef.current = typeof onExit === 'function' ? onExit : null;
      slideRef.current = openOptions?.slide ?? slideDefault;
      if (slideRef.current) {
        runPageTransition('forward', () => setValue(next));
      } else {
        setValue(next);
      }
      // Запись могла остаться от предыдущего открытия, пока браузер не обработал
      // возврат: второй pushState добавил бы лишний шаг в истории.
      if (backRef.current) return;
      backRef.current = pushBackHandler(() => {
        backRef.current = null;
        finish();
      });
    },
    [finish, slideDefault],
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
