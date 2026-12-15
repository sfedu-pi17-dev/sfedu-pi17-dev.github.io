import './index.css';

import { MantineProvider } from '@mantine/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';

import { ScheduleStatusProvider } from '@/components/ScheduleStatusProvider';
import { ThemeColorMeta } from '@/components/ThemeColorMeta';
import { theme } from '@/pkg/theme';

import App from './App';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="auto">
      <ThemeColorMeta />
      <ScheduleStatusProvider>
        <App />
      </ScheduleStatusProvider>
    </MantineProvider>
  </StrictMode>,
);
