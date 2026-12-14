// Работа со стором: кэш расписания в localStorage.
// При открытии страницы сначала показываем сохранённые данные, а свежие
// подтягиваем асинхронно в фоне. Храним версию схемы (envelope): если версия
// в localStorage не совпадает с текущей схемой — кэш несовместим, очищаем
// и работаем как будто его нет. Версия схемы не меняется от деплоя,
// поэтому обновление фронта не стирает расписание у офлайн-пользователя.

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

// Личные домашние задания по дисциплинам: { [discipline]: [{ id, text, done }] }.
// Это пользовательские данные, а не кэш расписания, поэтому свой ключ и без envelope:
// SCHEMA_VERSION расписания их не затрагивает. Пустой объект в хранилище не держим.
const HOMEWORK_KEY = 'sfedu.homework';

export function loadHomework() {
  try {
    const raw = localStorage.getItem(HOMEWORK_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result = {};
    for (const [rawKey, rawItems] of Object.entries(parsed)) {
      const key = rawKey.trim();
      if (!key || !Array.isArray(rawItems)) continue;
      const items = [];
      for (const item of rawItems) {
        if (!item || typeof item !== 'object') continue;
        const id = typeof item.id === 'string' ? item.id.trim() : '';
        const text = typeof item.text === 'string' ? item.text.trim() : '';
        if (!id || !text) continue;
        items.push({ id, text, done: !!item.done });
      }
      if (items.length) result[key] = items;
    }
    return result;
  } catch {
    return {};
  }
}

export function saveHomework(map) {
  try {
    if (map && Object.keys(map).length) localStorage.setItem(HOMEWORK_KEY, JSON.stringify(map));
    else localStorage.removeItem(HOMEWORK_KEY);
  } catch {
    // приватный режим / переполнение хранилища — игнорируем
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