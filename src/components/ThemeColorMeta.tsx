import { useComputedColorScheme } from '@mantine/core';
import { useEffect } from 'react';

import { useThemeColorSurface } from '@/hooks/useThemeColorSurface';

// <meta name="theme-color"> красит панель браузера. Начальный цвет создаёт
// inline-скрипт в index.html до первого рендера; здесь обновляем его при смене
// темы и у полноэкранного редактора — у него своя поверхность
// (--mantine-color-default), поэтому панель под ним тоже перекрашиваем, чтобы не
// было полосы другого цвета над шапкой.
const COLORS_BY_SCHEME: Record<
  'light' | 'dark',
  { page: string; surface: string; manifest: string }
> = {
  light: { page: '#edf0f2', surface: '#ffffff', manifest: '/manifest-light.webmanifest' },
  dark: { page: '#161616', surface: '#202020', manifest: '/manifest-dark.webmanifest' },
};

export function ThemeColorMeta() {
  const scheme = useComputedColorScheme();
  const surface = useThemeColorSurface();

  useEffect(() => {
    const colors = COLORS_BY_SCHEME[scheme] ?? COLORS_BY_SCHEME.light;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', surface === 'surface' ? colors.surface : colors.page);
    document.querySelector('link[rel="manifest"]')?.setAttribute('href', colors.manifest);
    if (surface === 'surface') {
      document.documentElement.dataset.themeSurface = 'surface';
    } else {
      delete document.documentElement.dataset.themeSurface;
    }
  }, [scheme, surface]);

  return null;
}
