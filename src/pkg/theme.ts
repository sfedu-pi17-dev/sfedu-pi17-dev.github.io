import { createTheme } from '@mantine/core';

export const theme = createTheme({
  /** Настраиваем цвета для light/dark тем */
  colors: {
    primary: [
      '#eff6ff',
      '#dbeafe',
      '#bfdbfe',
      '#93c5fd',
      '#60a5fa',
      '#3b82f6',
      '#2563eb',
      '#1d4ed8',
      '#1e40af',
      '#1e3a8a',
    ],
    secondary: [
      '#ffffff',
      '#f3f4f6',
      '#e5e7eb',
      '#d1d5db',
      '#9ca3af',
      '#6b7280',
      '#4b5563',
      '#374151',
      '#1f2937',
      '#111827',
    ],
    // Встроенная палитра Mantine: серые поверхности тёмной темы — почти чёрные,
    // светлые индексы (0-2, текст) не трогаем, чтобы сохранить читаемость и монотонность.
    dark: [
      '#C9C9C9',
      '#b8b8b8',
      '#828282',
      '#4f4f4f',
      '#2f2f2f',
      '#323232',
      '#202020',
      '#161616',
      '#111111',
      '#0b0b0b',
    ],
  },

  /** Настройки шрифтов */
  fontFamily: 'Inter, system-ui, sans-serif',
  fontFamilyMonospace: 'IBM Plex Mono, ui-monospace, monospace',
  headings: {
    fontFamily: 'Inter, system-ui, sans-serif',
  },

  /** Размеры и отступы */
  spacing: {
    xs: '4px',
    sm: '8px',
    md: '12px',
    lg: '16px',
    xl: '20px',
    '2xl': '24px',
    '3xl': '32px',
  },

  /** Скругления углов */
  radius: {
    xs: '2px',
    sm: '4px',
    md: '8px',
    lg: '8px',
    xl: '12px',
    '2xl': '16px',
    '3xl': '24px',
  },

  /** Тени: интерфейс плоский, объём даёт граница, а не тень */
  shadows: {
    xs: 'none',
    sm: 'none',
    md: 'none',
    lg: 'none',
    xl: 'none',
  },

  /** Подсветка активного состояния */
  primaryColor: 'blue',

  /** Как в нативном приложении: фокус не рисует синюю рамку */
  focusRing: 'never',

  /** Глобальные стили компонентов */
  components: {
    Title: {
      styles: {
        root: {
          // var(--mantine-color-text) резолвится по схеме: #000 в светлой, светлый в тёмной
          color: 'var(--mantine-color-text)',
        },
      },
    },
  },
});
