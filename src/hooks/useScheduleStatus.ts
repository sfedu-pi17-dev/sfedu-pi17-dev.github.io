import { createContext, use } from 'react';

// Общий контекст индикатора обновления в шапке: источник данных пишет isRefreshing, шапка его читает.
// Вынесен в отдельный файл без компонента, чтобы не смешивать экспорт хука и Provider
// (react-refresh запрещает файлу экспортировать и компонент, и функцию в одном файле).
export type ScheduleStatus = {
  isRefreshing: boolean;
  setIsRefreshing: (value: boolean) => void;
};

export const ScheduleStatusContext = createContext<ScheduleStatus | null>(null);

export function useScheduleStatus() {
  const ctx = use(ScheduleStatusContext);
  if (!ctx)
    throw new Error('useScheduleStatus должен использоваться внутри ScheduleStatusProvider');
  return ctx;
}
