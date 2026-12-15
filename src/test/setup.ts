import '@testing-library/jest-dom/vitest';

// eslint-disable-next-line testing-library/no-manual-cleanup -- глобалы Vitest выключены, автоочистки от RTL нет
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Глобалы Vitest не включены, поэтому автоочистку RTL после каждого теста регистрируем явно.
afterEach(() => {
  cleanup();
});

// jsdom не реализует matchMedia, а Mantine вызывает его при монтировании провайдера.
if (typeof window !== 'undefined' && !window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}
