// Личные записи по дисциплинам: чистые операции над map вида
// { [discipline]: [{ id, kind?, title?, text, createdAt, deadline?, archivedAt?, attachments? }] }.
// kind — вид записи: задание (по умолчанию) или заметка; у заметки нет чекбокса
// выполнения и дедлайна, поэтому она никогда не уходит в архив. title необязателен,
// text — тело записи, createdAt — момент создания, deadline — календарная дата
// «yyyy-mm-dd» (необязательно), archivedAt — момент выполнения (такие задания уходят
// в архив). Файлы хранятся отдельно (IndexedDB), здесь — только метаданные вложений.
// Без React и браузерных API — логику можно покрыть тестами и переиспользовать.
// Невалидная операция возвращает исходный map по ссылке, чтобы хук не сохранял и
// не перерендеривал зря.

export const EMPTY_ITEMS = Object.freeze([]);
export const EMPTY_ATTACHMENTS = Object.freeze([]);

export const ITEM_KIND_TASK = 'task';
export const ITEM_KIND_NOTE = 'note';
export const ITEM_FILTER_ALL = 'all';

// Физ-ра ставится поверх расписания и не приходит из CSV, поэтому у её записей
// нет названия дисциплины-ключа — используем постоянную подпись.
export const GYM_DISCIPLINE = 'Физ-ра';
const EMPTY_SEGMENTS = Object.freeze([]);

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

// Календарная дата «yyyy-mm-dd», существующая на самом деле (31.02 не пройдёт).
export function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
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

// Старые записи не знают о виде: всё, что не помечено заметкой, — задание.
export function itemKind(item) {
  return item?.kind === ITEM_KIND_NOTE ? ITEM_KIND_NOTE : ITEM_KIND_TASK;
}

export function isNote(item) {
  return item?.kind === ITEM_KIND_NOTE;
}

export function kindCounts(items) {
  let task = 0;
  let note = 0;
  for (const item of items || EMPTY_ITEMS) {
    if (isNote(item)) note += 1;
    else task += 1;
  }
  return { task, note };
}

// filter — 'all' | 'task' | 'note'. Для «все» отдаём исходный массив по ссылке,
// чтобы список не пересобирался без причины.
export function filterItems(items, filter) {
  if (filter === ITEM_KIND_NOTE) return items.filter(isNote);
  if (filter === ITEM_KIND_TASK) return items.filter((item) => !isNote(item));
  return items;
}

// Активные записи: задания без archivedAt и все заметки — у заметок чекбокса нет,
// поэтому в архив они не попадают.
export function unfinishedCount(items) {
  return items.reduce((count, item) => (item.archivedAt ? count : count + 1), 0);
}

// Дедлайн незавершённого задания приходится на конкретный день. По этому признаку
// в расписании синим подсвечивается только пара с дедлайном, а счётчик записей
// показывается всегда, независимо от дат. Заметки в подсветке не участвуют.
export function hasUnfinishedDeadlineOn(items, date) {
  if (typeof date !== 'string' || !date) return false;
  return items.some((item) => !item.archivedAt && !isNote(item) && item.deadline === date);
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

// note = { kind?, title?, text, deadline?, html? }. Достаточно заполнить заголовок
// или тело — запись с одним заголовком тоже валидна. html — размеченное тело из
// редактора (жирный, курсив, заголовки, чеклисты); text остаётся плоским для
// превью и поиска. createdAt пишем всегда: по нему в развёрнутой карточке
// показывается дата создания. Заметке дедлайн не нужен: она не участвует в
// подсветке пар, а хранить срок, который никогда не сработает, — обманка.
export function addItem(
  map,
  discipline,
  note,
  id,
  attachments = EMPTY_ATTACHMENTS,
  now = Date.now(),
) {
  const key = normalizeDiscipline(discipline);
  const title = typeof note?.title === 'string' ? note.title.trim() : '';
  const text = typeof note?.text === 'string' ? note.text.trim() : '';
  if (!key || !id || (!title && !text)) return map;
  const kind = note?.kind === ITEM_KIND_NOTE ? ITEM_KIND_NOTE : ITEM_KIND_TASK;
  const item = { id, text, createdAt: now };
  if (kind === ITEM_KIND_NOTE) item.kind = ITEM_KIND_NOTE;
  if (title) item.title = title;
  if (kind === ITEM_KIND_TASK && isDateKey(note?.deadline)) item.deadline = note.deadline;
  if (typeof note?.html === 'string' && note.html.trim()) item.html = note.html.trim();
  // Пустой список вложений не храним, чтобы данные оставались компактными.
  if (attachments.length) item.attachments = [...attachments];
  return { ...map, [key]: [...itemsOf(map, key), item] };
}

// Перестановка активных заданий перетаскиванием: toIndex — место среди активных
// (0..n-1), архивные всегда остаются хвостом списка. Отдельная функция нужна,
// потому что в массиве лежат и активные, и архивные записи.
export function moveItem(map, discipline, id, toIndex) {
  const key = normalizeDiscipline(discipline);
  const items = map?.[key];
  if (!Array.isArray(items)) return map;
  const active = items.filter((item) => !item.archivedAt);
  const fromIndex = active.findIndex((item) => item.id === id);
  if (fromIndex === -1) return map;
  const target = Math.max(0, Math.min(active.length - 1, Number(toIndex) || 0));
  if (fromIndex === target) return map;
  const reordered = [...active];
  const [moved] = reordered.splice(fromIndex, 1);
  reordered.splice(target, 0, moved);
  return {
    ...map,
    [key]: [...reordered, ...items.filter((item) => item.archivedAt)],
  };
}

// Полное обновление редактируемых полей записи. createdAt и archivedAt — это
// история, а не содержимое, поэтому сохраняются как есть. При переводе задания
// в заметку дедлайн убираем: у заметки нет выполнения, и срок терял бы смысл.
// Невалидную (пустую) запись не сохраняем и возвращаем исходный map по ссылке.
export function updateItem(map, discipline, id, note) {
  const key = normalizeDiscipline(discipline);
  const items = map?.[key];
  const item = items?.find((entry) => entry.id === id);
  if (!item) return map;
  const title = typeof note?.title === 'string' ? note.title.trim() : '';
  const text = typeof note?.text === 'string' ? note.text.trim() : '';
  if (!title && !text) return map;
  const kind = note?.kind === ITEM_KIND_NOTE ? ITEM_KIND_NOTE : ITEM_KIND_TASK;
  const attachments = Array.isArray(note?.attachments) ? note.attachments.filter(Boolean) : [];
  const next = { ...item, text };
  if (kind === ITEM_KIND_NOTE) next.kind = ITEM_KIND_NOTE;
  else delete next.kind;
  if (title) next.title = title;
  else delete next.title;
  if (kind === ITEM_KIND_TASK && isDateKey(note?.deadline)) next.deadline = note.deadline;
  else delete next.deadline;
  const html = typeof note?.html === 'string' ? note.html.trim() : '';
  if (html) next.html = html;
  else delete next.html;
  if (attachments.length) next.attachments = [...attachments];
  else delete next.attachments;
  const unchanged =
    itemKind(item) === kind &&
    next.title === item.title &&
    next.text === item.text &&
    next.deadline === item.deadline &&
    next.html === item.html &&
    sameAttachments(attachmentsOf(item), attachments);
  if (unchanged) return map;
  return { ...map, [key]: items.map((entry) => (entry.id === id ? next : entry)) };
}

function sameAttachments(prev, next) {
  if (prev.length !== next.length) return false;
  return prev.every((attachment, index) => {
    const other = next[index];
    return (
      attachment.id === other.id &&
      attachment.name === other.name &&
      attachment.type === other.type &&
      attachment.size === other.size &&
      attachment.offset === other.offset
    );
  });
}

// Тело задания — единый поток: текст и вложения идут в том порядке, в котором
// пользователь их вставил. Позиция вложения — offset в символах текста; у старых
// записей его нет, такие вложения считаются дописанными в конец. Функция общая
// для карточки и редактора, поэтому порядок в них всегда совпадает.
export function noteSegments(item) {
  const text = typeof item?.text === 'string' ? item.text : '';
  const attachments = attachmentsOf(item);
  if (!attachments.length) return text ? [{ type: 'text', text }] : EMPTY_SEGMENTS;
  const ordered = attachments
    .map((attachment, index) => {
      const rawOffset = Number.isFinite(attachment?.offset) ? Math.trunc(attachment.offset) : text.length;
      return {
        attachment,
        index,
        offset: Math.max(0, Math.min(text.length, rawOffset)),
      };
    })
    .sort((a, b) => a.offset - b.offset || a.index - b.index);
  const segments = [];
  let cursor = 0;
  for (const entry of ordered) {
    if (entry.offset > cursor) {
      segments.push({ type: 'text', text: text.slice(cursor, entry.offset) });
      cursor = entry.offset;
    }
    segments.push({ type: 'attachment', attachment: entry.attachment });
  }
  if (cursor < text.length) segments.push({ type: 'text', text: text.slice(cursor) });
  return segments;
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

// Удаление нескольких заданий одной операцией: из архива можно удалить выделенные
// или сразу все, и не хочется прогонять map через цепочку одиночных удалений.
export function removeItems(map, discipline, ids) {
  const key = normalizeDiscipline(discipline);
  const items = map?.[key];
  if (!Array.isArray(items) || !ids?.length) return map;
  const drop = new Set(ids);
  const rest = items.filter((item) => !drop.has(item.id));
  if (rest.length === items.length) return map;
  if (rest.length) return { ...map, [key]: rest };
  // Опустевший список дисциплины в хранилище не держим: удаляем и ключ.
  const next = { ...map };
  delete next[key];
  return next;
}

export function removeItem(map, discipline, id) {
  return removeItems(map, discipline, id ? [id] : []);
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
