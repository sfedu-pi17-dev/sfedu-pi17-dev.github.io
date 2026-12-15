import { useCallback, useEffect, useRef, useState } from 'react';

import { attachmentsOf } from '@/pkg/records';
import {
  buildItemShare,
  ITEM_SHARE_MIME,
  itemShareFileName,
  MAX_ITEM_SHARE_BYTES,
  parseItemShare,
  serializeItemShare,
  type SharedItem,
} from '@/pkg/shareItem';
import { loadRecordFile } from '@/pkg/storage';
import type { Item, ItemNote, RecordFile } from '@/pkg/types';

type UseItemShareResult = {
  busy: boolean;
  error: string | null;
  dismissError: () => void;
  shareItem: (item: Item) => Promise<void>;
  shareDraft: (
    note: ItemNote,
    createdAt: number,
    newFiles?: RecordFile[],
    id?: string,
  ) => Promise<void>;
  readItemFile: (file: File) => Promise<SharedItem | null>;
};

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'AbortError') return '';
  return error instanceof Error && error.message === 'Пустая запись'
    ? 'В задании нет текста.'
    : 'Не удалось поделиться заданием.';
}

// Файлы текущей записи: только что добавленные уже лежат в памяти, остальные
// читаются из IndexedDB по id вложения.
async function collectFiles(
  attachments: ReturnType<typeof attachmentsOf>,
  newFiles: RecordFile[],
): Promise<RecordFile[]> {
  const byId = new Map(newFiles.map((file) => [file.id, file]));
  const files: RecordFile[] = [];
  for (const attachment of attachments) {
    const fresh = byId.get(attachment.id);
    if (fresh) {
      files.push(fresh);
      continue;
    }
    const stored = await loadRecordFile(attachment.id);
    if (stored) files.push(stored);
  }
  return files;
}

// canShare в некоторых браузерах сам бросает исключение на незнакомый тип файла.
function canShareFile(file: File): boolean {
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Обмен одной записью: на телефоне открывается системное меню «Поделиться»,
// на десктопе файл просто скачивается.
export function useItemShare(): UseItemShareResult {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const errorTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(errorTimerRef.current), []);

  const showError = useCallback((message: string) => {
    setError(message);
    window.clearTimeout(errorTimerRef.current);
    errorTimerRef.current = window.setTimeout(() => setError(null), 6000);
  }, []);

  const dismissError = useCallback(() => {
    window.clearTimeout(errorTimerRef.current);
    setError(null);
  }, []);

  const share = useCallback(
    async (note: ItemNote, createdAt: number, newFiles: RecordFile[] = [], id?: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      dismissError();
      try {
        const files = await collectFiles(attachmentsOf(note), newFiles);
        const envelope = await buildItemShare(note, createdAt, files, id);
        const file = new File([serializeItemShare(envelope)], itemShareFileName(note), {
          type: ITEM_SHARE_MIME,
        });
        const canShareFiles = canShareFile(file);
        if (canShareFiles && typeof navigator.share === 'function') {
          try {
            await navigator.share({
              files: [file],
              title: note.title || 'Задание',
            });
          } catch (cause) {
            if (cause instanceof DOMException && cause.name === 'AbortError') return;
            // Браузер может знать navigator.share, но не принять файл с нашим
            // расширением — тогда просто скачиваем его.
            download(file);
          }
        } else {
          download(file);
        }
      } catch (cause) {
        const message = errorMessage(cause);
        if (message) showError(message);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [dismissError, showError],
  );

  const shareItem = useCallback(
    async (item: Item) => {
      await share(
        {
          kind: item.kind,
          title: item.title,
          text: item.text,
          deadline: item.deadline,
          html: item.html,
          attachments: item.attachments,
        },
        item.createdAt ?? Date.now(),
        [],
        item.id,
      );
    },
    [share],
  );

  const shareDraft = useCallback(
    async (note: ItemNote, createdAt: number, newFiles: RecordFile[] = [], id?: string) => {
      await share(note, createdAt, newFiles, id);
    },
    [share],
  );

  const readItemFile = useCallback(
    async (file: File): Promise<SharedItem | null> => {
      if (file.size > MAX_ITEM_SHARE_BYTES) {
        showError('Файл больше 100 МБ.');
        return null;
      }
      try {
        const result = parseItemShare(await file.text());
        if (!result.ok) {
          showError(result.error);
          return null;
        }
        return result.shared;
      } catch {
        showError('Не удалось прочитать файл.');
        return null;
      }
    },
    [showError],
  );

  return { busy, error, dismissError, shareItem, shareDraft, readItemFile };
}
