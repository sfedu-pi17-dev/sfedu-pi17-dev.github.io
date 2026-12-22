import { useEffect, useSyncExternalStore } from 'react';

// Какой поверхностью сейчас занят экран: серая подложка приложения или
// полноэкранный редактор на --mantine-color-default. Нужно, чтобы системная
// панель (theme-color) совпадала с фоном под ней.
export type ThemeColorSurface = 'page' | 'surface';

let currentSurface: ThemeColorSurface = 'page';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ThemeColorSurface {
  return currentSurface;
}

function setSurface(surface: ThemeColorSurface): void {
  if (currentSurface === surface) return;
  currentSurface = surface;
  listeners.forEach((listener) => listener());
}

// Ручное переключение поверхности нужно анимации закрытия редактора: цвет
// системной панели меняется в середине перехода, а не после снятия слоя.
export function setThemeColorSurface(surface: ThemeColorSurface): void {
  setSurface(surface);
}

export function useThemeColorSurface(): ThemeColorSurface {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

// Пока редактор открыт, панель красится в цвет его фона; при закрытии
// возвращается цвет подложки страницы.
export function useThemeColorOverride(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    setSurface('surface');
    return () => setSurface('page');
  }, [active]);
}
