import { describe, it, expect } from 'vitest';
import {
  EMPTY_ITEMS,
  normalizeDiscipline,
  itemsOf,
  unfinishedCount,
  addItem,
  toggleItem,
  removeItem,
} from './homework.js';

describe('normalizeDiscipline', () => {
  it('обрезает пробелы по краям', () => {
    expect(normalizeDiscipline('  Высшая математика \n')).toBe('Высшая математика');
  });

  it('не строка -> пустая строка', () => {
    expect(normalizeDiscipline(null)).toBe('');
    expect(normalizeDiscipline(undefined)).toBe('');
    expect(normalizeDiscipline(42)).toBe('');
  });
});

describe('itemsOf', () => {
  it('для отсутствующей дисциплины возвращает стабильный пустой массив', () => {
    const map = {};
    expect(itemsOf(map, 'Программирование')).toBe(EMPTY_ITEMS);
    expect(itemsOf(map, 'Программирование')).toBe(itemsOf(map, 'Программирование'));
  });

  it('находит список по нормализованному ключу', () => {
    const items = [{ id: '1', text: 'Читать', done: false }];
    expect(itemsOf({ Программирование: items }, ' Программирование ')).toBe(items);
  });
});

describe('addItem', () => {
  const id = 'id-1';

  it('обрезает текст и ставит done: false', () => {
    const next = addItem({}, 'Физика', '  Лаба 3 ', id);
    expect(next).toEqual({ Физика: [{ id, text: 'Лаба 3', done: false }] });
  });

  it('дописывает в существующий список дисциплины', () => {
    const map = { Физика: [{ id: 'old', text: 'Лаба 2', done: true }] };
    const next = addItem(map, 'Физика', 'Лаба 3', id);
    expect(next.Физика).toHaveLength(2);
    expect(next.Физика[1]).toEqual({ id, text: 'Лаба 3', done: false });
  });

  it('игнорирует пустой текст и пустую дисциплину', () => {
    const map = {};
    expect(addItem(map, 'Физика', '   ', id)).toBe(map);
    expect(addItem(map, '  ', 'Лаба', id)).toBe(map);
  });

  it('не мутирует исходный map', () => {
    const map = { Физика: [{ id: 'old', text: 'Лаба 2', done: false }] };
    const copy = structuredClone(map);
    addItem(map, 'Физика', 'Лаба 3', id);
    expect(map).toEqual(copy);
  });
});

describe('toggleItem', () => {
  it('переключает только нужный id', () => {
    const map = {
      Физика: [
        { id: '1', text: 'Лаба 2', done: false },
        { id: '2', text: 'Лаба 3', done: false },
      ],
    };
    const next = toggleItem(map, 'Физика', '2');
    expect(next.Физика).toEqual([
      { id: '1', text: 'Лаба 2', done: false },
      { id: '2', text: 'Лаба 3', done: true },
    ]);
    expect(map.Физика[1].done).toBe(false);
  });

  it('неизвестный id -> тот же объект по ссылке', () => {
    const map = { Физика: [{ id: '1', text: 'Лаба 2', done: false }] };
    expect(toggleItem(map, 'Физика', 'nope')).toBe(map);
    expect(toggleItem(map, 'Химия', '1')).toBe(map);
  });
});

describe('removeItem', () => {
  const map = {
    Физика: [
      { id: '1', text: 'Лаба 2', done: false },
      { id: '2', text: 'Лаба 3', done: true },
    ],
    Химия: [{ id: '3', text: 'Задачи', done: false }],
  };

  it('удаляет пункт, оставляя остальные', () => {
    const next = removeItem(map, 'Физика', '1');
    expect(next.Физика).toEqual([{ id: '2', text: 'Лаба 3', done: true }]);
    expect(next.Химия).toEqual(map.Химия);
  });

  it('удаляет ключ дисциплины, когда список опустел', () => {
    const next = removeItem({ Химия: [{ id: '3', text: 'Задачи', done: false }] }, 'Химия', '3');
    expect(next).toEqual({});
    expect('Химия' in next).toBe(false);
  });

  it('неизвестный id -> тот же объект по ссылке', () => {
    expect(removeItem(map, 'Физика', 'nope')).toBe(map);
    expect(removeItem(map, 'Химия', '1')).toBe(map);
  });
});

describe('unfinishedCount', () => {
  it('считает только незавершённые', () => {
    expect(
      unfinishedCount([
        { id: '1', text: 'a', done: false },
        { id: '2', text: 'b', done: true },
        { id: '3', text: 'c', done: false },
      ]),
    ).toBe(2);
  });

  it('пустой список -> 0', () => {
    expect(unfinishedCount(EMPTY_ITEMS)).toBe(0);
  });
});
