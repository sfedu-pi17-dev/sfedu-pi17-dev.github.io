import { useEffect, useRef, useState } from 'react';
import {
  loadHomework,
  persistHomework,
  loadArchiveRetention,
  saveArchiveRetention,
} from '@/pkg/storage.js';
import {
  isArchiveRetention,
  itemsOf,
  unfinishedCount,
  archivedItems,
  addItem,
  moveItem,
  attachFiles,
  removeAttachment as removeAttachmentFromMap,
  archiveItem,
  restoreItem,
  pruneArchive,
  removeItem,
  removeItems,
  attachmentsOf,
} from '@/pkg/homework.js';

function makeId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function makeAttachments(files) {
  return files.map((file) => ({
    id: makeId(),
    name: file.name,
    type: file.type || '',
    size: file.size || 0,
  }));
}

// Метаданные вложения и сам blob пишем вместе: id один и тот же, поэтому файл
// всегда доступен по ссылке из задания.
function makeFileRecords(files, attachments) {
  return files.map((file, index) => ({ ...attachments[index], blob: file }));
}

function attachmentIds(map) {
  const ids = [];
  for (const items of Object.values(map || {})) {
    for (const item of items) {
      for (const attachment of attachmentsOf(item)) ids.push(attachment.id);
    }
  }
  return ids;
}

// Файлы удалённых заданий (например, вычищенных из архива) держать в IndexedDB незачем.
function removedAttachmentIds(prev, next) {
  const kept = new Set(attachmentIds(next));
  return attachmentIds(prev).filter((id) => !kept.has(id));
}

// Домашние задания пользователя: map «дисциплина -> список заданий» в IndexedDB.
// Загрузка асинхронная; до её завершения список пуст, а операции применяются к
// уже загруженному состоянию. commit сравнивает результат по ссылке: невалидные
// операции возвращают тот же map, и мы не пишем зря.
export function useHomework() {
  const [map, setMap] = useState(() => ({}));
  // Источник истины для операций: у отложенных действий (архивация с трёхсекундной
  // полоской) замыкание может быть из старого рендера, и два таких действия,
  // посчитанные от одного map, затёрли бы результат друг друга. Ref всегда
  // содержит последнее состояние, даже если рендер ещё не произошёл.
  const mapRef = useRef(map);
  const [retention, setRetentionState] = useState(loadArchiveRetention);
  // Срок нужен и асинхронной загрузке (она может завершиться уже после смены
  // настройки), поэтому храним его в ref и обновляем эффектом, а не в рендере.
  const retentionRef = useRef(retention);
  useEffect(() => {
    retentionRef.current = retention;
  }, [retention]);

  useEffect(() => {
    let cancelled = false;
    loadHomework().then((loadedMap) => {
      if (cancelled) return;
      const pruned = pruneArchive(loadedMap, retentionRef.current);
      mapRef.current = pruned;
      setMap(pruned);
      if (pruned !== loadedMap) {
        void persistHomework(pruned, [], removedAttachmentIds(loadedMap, pruned));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const commit = (next, files = [], removedFileIds = []) => {
    if (next === mapRef.current) return;
    mapRef.current = next;
    setMap(next);
    void persistHomework(next, files, removedFileIds);
  };

  // Срок меняется только из меню, поэтому чистим архив прямо в обработчике,
  // а не эффектом: заодно сразу убираем файлы удалённых заданий.
  const setRetention = (value) => {
    if (!isArchiveRetention(value) || value === retention) return;
    saveArchiveRetention(value);
    setRetentionState(value);
    const current = mapRef.current;
    const pruned = pruneArchive(current, value);
    if (pruned !== current) {
      mapRef.current = pruned;
      setMap(pruned);
      void persistHomework(pruned, [], removedAttachmentIds(current, pruned));
    }
  };

  return {
    retention,
    setRetention,
    itemsFor: (discipline) => itemsOf(map, discipline),
    archivedFor: (discipline) => archivedItems(itemsOf(map, discipline)),
    unfinishedFor: (discipline) => unfinishedCount(itemsOf(map, discipline)),
    add: (discipline, title, text, files = [], deadline = '') => {
      const attachments = makeAttachments(files);
      const next = addItem(mapRef.current, discipline, { title, text, deadline }, makeId(), attachments);
      commit(next, makeFileRecords(files, attachments));
    },
    reorder: (discipline, id, toIndex) => commit(moveItem(mapRef.current, discipline, id, toIndex)),
    attach: (discipline, itemId, files = []) => {
      const attachments = makeAttachments(files);
      const next = attachFiles(mapRef.current, discipline, itemId, attachments);
      commit(next, makeFileRecords(files, attachments));
    },
    removeAttachment: (discipline, itemId, attachmentId) => {
      commit(removeAttachmentFromMap(mapRef.current, discipline, itemId, attachmentId), [], [attachmentId]);
    },
    archive: (discipline, id) => {
      const current = mapRef.current;
      const archived = archiveItem(current, discipline, id);
      const next = pruneArchive(archived, retentionRef.current);
      commit(next, [], removedAttachmentIds(current, next));
    },
    restore: (discipline, id) => commit(restoreItem(mapRef.current, discipline, id)),
    remove: (discipline, id) => {
      const current = mapRef.current;
      const item = itemsOf(current, discipline).find((entry) => entry.id === id);
      const removedFileIds = attachmentsOf(item).map((attachment) => attachment.id);
      commit(removeItem(current, discipline, id), [], removedFileIds);
    },
    // Пакетное удаление (выделенные в архиве, «удалить все»): файлы всех
    // удалённых заданий убираем одним проходом, чтобы не осиротить blob'ы.
    removeMany: (discipline, ids) => {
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
