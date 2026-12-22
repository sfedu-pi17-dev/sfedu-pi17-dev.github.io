import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function appNamePlugin() {
  return {
    name: 'app-name',
    transformIndexHtml(html: string) {
      const appName = process.env.VITE_APP_NAME?.trim();
      if (!appName) return html;
      return html
        .replace('<title>schedule</title>', `<title>${appName}</title>`)
        .replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*(")/, `$1${appName}$2`)
        .replaceAll('/manifest-light.webmanifest', '/manifest-dev-light.webmanifest')
        .replaceAll('/manifest-dark.webmanifest', '/manifest-dev-dark.webmanifest');
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    appNamePlugin(),
    VitePWA({
      // SW сам обновляет прекэш при новом деплое и перезагружает страницу один раз.
      // skipWaiting / clientsClaim ставит сам плагин — вручную не добавляем.
      registerType: 'autoUpdate',
      // Ассеты, которые попадают в прекэш помимо сгенерированных (js/css/html).
      includeAssets: ['favicon.ico', 'favicon-96x96.png', 'apple-touch-icon.png'],
      // Манифесты лежат в public/ парой (светлый и тёмный) — нужный выбирает
      // синхронный скрипт в index.html до того, как браузер его обнаружит.
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,webmanifest}'],
        globIgnores: ['**/sw.js'],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Google Sheets CSV (cross-origin) — онлайн свежее, офлайн последний удачный.
            urlPattern: /^https:\/\/docs\.google\.com\/spreadsheets\/.*\?.*output=csv/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'schedule-csv-v1',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 1, maxAgeSeconds: 60 * 60 * 24 * 14 },
              cacheableResponse: { statuses: [0, 200] },
              // При офлайне запрос встаёт в очередь и «догоняет» свежий CSV при
              // появлении сети. Работает на Android/desktop; на iOS Safari sync-событие
              // не стреляет — записи просто лежат в IndexedDB (без вреда).
              backgroundSync: {
                name: 'schedule-csv-sync',
                options: { maxRetentionTime: 60 * 24 }, // минуты = 1 день
              },
            },
          },
        ],
      },
      showMaximumFileSizeToCacheInBytesWarning: true,
    }),
  ],
  base: '/',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'), // правило проекта: импорты через @/*
    },
  },
  server: {
    host: '0.0.0.0', // доступ с других устройств по локальной сети
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/pkg/**/*.{js,ts}', 'src/hooks/**/*.{js,ts}'],
      exclude: ['**/*.test.*'],
      // Порог чуть ниже фактического baseline (16.12.2026): 70,0 / 75,4 / 70,3 / 70,3.
      thresholds: {
        statements: 65,
        branches: 75,
        functions: 61,
        lines: 65,
      },
    },
  },
});
