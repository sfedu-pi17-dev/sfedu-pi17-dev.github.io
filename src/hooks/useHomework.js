import { useEffect, useState } from 'react';
import { loadHomework, persistHomework } from '@/pkg/storage.js';
import {
  itemsOf,
  unfinishedCount,
  addItem,
  attachFiles,
  removeAttachment as removeAttachmentFromMap,
  toggleItem,
  removeItem,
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

// Домашние задания пользователя: map «дисциплина -> список заданий» в IndexedDB.
// Загрузка асинхронная; до её завершения список пуст, а операции применяются к
// уже загруженному состоянию. commit сравнивает результат по ссылке: невалидные
// операции возвращают тот же map, и мы не пишем зря.
export function useHomework() {
  const [map, setMap] = useState(() => ({}));

  useEffect(() => {
    let cancelled = false;
    loadHomework().then((loaded) => {
      if (!cancelled) setMap(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const commit = (next, files = [], removedFileIds = []) => {
    if (next === map) return;
    setMap(next);
    void persistHomework(next, files, removedFileIds);
  };

  return {
    itemsFor: (discipline) => itemsOf(map, discipline),
    unfinishedFor: (discipline) => unfinishedCount(itemsOf(map, discipline)),
    add: (discipline, title, text, files = []) => {
      const attachments = makeAttachments(files);
      const next = addItem(map, discipline, { title, text }, makeId(), attachments);
      commit(next, makeFileRecords(files, attachments));
    },
    attach: (discipline, itemId, files = []) => {
      const attachments = makeAttachments(files);
      const next = attachFiles(map, discipline, itemId, attachments);
      commit(next, makeFileRecords(files, attachments));
    },
    removeAttachment: (discipline, itemId, attachmentId) => {
      commit(removeAttachmentFromMap(map, discipline, itemId, attachmentId), [], [attachmentId]);
    },
    toggle: (discipline, id) => commit(toggleItem(map, discipline, id)),
    remove: (discipline, id) => {
      const item = itemsOf(map, discipline).find((entry) => entry.id === id);
      const removedFileIds = attachmentsOf(item).map((attachment) => attachment.id);
      commit(removeItem(map, discipline, id), [], removedFileIds);
    },
  };
}
