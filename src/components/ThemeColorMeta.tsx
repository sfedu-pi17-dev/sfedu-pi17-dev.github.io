import { useComputedColorScheme } from '@mantine/core';
import { useEffect } from 'react';

import { useThemeColorSurface } from '@/hooks/useThemeColorSurface';

// <meta name="theme-color"> красит панель браузера. В манифесте vite тег статичный
// (собирается на билде), а схема Mantine выбирается в рантайме — поэтому красим
// рантайм-тегом, чтобы панель следовала включённой теме. У полноэкранного
// редактора своя поверхность (--mantine-color-default), поэтому панель под него
// тоже перекрашиваем, чтобы не было полосы другого цвета над шапкой.
const COLORS_BY_SCHEME: Record<'light' | 'dark', { page: string; surface: string }> = {
  light: { page: '#e9ecef', surface: '#ffffff' },
  dark: { page: '#161616', surface: '#202020' },
};

export function ThemeColorMeta() {
  const scheme = useComputedColorScheme();
  const surface = useThemeColorSurface();

  useEffect(() => {
    const colors = COLORS_BY_SCHEME[scheme] ?? COLORS_BY_SCHEME.light;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', surface === 'surface' ? colors.surface : colors.page);
  }, [scheme, surface]);

  return null;
}
