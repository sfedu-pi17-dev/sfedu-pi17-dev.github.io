import { useEffect, useRef, useState } from 'react';

import {
  addItem,
  archivedItems,
  archiveItem,
  attachmentsOf,
  hasUnfinishedDeadlineOn,
  isArchiveRetention,
  itemsOf,
  moveItem,
  pruneArchive,
  removeItem,
  removeItems,
  restoreItem,
  unfinishedCount,
  updateItem,
} from '@/pkg/records';
import {
  loadArchiveRetention,
  loadRecords,
  persistRecords,
  saveArchiveRetention,
} from '@/pkg/storage';
import type { Item, ItemNote, RecordFile, RecordsMap } from '@/pkg/types';

function makeId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function attachmentIds(map: RecordsMap | null | undefined): string[] {
  const ids: string[] = [];
  for (const items of Object.values(map || {})) {
    for (const item of items) {
      for (const attachment of attachmentsOf(item)) ids.push(attachment.id);
    }
  }
  return ids;
}

// Файлы удалённых заданий (например, вычищенных из архива) держать в IndexedDB незачем.
function removedAttachmentIds(prev: RecordsMap, next: RecordsMap): string[] {
  const kept = new Set(attachmentIds(next));
  return attachmentIds(prev).filter((id) => !kept.has(id));
}

// Записи пользователя (задания и заметки): map «дисциплина -> список записей» в IndexedDB.
// Загрузка асинхронная; до её завершения список пуст, а операции применяются к
// уже загруженному состоянию. commit сравнивает результат по ссылке: невалидные
// операции возвращают тот же map, и мы не пишем зря.
export function useRecords() {
  const [map, setMap] = useState<RecordsMap>(() => ({}));
  // Источник истины для операций: у отложенных действий (архивация с трёхсекундной
  // полоской) замыкание может быть из старого рендера, и два таких действия,
  // посчитанные от одного map, затёрли бы результат друг друга. Ref всегда
  // содержит последнее состояние, даже если рендер ещё не произошёл.
  const mapRef = useRef(map);
  const [retentionState, setRetentionState] = useState(loadArchiveRetention);
  // Срок нужен и асинхронной загрузке (она может завершиться уже после смены
  // настройки), поэтому храним его в ref и обновляем эффектом, а не в рендере.
  const retentionRef = useRef(retentionState);
  useEffect(() => {
    retentionRef.current = retentionState;
  }, [retentionState]);

  useEffect(() => {
    let cancelled = false;
    void loadRecords().then((loadedMap) => {
      if (cancelled) return;
      const pruned = pruneArchive(loadedMap, retentionRef.current);
      mapRef.current = pruned;
      setMap(pruned);
      if (pruned !== loadedMap) {
        void persistRecords(pruned, [], removedAttachmentIds(loadedMap, pruned));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const commit = (next: RecordsMap, files: RecordFile[] = [], removedFileIds: string[] = []) => {
    if (next === mapRef.current) return;
    mapRef.current = next;
    setMap(next);
    void persistRecords(next, files, removedFileIds);
  };

  // Срок меняется только из меню, поэтому чистим архив прямо в обработчике,
  // а не эффектом: заодно сразу убираем файлы удалённых заданий.
  const setRetention = (value: unknown) => {
    if (!isArchiveRetention(value) || value === retentionState) return;
    saveArchiveRetention(value);
    setRetentionState(value);
    const current = mapRef.current;
    const pruned = pruneArchive(current, value);
    if (pruned !== current) {
      mapRef.current = pruned;
      setMap(pruned);
      void persistRecords(pruned, [], removedAttachmentIds(current, pruned));
    }
  };

  return {
    retention: retentionState,
    setRetention,
    itemsFor: (discipline: string): Item[] => itemsOf(map, discipline),
    archivedFor: (discipline: string): Item[] => archivedItems(itemsOf(map, discipline)),
    unfinishedFor: (discipline: string): number => unfinishedCount(itemsOf(map, discipline)),
    // Пара с дедлайном подсвечивается синим, счётчик записей — всегда.
    dueOn: (discipline: string, date: string): boolean =>
      hasUnfinishedDeadlineOn(itemsOf(map, discipline), date),
    // note уже содержит метаданные всех вложений (с позициями в тексте), а
    // fileRecords — только новые файлы, которые надо положить в IndexedDB.
    add: (discipline: string, note: ItemNote, fileRecords: RecordFile[] = []) => {
      const attachments = Array.isArray(note?.attachments) ? note.attachments : [];
      const next = addItem(mapRef.current, discipline, note, makeId(), attachments);
      commit(next, fileRecords);
    },
    update: (
      discipline: string,
      id: string,
      note: ItemNote,
      fileRecords: RecordFile[] = [],
      removedFileIds: string[] = [],
    ) => {
      const next = updateItem(mapRef.current, discipline, id, note);
      commit(next, fileRecords, removedFileIds);
    },
    reorder: (discipline: string, id: string, toIndex: number) =>
      commit(moveItem(mapRef.current, discipline, id, toIndex)),
    archive: (discipline: string, id: string) => {
      const current = mapRef.current;
      const archived = archiveItem(current, discipline, id);
      const next = pruneArchive(archived, retentionRef.current);
      commit(next, [], removedAttachmentIds(current, next));
    },
    restore: (discipline: string, id: string) =>
      commit(restoreItem(mapRef.current, discipline, id)),
    remove: (discipline: string, id: string) => {
      const current = mapRef.current;
      const item = itemsOf(current, discipline).find((entry) => entry.id === id);
      const removedFileIds = attachmentsOf(item).map((attachment) => attachment.id);
      commit(removeItem(current, discipline, id), [], removedFileIds);
    },
    // Пакетное удаление (выделенные в архиве, «удалить все»): файлы всех
    // удалённых заданий убираем одним проходом, чтобы не осиротить blob'ы.
    removeMany: (discipline: string, ids: string[]) => {
      if (!ids?.length) return;
      const current = mapRef.current;
      const drop = new Set(ids);
      const removedFileIds = itemsOf(current, discipline)
        .filter((entry) => drop.has(entry.id))
        .flatMap((entry) => attachmentsOf(entry).map((attachment) => attachment.id));
      commit(removeItems(current, discipline, ids), [], removedFileIds);
    },
  };
}
