// Личные домашние задания по дисциплинам: чистые операции над map вида
// { [discipline]: [{ id, text, done }] }. Без React и localStorage — логику
// можно покрыть тестами и переиспользовать. Невалидная операция возвращает
// исходный map по ссылке, чтобы хук не сохранял и не перерендеривал зря.

export const EMPTY_ITEMS = Object.freeze([]);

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

export function unfinishedCount(items) {
  return items.reduce((count, item) => (item.done ? count : count + 1), 0);
}

export function addItem(map, discipline, text, id) {
  const key = normalizeDiscipline(discipline);
  const value = typeof text === 'string' ? text.trim() : '';
  if (!key || !value || !id) return map;
  return { ...map, [key]: [...itemsOf(map, key), { id, text: value, done: false }] };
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
