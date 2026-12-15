import { useCallback, useEffect, useRef, useState } from 'react';

import {
  BACKUP_MIME,
  backupFileName,
  buildBackup,
  hasBackupRecords,
  MAX_BACKUP_BYTES,
  mergeFiles,
  mergeRecords,
  parseBackup,
  type ParsedBackup,
  serializeBackup,
} from '@/pkg/backup';
import { onBackupFileOpened } from '@/pkg/pendingBackup';
import {
  applyBackupSettings,
  loadAllRecordFiles,
  loadBackupSettings,
  loadRecords,
  persistRecords,
  replaceHomeworkData,
} from '@/pkg/storage';
import type { BackupEnvelope, RecordFile, RecordsMap } from '@/pkg/types';

import { useBackScreen } from './useBackScreen';

export type ImportMode = 'merge' | 'replace';

type UseBackupOptions = {
  onRecordsReload: () => Promise<void> | void;
  onEnableRecords: () => void;
};

function download(backup: BackupEnvelope): void {
  const blob = new Blob([serializeBackup(backup)], { type: BACKUP_MIME });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = backupFileName(backup.kind);
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function readSource(): Promise<{ records: RecordsMap; files: RecordFile[] }> {
  const [records, files] = await Promise.all([loadRecords(), loadAllRecordFiles()]);
  return { records, files };
}

export function useBackup({ onRecordsReload, onEnableRecords }: UseBackupOptions) {
  const [pending, openPending, closePending] = useBackScreen<ParsedBackup>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(busy);
  const errorTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => () => window.clearTimeout(errorTimerRef.current), []);

  const fail = useCallback((message: string) => {
    setError(message);
    window.clearTimeout(errorTimerRef.current);
    errorTimerRef.current = window.setTimeout(() => setError(null), 6000);
  }, []);

  const openFile = useCallback(
    async (file: File) => {
      if (busyRef.current) return;
      if (file.size > MAX_BACKUP_BYTES) {
        fail('Файл больше 100 МБ — такой объём не поддерживается.');
        return;
      }
      setBusy(true);
      try {
        const text = await file.text();
        const result = parseBackup(text);
        if (!result.ok) {
          fail(result.error);
          return;
        }
        openPending(result.backup);
      } catch {
        fail('Не удалось прочитать файл.');
      } finally {
        setBusy(false);
      }
    },
    [fail, openPending],
  );

  // Запуск приложения из файлового менеджера отдаёт файл через launchQueue
  // (см. src/app/main.tsx); хук может смонтироваться позже — файл дождётся в мосте.
  useEffect(() => onBackupFileOpened((file) => void openFile(file)), [openFile]);

  const runExport = useCallback(
    async (kind: 'full' | 'homework') => {
      if (busyRef.current) return;
      setBusy(true);
      try {
        const source = await readSource();
        const backup = await buildBackup(kind, {
          ...source,
          settings: loadBackupSettings(),
        });
        download(backup);
      } catch {
        fail('Не удалось создать резервную копию.');
      } finally {
        setBusy(false);
      }
    },
    [fail],
  );

  const apply = useCallback(
    async (mode: ImportMode) => {
      if (!pending || busyRef.current) return;
      setBusy(true);
      try {
        const before = loadBackupSettings();
        if (pending.settings) applyBackupSettings(pending.settings);
        if (mode === 'replace') {
          await replaceHomeworkData(pending.records, pending.files);
        } else {
          const local = await readSource();
          await persistRecords(
            mergeRecords(local.records, pending.records),
            mergeFiles(local.files, pending.files),
          );
        }
        if (hasBackupRecords(pending.records)) onEnableRecords();
        closePending();
        const settingsChanged =
          pending.settings !== null && JSON.stringify(before) !== JSON.stringify(pending.settings);
        if (settingsChanged) {
          // Тема, срок архива и пометки пар живут в разных хуках; перезапуск
          // гарантирует, что все они прочитают импортированные значения.
          // Задержка — чтобы history.back() от закрытия диалога успел снять
          // свою запись и перезагрузка не оставила лишний шаг в истории.
          window.setTimeout(() => location.reload(), 250);
        } else {
          await onRecordsReload();
        }
      } catch {
        fail('Не удалось записать данные из файла.');
      } finally {
        setBusy(false);
      }
    },
    [closePending, fail, onEnableRecords, onRecordsReload, pending],
  );

  return {
    busy,
    error,
    pending,
    exportAll: () => runExport('full'),
    exportHomework: () => runExport('homework'),
    openFile,
    cancelImport: closePending,
    applyImport: apply,
    dismissError: () => setError(null),
  };
}

export type BackupController = ReturnType<typeof useBackup>;
