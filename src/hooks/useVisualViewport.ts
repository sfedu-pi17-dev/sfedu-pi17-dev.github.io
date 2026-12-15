import { useEffect } from 'react';

// iOS Safari не уменьшает layout viewport под клавиатуру (Android тоже не всегда),
// поэтому полноэкранный редактор привязываем к visualViewport через CSS-переменные.
// Пока клавиатура открыта, высота и смещение меняются — модалка переезжает и
// сжимается вместе с видимой областью, а нижняя кнопка остаётся доступной.
export function useVisualViewport(): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty('--sfedu-vv-height', `${Math.round(viewport.height)}px`);
      root.style.setProperty('--sfedu-vv-top', `${Math.round(viewport.offsetTop)}px`);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      root.style.removeProperty('--sfedu-vv-height');
      root.style.removeProperty('--sfedu-vv-top');
    };
  }, []);
}
