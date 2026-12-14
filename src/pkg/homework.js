// Личные заметки-ДЗ по дисциплинам: чистые операции над map вида
// { [discipline]: [{ id, title?, text, done, attachments? }] }. title необязателен,
// text — тело заметки. Файлы хранятся отдельно (IndexedDB), здесь — только метаданные
// вложений. Без React и браузерных API — логику можно покрыть тестами и переиспользовать.
// Невалидная операция возвращает исходный map по ссылке, чтобы хук не сохранял
// и не перерендеривал зря.

export const EMPTY_ITEMS = Object.freeze([]);
export const EMPTY_ATTACHMENTS = Object.freeze([]);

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
  return items.reduce((count, item) => (item.done ? count : count + 1), 0);
}

// note = { title?, text }. Достаточно заполнить заголовок или тело — заметка
// с одним заголовком тоже валидна.
export function addItem(map, discipline, note, id, attachments = EMPTY_ATTACHMENTS) {
  const key = normalizeDiscipline(discipline);
  const title = typeof note?.title === 'string' ? note.title.trim() : '';
  const text = typeof note?.text === 'string' ? note.text.trim() : '';
  if (!key || !id || (!title && !text)) return map;
  const item = { id, text, done: false };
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

export function toggleItem(map, discipline, id) {
  const key = normalizeDiscipline(discipline);
  const items = map?.[key];
  if (!Array.isArray(items) || !items.some((item) => item.id === id)) return map;
  return {
    ...map,
    [key]: items.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
  };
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
