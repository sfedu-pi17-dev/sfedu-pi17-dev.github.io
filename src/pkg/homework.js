// Личные задания по дисциплинам: чистые операции над map вида
// { [discipline]: [{ id, title?, text, archivedAt?, attachments? }] }. title необязателен,
// text — тело заметки, archivedAt — момент выполнения (такие задания уходят в архив).
// Файлы хранятся отдельно (IndexedDB), здесь — только метаданные вложений.
// Без React и браузерных API — логику можно покрыть тестами и переиспользовать.
// Невалидная операция возвращает исходный map по ссылке, чтобы хук не сохранял
// и не перерендеривал зря.

export const EMPTY_ITEMS = Object.freeze([]);
export const EMPTY_ATTACHMENTS = Object.freeze([]);

const DAY_MS = 24 * 60 * 60 * 1000;

// Сроки автоочистки архива. Значения хранятся в localStorage как ключи, поэтому
// пустые сроки не задаём: «месяц» — это 30 дней, а не календарный месяц.
export const ARCHIVE_RETENTION_MS = Object.freeze({
  immediate: 0,
  day: DAY_MS,
  week: 7 * DAY_MS,
  month: 30 * DAY_MS,
  twoMonths: 60 * DAY_MS,
  threeMonths: 90 * DAY_MS,
  sixMonths: 180 * DAY_MS,
  year: 365 * DAY_MS,
});

export const DEFAULT_ARCHIVE_RETENTION = 'month';

export const ARCHIVE_RETENTION_OPTIONS = Object.freeze([
  { value: 'immediate', label: 'Сразу' },
  { value: 'day', label: 'Через день' },
  { value: 'week', label: 'Через неделю' },
  { value: 'month', label: 'Через месяц' },
  { value: 'twoMonths', label: 'Через 2 месяца' },
  { value: 'threeMonths', label: 'Через 3 месяца' },
  { value: 'sixMonths', label: 'Через 6 месяцев' },
  { value: 'year', label: 'Через год' },
]);

export function isArchiveRetention(value) {
  return typeof value === 'string' && Object.hasOwn(ARCHIVE_RETENTION_MS, value);
}

export function retentionMs(value) {
  return isArchiveRetention(value) ? ARCHIVE_RETENTION_MS[value] : ARCHIVE_RETENTION_MS.month;
}

export function normalizeDiscipline(discipline) {
  return typeof discipline === 'string' ? discipline.trim() : '';
}

// Для отсутствующей дисциплины — одна и та же ссылка на пустой массив,
// чтобы потребитель не перерисовывался при каждом вызове.
export function itemsOf(map, discipline) {
  const key = normalizeDiscipline(discipline);
  if (!key) return EMPTY_ITEMS;
  const items = map?.[key];
  return Array.isArray(items) && items.length ? items : EMPTY_ITEMS;
}

export function attachmentsOf(item) {
  return Array.isArray(item?.attachments) && item.attachments.length
    ? item.attachments
    : EMPTY_ATTACHMENTS;
}

export function unfinishedCount(items) {
  return items.reduce((count, item) => (item.archivedAt ? count : count + 1), 0);
}

export function activeItems(items) {
  return items.some((item) => item.archivedAt)
    ? items.filter((item) => !item.archivedAt)
    : items;
}

export function archivedItems(items) {
  return items
    .filter((item) => item.archivedAt)
    .sort((a, b) => b.archivedAt - a.archivedAt);
}

// note = { title?, text }. Достаточно заполнить заголовок или тело — заметка
// с одним заголовком тоже валидна.
export function addItem(map, discipline, note, id, attachments = EMPTY_ATTACHMENTS) {
  const key = normalizeDiscipline(discipline);
  const title = typeof note?.title === 'string' ? note.title.trim() : '';
  const text = typeof note?.text === 'string' ? note.text.trim() : '';
  if (!key || !id || (!title && !text)) return map;
  const item = { id, text };
  if (title) item.title = title;
  // Пустой список вложений не храним, чтобы данные оставались компактными.
  if (attachments.length) item.attachments = [...attachments];
  return { ...map, [key]: [...itemsOf(map, key), item] };
}

// Прикрепить файлы к уже существующему заданию.
export function attachFiles(map, discipline, itemId, attachments) {
  const key = normalizeDiscipline(discipline);
  const items = map?.[key];
  if (!Array.isArray(items) || !attachments.length || !items.some((item) => item.id === itemId)) {
    return map;
  }
  return {
    ...map,
    [key]: items.map((item) =>
      item.id === itemId
        ? { ...item, attachments: [...attachmentsOf(item), ...attachments] }
        : item,
    ),
  };
}

export function removeAttachment(map, discipline, itemId, attachmentId) {
  const key = normalizeDiscipline(discipline);
  const items = map?.[key];
  const item = items?.find((entry) => entry.id === itemId);
  if (!item || !attachmentsOf(item).some((attachment) => attachment.id === attachmentId)) {
    return map;
  }
  return {
    ...map,
    [key]: items.map((entry) => {
      if (entry.id !== itemId) return entry;
      const rest = attachmentsOf(entry).filter((attachment) => attachment.id !== attachmentId);
      if (rest.length) return { ...entry, attachments: rest };
      const withoutAttachments = { ...entry };
      delete withoutAttachments.attachments;
      return withoutAttachments;
    }),
  };
}

// Выполнение задания: помечаем моментом времени, а сам перенос в архив делает
// экран (с задержкой и возможностью отменить).
export function archiveItem(map, discipline, id, now = Date.now()) {
  const key = normalizeDiscipline(discipline);
  const items = map?.[key];
  const item = items?.find((entry) => entry.id === id);
  if (!item || item.archivedAt) return map;
  return {
    ...map,
    [key]: items.map((entry) => (entry.id === id ? { ...entry, archivedAt: now } : entry)),
  };
}

// Возврат из архива: снимаем отметку выполнения, задание снова становится активным.
export function restoreItem(map, discipline, id) {
  const key = normalizeDiscipline(discipline);
  const items = map?.[key];
  const item = items?.find((entry) => entry.id === id);
  if (!item || !item.archivedAt) return map;
  return {
    ...map,
    [key]: items.map((entry) => {
      if (entry.id !== id) return entry;
      const restored = { ...entry };
      delete restored.archivedAt;
      return restored;
    }),
  };
}

// Удаляет из архива задания, пролежавшие дольше выбранного срока. «Сразу» —
// нулевой срок, поэтому только что выполненное задание убирается немедленно.
export function pruneArchive(map, retention = DEFAULT_ARCHIVE_RETENTION, now = Date.now()) {
  const cutoff = now - retentionMs(retention);
  let changed = false;
  const next = {};
  for (const [discipline, items] of Object.entries(map || {})) {
    const kept = items.filter((item) => !item.archivedAt || item.archivedAt > cutoff);
    if (kept.length !== items.length) changed = true;
    if (kept.length) next[discipline] = kept;
  }
  return changed ? next : map;
}

export function removeItem(map, discipline, id) {
  const key = normalizeDiscipline(discipline);
  const items = map?.[key];
  if (!Array.isArray(items) || !items.some((item) => item.id === id)) return map;
  const rest = items.filter((item) => item.id !== id);
  if (rest.length) return { ...map, [key]: rest };
  // Опустевший список дисциплины в хранилище не держим: удаляем и ключ.
  const next = { ...map };
  delete next[key];
  return next;
}

// Размер вложения для подписи рядом с именем файла.
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} КБ`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} МБ`;
}
