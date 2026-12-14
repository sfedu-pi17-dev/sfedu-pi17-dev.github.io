import { useState } from 'react';
import { loadHomework, saveHomework } from '@/pkg/storage.js';
import {
  itemsOf,
  unfinishedCount,
  addItem,
  toggleItem,
  removeItem,
} from '@/pkg/homework.js';

function makeId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// Домашние задания пользователя: map «дисциплина -> список заданий» в localStorage.
// commit сравнивает результат операции с текущим map по ссылке: невалидные операции
// (пустой текст, неизвестный id) возвращают тот же объект, и мы не пишем зря.
export function useHomework() {
  const [map, setMap] = useState(loadHomework);

  const commit = (next) => {
    if (next === map) return;
    setMap(next);
    saveHomework(next);
  };

  return {
    itemsFor: (discipline) => itemsOf(map, discipline),
    unfinishedFor: (discipline) => unfinishedCount(itemsOf(map, discipline)),
    add: (discipline, text) => commit(addItem(map, discipline, text, makeId())),
    toggle: (discipline, id) => commit(toggleItem(map, discipline, id)),
    remove: (discipline, id) => commit(removeItem(map, discipline, id)),
  };
}
