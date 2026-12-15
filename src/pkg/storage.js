// Работа со стором: кэш расписания в localStorage.
// При открытии страницы сначала показываем сохранённые данные, а свежие
// подтягиваем асинхронно в фоне. Храним версию схемы (envelope): если версия
// в localStorage не совпадает с текущей схемой — кэш несовместим, очищаем
// и работаем как будто его нет. Версия схемы не меняется от деплоя,
// поэтому обновление фронта не стирает расписание у офлайн-пользователя.

import {
  DEFAULT_ARCHIVE_RETENTION,
  isArchiveRetention,
  isDateKey,
  ITEM_KIND_NOTE,
} from './records.js';

const STORAGE_KEY = 'sfedu.schedule';
// Версия ФОРМАТА кэша (схема данных), а не сборки. Растёт только при изменении структуры
// записей; деплой больше не стирает расписание у офлайн-пользователя.
const SCHEMA_VERSION = 1;

export function loadScheduleCache() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      parsed.version === SCHEMA_VERSION &&
      Array.isArray(parsed.data)
    ) {
      return parsed.data;
    }
    // Несовместимый или старый формат (голый массив) — очистить и работать без кэша.
    localStorage.removeItem(STORAGE_KEY);
    return [];
  } catch {
    return [];
  }
}

export function saveScheduleCache(schedule) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, data: schedule }));
  } catch {
    // приватный режим / переполнение хранилища — игнорируем
  }
}

// Пары, на которые НЕ ходим (исключённые) — список ключей «неделя|день|номер». По умолчанию
// пара считается посещаемой, поэтому храним только «не ходить». Это пользовательское
// предпочтение отдельно от кэша расписания, поэтому свой ключ и без envelope-версии.
// Пустой список не храним.
const DESELECTED_PAIRS_KEY = 'sfedu.deselectedPairs';

export function loadDeselectedPairs() {
  try {
    const raw = localStorage.getItem(DESELECTED_PAIRS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDeselectedPairs(keys) {
  try {
    if (keys.length) localStorage.setItem(DESELECTED_PAIRS_KEY, JSON.stringify(keys));
    else localStorage.removeItem(DESELECTED_PAIRS_KEY);
  } catch {
    // приватный режим / переполнение хранилища — игнорируем
  }
}

// Пользовательская физ-ра, вставленная в слоты — список ключей «неделя|день|номер».
// Это отдельный слой поверх расписания, независимый от «не ходить». Свой ключ, без envelope.
const GYM_KEY = 'sfedu.gymPairs';

export function loadGymPairs() {
  try {
    const raw = localStorage.getItem(GYM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGymPairs(keys) {
  try {
    if (keys.length) localStorage.setItem(GYM_KEY, JSON.stringify(keys));
    else localStorage.removeItem(GYM_KEY);
  } catch {
    // приватный режим / переполнение хранилища — игнорируем
  }
}

// Дисциплины, доборные пары которых пользователь выключил. Храним названия дисциплин, а не
// слоты: выключение действует на все пары этой дисциплины (обе недели, все дни и подгруппы).
// Отдельный ключ, без envelope — это пользовательское предпочтение, а не кэш расписания.
const DISABLED_EXTRA_DISCIPLINES_KEY = 'sfedu.disabledExtraDisciplines';

export function loadDisabledExtraDisciplines() {
  try {
    const raw = localStorage.getItem(DISABLED_EXTRA_DISCIPLINES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDisabledExtraDisciplines(names) {
  try {
    if (names.length) localStorage.setItem(DISABLED_EXTRA_DISCIPLINES_KEY, JSON.stringify(names));
    else localStorage.removeItem(DISABLED_EXTRA_DISCIPLINES_KEY);
  } catch {
    // приватный режим / переполнение хранилища — игнорируем
  }
}

// Включены ли записи по дисциплинам. По умолчанию выключено; включается из меню настроек.
// Отдельный ключ, без envelope — предпочтение пользователя.
// Имя ключа оставлено старым: смена строки потеряла бы настройку у пользователей.
const RECORDS_ENABLED_KEY = 'sfedu.homeworkEnabled';

export function loadRecordsEnabled() {
  try {
    return localStorage.getItem(RECORDS_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveRecordsEnabled(enabled) {
  try {
    if (enabled) localStorage.setItem(RECORDS_ENABLED_KEY, 'true');
    else localStorage.removeItem(RECORDS_ENABLED_KEY);
  } catch {
    // приватный режим / переполнение хранилища — игнорируем
  }
}

// Срок хранения выполненных заданий в архиве. Значение — ключ из ARCHIVE_RETENTION_MS;
// по умолчанию месяц, поэтому отсутствующий или испорченный ключ не ломает настройку.
const RECORDS_ARCHIVE_RETENTION_KEY = 'sfedu.homeworkArchiveRetention';

export function loadArchiveRetention() {
  try {
    const raw = localStorage.getItem(RECORDS_ARCHIVE_RETENTION_KEY);
    return isArchiveRetention(raw) ? raw : DEFAULT_ARCHIVE_RETENTION;
  } catch {
    return DEFAULT_ARCHIVE_RETENTION;
  }
}

export function saveArchiveRetention(value) {
  try {
    if (isArchiveRetention(value)) {
      localStorage.setItem(RECORDS_ARCHIVE_RETENTION_KEY, value);
    } else {
      localStorage.removeItem(RECORDS_ARCHIVE_RETENTION_KEY);
    }
  } catch {
    // приватный режим / переполнение хранилища — игнорируем
  }
}

// Личные записи по дисциплинам и прикреплённые к ним файлы — в IndexedDB:
// blob'ы не помещаются в localStorage (лимит ~5 МБ и только строки). Это пользовательские
// данные, а не кэш расписания, поэтому своя БД и без envelope: SCHEMA_VERSION их не затрагивает.
// Две таблицы в одной БД: disciplines (ключ — название дисциплины) и files (ключ — id вложения).
// Имя БД оставлено старым: переименование создало бы новую пустую БД и потеряло записи.
const RECORDS_DB_NAME = 'sfedu.homework';
const RECORDS_DB_VERSION = 1;
const RECORDS_DISCIPLINES_STORE = 'disciplines';
const RECORDS_FILES_STORE = 'files';

function openRecordsDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(RECORDS_DB_NAME, RECORDS_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(RECORDS_DISCIPLINES_STORE)) {
        db.createObjectStore(RECORDS_DISCIPLINES_STORE, { keyPath: 'discipline' });
      }
      if (!db.objectStoreNames.contains(RECORDS_FILES_STORE)) {
        db.createObjectStore(RECORDS_FILES_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function sanitizeAttachment(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !name) return null;
  const attachment = {
    id,
    name,
    type: typeof raw.type === 'string' ? raw.type : '',
    size: Number.isFinite(raw.size) && raw.size >= 0 ? raw.size : 0,
  };
  // Позиция вложения в тексте (см. noteSegments); у старых записей её нет.
  if (Number.isFinite(raw.offset) && raw.offset >= 0) attachment.offset = Math.trunc(raw.offset);
  return attachment;
}

function sanitizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  if (!id || (!title && !text)) return null;
  const item = { id, text };
  // Задание — это отсутствие kind, поэтому храним только заметку: старые записи
  // без поля остаются заданиями и миграции не требуют.
  if (raw.kind === ITEM_KIND_NOTE) item.kind = ITEM_KIND_NOTE;
  if (title) item.title = title;
  if (typeof raw.html === 'string' && raw.html.trim()) item.html = raw.html.trim();
  if (Number.isFinite(raw.createdAt) && raw.createdAt > 0) item.createdAt = raw.createdAt;
  if (isDateKey(raw.deadline)) item.deadline = raw.deadline;
  if (Number.isFinite(raw.archivedAt) && raw.archivedAt > 0) item.archivedAt = raw.archivedAt;
  if (Array.isArray(raw.attachments)) {
    const attachments = raw.attachments.map(sanitizeAttachment).filter(Boolean);
    if (attachments.length) item.attachments = attachments;
  }
  return item;
}

export async function loadRecords() {
  try {
    const db = await openRecordsDb();
    try {
      const tx = db.transaction(RECORDS_DISCIPLINES_STORE, 'readonly');
      const records = await requestResult(tx.objectStore(RECORDS_DISCIPLINES_STORE).getAll());
      const result = {};
      for (const record of records) {
        const discipline = typeof record?.discipline === 'string' ? record.discipline.trim() : '';
        if (!discipline || !Array.isArray(record?.items)) continue;
        const items = record.items.map(sanitizeItem).filter(Boolean);
        if (items.length) result[discipline] = items;
      }
      return result;
    } finally {
      db.close();
    }
  } catch {
    return {};
  }
}

// Сохранение целого map плюс blob'ов и удаление файлов — одной транзакцией,
// чтобы задание никогда не ссылалось на ещё не записанный файл (и наоборот).
export async function persistRecords(map, files = [], removedFileIds = []) {
  try {
    const db = await openRecordsDb();
    try {
      const tx = db.transaction([RECORDS_DISCIPLINES_STORE, RECORDS_FILES_STORE], 'readwrite');
      const disciplines = tx.objectStore(RECORDS_DISCIPLINES_STORE);
      const fileStore = tx.objectStore(RECORDS_FILES_STORE);
      // Данных мало, поэтому список дисциплин переписываем целиком: так удалённые
      // дисциплины не остаются в БД.
      disciplines.clear();
      for (const [discipline, items] of Object.entries(map)) {
        disciplines.put({ discipline, items });
      }
      for (const file of files) fileStore.put(file);
      for (const id of removedFileIds) fileStore.delete(id);
      await transactionDone(tx);
    } finally {
      db.close();
    }
  } catch {
    // приватный режим / квота — не роняем UI
  }
}

export async function loadRecordFile(id) {
  try {
    const db = await openRecordsDb();
    try {
      const tx = db.transaction(RECORDS_FILES_STORE, 'readonly');
      return (await requestResult(tx.objectStore(RECORDS_FILES_STORE).get(id))) || null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

// Версия «что нового», которую пользователь уже подтвердил. Пишем её при нажатии «ОК»,
// чтобы модалка не показывалась повторно на тот же релиз. Отдельный ключ, без envelope.
const WHATS_NEW_KEY = 'sfedu.whatsNewVersion';

export function loadSeenVersion() {
  try {
    return localStorage.getItem(WHATS_NEW_KEY) || null;
  } catch {
    return null;
  }
}

export function saveSeenVersion(version) {
  try {
    localStorage.setItem(WHATS_NEW_KEY, version);
  } catch {
    // приватный режим / переполнение хранилища — игнорируем
  }
}
