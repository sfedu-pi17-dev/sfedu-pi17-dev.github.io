// Данные в хранилище браузера и их очистка по категориям. Кэш расписания и
// офлайн-оболочка восстановимы, пометки пар и личные записи — нет: экран памяти
// показывает, что можно удалить безопасно.

import { attachmentsOf, formatFileSize, removedAttachmentIds } from './records';
import {
  clearHomeworkData,
  clearScheduleCache,
  clearSchedulePreferences,
  loadDeselectedPairs,
  loadDisabledExtraDisciplines,
  loadGymPairs,
  loadHomeworkFiles,
  loadRecords,
  persistRecords,
} from './storage';
import type { RecordsMap } from './types';

export type MemoryCategoryId =
  'scheduleCache' | 'appShell' | 'schedulePrefs' | 'homework' | 'archive';

export type MemoryParts = Record<MemoryCategoryId, number>;

export type MemoryCategoryMeta = {
  label: string;
  description: string;
  safe: boolean;
  color: string;
};

export type MemoryCategory = MemoryCategoryMeta & {
  id: MemoryCategoryId;
  size: number;
  fraction: number;
  percent: number;
  percentLabel: string;
};

export type RingStop = { color: string; from: number; to: number };

export const MEMORY_CATEGORY_ORDER: readonly MemoryCategoryId[] = [
  'scheduleCache',
  'appShell',
  'schedulePrefs',
  'homework',
  'archive',
];

export const MEMORY_CATEGORY_META: Readonly<Record<MemoryCategoryId, MemoryCategoryMeta>> =
  Object.freeze({
    scheduleCache: {
      label: 'Кэш расписания',
      description: 'Можно удалить: загрузится заново из интернета',
      safe: true,
      color: 'var(--memory-series-cache)',
    },
    appShell: {
      label: 'Офлайн-кэш приложения',
      description: 'Можно удалить: офлайн-режим восстановится после запуска с интернетом',
      safe: true,
      color: 'var(--memory-series-shell)',
    },
    schedulePrefs: {
      label: 'Мои пары',
      description: 'Хранится только на устройстве: физра, «не ходить», добор',
      safe: false,
      color: 'var(--memory-series-prefs)',
    },
    homework: {
      label: 'Домашние задания',
      description: 'Активные задания и вложения хранятся только на устройстве',
      safe: false,
      color: 'var(--memory-series-homework)',
    },
    archive: {
      label: 'Архив',
      description: 'Выполненные задания с вложениями',
      safe: false,
      color: 'var(--memory-series-archive)',
    },
  });

export function formatStorageSize(bytes: unknown): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  return formatFileSize(bytes);
}

export function buildMemoryCategories(parts: MemoryParts): MemoryCategory[] {
  const total = MEMORY_CATEGORY_ORDER.reduce((sum, id) => sum + Math.max(0, parts[id] || 0), 0);
  return MEMORY_CATEGORY_ORDER.map((id) => {
    const size = Math.max(0, parts[id] || 0);
    const fraction = total ? size / total : 0;
    // 100% — только когда категория и есть вся память устройства. Иначе округление
    // показывало бы «100%» рядом с другими ненулевыми сегментами.
    const percent = total > 0 && size === total ? 100 : Math.min(99, Math.round(fraction * 100));
    return {
      ...MEMORY_CATEGORY_META[id],
      id,
      size,
      fraction,
      percent,
      percentLabel: size <= 0 ? '0%' : fraction < 0.01 ? '<1%' : `${percent}%`,
    };
  });
}

export function ringStops(categories: MemoryCategory[]): RingStop[] {
  const stops: RingStop[] = [];
  let from = 0;
  for (const category of categories) {
    if (category.fraction <= 0) continue;
    const to = from + category.fraction * 100;
    stops.push({ color: category.color, from, to });
    from = to;
  }
  return stops;
}

export function memoryTotal(parts: MemoryParts): number {
  return MEMORY_CATEGORY_ORDER.reduce((sum, id) => sum + Math.max(0, parts[id] || 0), 0);
}

function textSize(value: string | null): number {
  return value ? new Blob([value]).size : 0;
}

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Пустые списки не занимают места: storage.ts удаляет ключ, когда список пуст,
// поэтому JSON.stringify([]) в счётчик не идёт.
function listSize(items: unknown[]): number {
  return items.length ? textSize(JSON.stringify(items)) : 0;
}

async function measureSchedulePrefs(): Promise<number> {
  return (
    listSize(loadDeselectedPairs()) +
    listSize(loadGymPairs()) +
    listSize(loadDisabledExtraDisciplines())
  );
}

async function measureAppShell(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  let total = 0;
  try {
    const names = await caches.keys();
    for (const name of names) {
      if (!name.startsWith('workbox-precache')) continue;
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const response = await cache.match(request);
        if (!response) continue;
        total += (await response.clone().blob()).size;
      }
    }
  } catch {
    return 0;
  }
  return total;
}

function mapSize(map: RecordsMap): number {
  return Object.keys(map).length ? textSize(JSON.stringify(map)) : 0;
}

// Делит записи на активные и архивные, а вложения — по тем записям, где они
// ещё встречаются: файл, оставшийся только в архиве, относится к архиву.
function splitByArchive(records: RecordsMap): {
  active: RecordsMap;
  archive: RecordsMap;
  activeFiles: Set<string>;
  archiveFiles: Set<string>;
} {
  const active: RecordsMap = {};
  const archive: RecordsMap = {};
  const activeFiles = new Set<string>();
  const archiveFiles = new Set<string>();
  for (const [discipline, items] of Object.entries(records)) {
    const activeItems = items.filter((item) => !item.archivedAt);
    const archivedItems = items.filter((item) => item.archivedAt);
    for (const item of activeItems) {
      for (const attachment of attachmentsOf(item)) activeFiles.add(attachment.id);
    }
    for (const item of archivedItems) {
      for (const attachment of attachmentsOf(item)) archiveFiles.add(attachment.id);
    }
    if (activeItems.length) active[discipline] = activeItems;
    if (archivedItems.length) archive[discipline] = archivedItems;
  }
  return { active, archive, activeFiles, archiveFiles };
}

export type DisciplineMemory = { discipline: string; size: number; records: number };

// Разбивка памяти заданий или архива по дисциплинам для диаграммы. Вложения
// учитываются один раз — за той дисциплиной, которая встретилась первой, а файл,
// оставшийся у активной записи, в архив не попадает (как и в measureHomework).
export async function measureDisciplineMemory(
  category: 'homework' | 'archive',
): Promise<DisciplineMemory[]> {
  try {
    const [records, files] = await Promise.all([loadRecords(), loadHomeworkFiles()]);
    const split = splitByArchive(records);
    const sizeById = new Map(files.map((file) => [file.id, file.size || 0]));
    const used = new Set<string>();
    const result: DisciplineMemory[] = [];
    for (const [discipline, items] of Object.entries(records)) {
      const selected = items.filter((item) =>
        category === 'homework' ? !item.archivedAt : Boolean(item.archivedAt),
      );
      if (!selected.length) continue;
      // Считаем в том же виде, что и measureHomework: с ключом дисциплины, иначе
      // сумма по дисциплинам не сойдётся с размером категории.
      let size = textSize(JSON.stringify({ [discipline]: selected }));
      for (const item of selected) {
        for (const attachment of attachmentsOf(item)) {
          if (used.has(attachment.id)) continue;
          if (category === 'archive' && split.activeFiles.has(attachment.id)) continue;
          used.add(attachment.id);
          size += sizeById.get(attachment.id) ?? 0;
        }
      }
      result.push({ discipline, size, records: selected.length });
    }
    return result.sort((a, b) => b.size - a.size);
  } catch {
    return [];
  }
}

// Удаляет одну дисциплину из развёрнутого списка: только записи выбранной
// категории (активные или архивные), остальные остаются. Вложения уходят, когда
// на них больше не ссылается ни одна запись.
export async function clearDisciplineCategory(
  discipline: string,
  category: 'homework' | 'archive',
): Promise<void> {
  const records = await loadRecords();
  if (!records[discipline]?.length) return;
  const next: RecordsMap = {};
  for (const [name, items] of Object.entries(records)) {
    const kept =
      name === discipline
        ? items.filter((item) =>
            category === 'homework' ? Boolean(item.archivedAt) : !item.archivedAt,
          )
        : items;
    if (kept.length) next[name] = kept;
  }
  await persistRecords(next, [], removedAttachmentIds(records, next));
}

async function measureHomework(): Promise<{ active: number; archive: number }> {
  try {
    const [records, files] = await Promise.all([loadRecords(), loadHomeworkFiles()]);
    const split = splitByArchive(records);
    let activeSize = 0;
    let archiveSize = 0;
    for (const file of files) {
      const size = file.size || 0;
      if (split.archiveFiles.has(file.id) && !split.activeFiles.has(file.id)) archiveSize += size;
      else activeSize += size;
    }
    return {
      active: mapSize(split.active) + activeSize,
      archive: mapSize(split.archive) + archiveSize,
    };
  } catch {
    return { active: 0, archive: 0 };
  }
}

export async function measureMemory(): Promise<MemoryParts> {
  const [appShell, schedulePrefs, homework] = await Promise.all([
    measureAppShell(),
    measureSchedulePrefs(),
    measureHomework(),
  ]);
  return {
    scheduleCache: textSize(readKey('sfedu.schedule')),
    appShell,
    schedulePrefs,
    homework: homework.active,
    archive: homework.archive,
  };
}

async function deleteCaches(predicate: (name: string) => boolean): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const names = await caches.keys();
    await Promise.all(names.filter(predicate).map((name) => caches.delete(name)));
  } catch {
    // приватный режим / квота — категория просто останется в списке
  }
}

// Кнопка «Очистить все»: та же очистка, что и у каждой категории по отдельности.
export async function clearAllMemory(): Promise<void> {
  for (const id of MEMORY_CATEGORY_ORDER) await clearMemoryCategory(id);
}

export async function clearMemoryCategory(id: MemoryCategoryId): Promise<void> {
  switch (id) {
    case 'scheduleCache':
      clearScheduleCache();
      await deleteCaches((name) => name === 'schedule-csv-v1');
      return;
    case 'appShell':
      await deleteCaches((name) => name.startsWith('workbox-precache'));
      return;
    case 'schedulePrefs':
      clearSchedulePreferences();
      return;
    case 'homework':
      await clearHomeworkData();
      return;
    case 'archive': {
      const records = await loadRecords();
      const next: RecordsMap = {};
      for (const [discipline, items] of Object.entries(records)) {
        const kept = items.filter((item) => !item.archivedAt);
        if (kept.length) next[discipline] = kept;
      }
      // Файл, который остался ещё и в активной записи, из хранилища не удаляем.
      await persistRecords(next, [], removedAttachmentIds(records, next));
    }
  }
}
