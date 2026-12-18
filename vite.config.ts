import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // SW сам обновляет прекэш при новом деплое и перезагружает страницу один раз.
      // skipWaiting / clientsClaim ставит сам плагин — вручную не добавляем.
      registerType: 'autoUpdate',
      // Ассеты, которые попадают в прекэш помимо сгенерированных (js/css/html).
      includeAssets: ['favicon.ico', 'favicon-96x96.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Расписание ПИ-1.7',
        short_name: 'Расписание',
        description: 'Электронное расписание группы ПИ-17 ЮФУ',
        lang: 'ru',
        // Репозиторий <user>.github.io — деплой в корень, поэтому start_url/scope = '/'.
        start_url: '/',
        scope: '/',
        display: 'standalone',
        // Пробуем immersive-режим: на Android WebAPK он прячет системные панели,
        // а там, где override не поддержан, остаётся обычный standalone.
        display_override: ['fullscreen', 'standalone'],
        // WebAPK не принимает прозрачный цвет (панель становится чёрной), поэтому
        // держим светлый цвет приложения: в светлой теме панель сливается с фоном.
        background_color: '#edf0f2',
        theme_color: '#edf0f2',
        // File Handling: система предлагает открыть .sfusch этой PWA, а файл
        // приходит в window.launchQueue (см. src/app/main.tsx).
        file_handlers: [
          {
            action: '/',
            accept: { 'application/x-sfusch-backup': ['.sfusch'] },
          },
        ],
        icons: [
          // Прозрачная any — календарь на прозрачном фоне, подложку даёт сам сплэш/лаунчер.
          {
            src: '/web-app-manifest-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/web-app-manifest-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html}'],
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
