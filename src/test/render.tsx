import { MantineProvider } from '@mantine/core';
import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement } from 'react';

import { theme } from '@/pkg/theme';

// Mantine-компонентам нужен провайдер темы даже в тестах: без него useMantineTheme
// бросает ошибку. Обёртка повторяет провайдер из приложения.
export function renderWithProviders(ui: ReactElement, options?: Omit<RenderOptions, 'wrapper'>) {
  return render(ui, {
    wrapper: ({ children }) => <MantineProvider theme={theme}>{children}</MantineProvider>,
    ...options,
  });
}
