import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import 'fake-indexeddb/auto';
import {
  loadScheduleCache,
  saveScheduleCache,
  loadDeselectedPairs,
  saveDeselectedPairs,
  loadGymPairs,
  saveGymPairs,
  loadDisabledExtraDisciplines,
  saveDisabledExtraDisciplines,
  loadHomeworkEnabled,
  saveHomeworkEnabled,
  loadHomework,
  persistHomework,
  loadHomeworkFile,
} from './storage.js';

// Мок localStorage поднимаем на уровень модуля, чтобы оба describe (кэш и выбор
// иностранной пары) делили один и тот же изолированный стор.
function createStorageMock() {
  let store = {};
  return {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => {
      store[k] = String(v);
    },
    removeItem: (k) => {
      delete store[k];
    },
  };
}

function deleteHomeworkDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('sfedu.homework');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

beforeEach(async () => {
  globalThis.localStorage = createStorageMock();
  await deleteHomeworkDb();
});

afterAll(() => {
  delete globalThis.localStorage;
});

describe('кэш в localStorage', () => {
  it('сохраняет и загружает расписание', () => {
    const data = [{ week: 'upper', day: 'пн', lectureNumber: 1 }];
    saveScheduleCache(data);
    expect(loadScheduleCache()).toEqual(data);
  });

  it('пустой кэш -> []', () => {
    expect(loadScheduleCache()).toEqual([]);
  });

  it('кэш с совпадающей версией схемы загружается', () => {
    const data = [{ week: 'upper', day: 'пн', lectureNumber: 1 }];
    localStorage.setItem('sfedu.schedule', JSON.stringify({ version: 1, data }));
    expect(loadScheduleCache()).toEqual(data);
  });

  it('битый JSON -> []', () => {
    localStorage.setItem('sfedu.schedule', '{not json');
    expect(loadScheduleCache()).toEqual([]);
  });

  it('кэш с несовпадающей версией очищается и считается пустым', () => {
    localStorage.setItem(
      'sfedu.schedule',
      JSON.stringify({ version: 2, data: [{ week: 'upper', day: 'пн', lectureNumber: 1 }] }),
    );
    expect(loadScheduleCache()).toEqual([]);
    expect(localStorage.getItem('sfedu.schedule')).toBeNull();
  });

  it('кэш старого формата (голый массив) распознаётся как несовместимый и очищается', () => {
    localStorage.setItem('sfedu.schedule', JSON.stringify([{ week: 'upper', day: 'пн', lectureNumber: 1 }]));
    expect(loadScheduleCache()).toEqual([]);
    expect(localStorage.getItem('sfedu.schedule')).toBeNull();
  });
});

describe('исключённые пары (не ходить)', () => {
  it('по умолчанию список пуст', () => {
    expect(loadDeselectedPairs()).toEqual([]);
  });

  it('сохраняет и загружает список ключей', () => {
    saveDeselectedPairs(['upper|пн|1', 'lower|ср|2']);
    expect(loadDeselectedPairs()).toEqual(['upper|пн|1', 'lower|ср|2']);
  });

  it('пустой список -> сбрасывает выбор', () => {
    saveDeselectedPairs(['upper|пн|1']);
    saveDeselectedPairs([]);
    expect(loadDeselectedPairs()).toEqual([]);
    expect(localStorage.getItem('sfedu.deselectedPairs')).toBeNull();
  });
});

describe('физ-ра в слотах', () => {
  it('по умолчанию список пуст', () => {
    expect(loadGymPairs()).toEqual([]);
  });

  it('сохраняет и загружает список ключей', () => {
    saveGymPairs(['upper|пн|1', 'lower|ср|2']);
    expect(loadGymPairs()).toEqual(['upper|пн|1', 'lower|ср|2']);
  });

  it('пустой список -> сбрасывает выбор', () => {
    saveGymPairs(['upper|пн|1']);
    saveGymPairs([]);
    expect(loadGymPairs()).toEqual([]);
    expect(localStorage.getItem('sfedu.gymPairs')).toBeNull();
  });
});

describe('выключенные доборные пары', () => {
  it('по умолчанию список пуст', () => {
    expect(loadDisabledExtraDisciplines()).toEqual([]);
  });

  it('хранит названия дисциплин, а не слоты', () => {
    saveDisabledExtraDisciplines(['Программирование', 'Иностранный язык']);
    expect(loadDisabledExtraDisciplines()).toEqual(['Программирование', 'Иностранный язык']);
  });

  it('пустой список -> сбрасывает выбор', () => {
    saveDisabledExtraDisciplines(['Программирование']);
    saveDisabledExtraDisciplines([]);
    expect(loadDisabledExtraDisciplines()).toEqual([]);
    expect(localStorage.getItem('sfedu.disabledExtraDisciplines')).toBeNull();
  });
});

describe('настройка «Домашние задания»', () => {
  it('по умолчанию выключена', () => {
    expect(loadHomeworkEnabled()).toBe(false);
  });

  it('включение переживает перезапуск', () => {
    saveHomeworkEnabled(true);
    expect(loadHomeworkEnabled()).toBe(true);
    expect(localStorage.getItem('sfedu.homeworkEnabled')).toBe('true');
  });

  it('выключение убирает ключ', () => {
    saveHomeworkEnabled(true);
    saveHomeworkEnabled(false);
    expect(loadHomeworkEnabled()).toBe(false);
    expect(localStorage.getItem('sfedu.homeworkEnabled')).toBeNull();
  });
});

describe('домашние задания в IndexedDB', () => {
  it('по умолчанию пустой объект', async () => {
    expect(await loadHomework()).toEqual({});
  });

  it('сохраняет и загружает списки по дисциплинам', async () => {
    const map = {
      Физика: [{ id: '1', text: 'Лаба 3', done: false }],
      Химия: [{ id: '2', text: 'Задачи', done: true }],
    };
    await persistHomework(map);
    expect(await loadHomework()).toEqual(map);
  });

  it('удаляет из БД дисциплины, которых больше нет в map', async () => {
    const chemistry = [{ id: '2', text: 'Задачи', done: true }];
    await persistHomework({
      Физика: [{ id: '1', text: 'Лаба 3', done: false }],
      Химия: chemistry,
    });
    await persistHomework({ Химия: chemistry });
    expect(await loadHomework()).toEqual({ Химия: chemistry });
  });

  it('отбрасывает невалидные записи, обрезает ключи, текст и метаданные файлов', async () => {
    await persistHomework({
      '  Физика  ': [
        {
          id: ' 1 ',
          title: '  Конспект ',
          text: '  Лаба 3 ',
          done: 1,
          attachments: [
            { id: ' f1 ', name: ' файл.pdf ', type: 'application/pdf', size: 12 },
            { id: '', name: 'без id' },
            { id: 'f3', name: '   ' },
            { id: 'f4', name: 'bad-size', size: -5 },
          ],
        },
        { id: '2', title: '  Только заголовок ', done: false },
        { id: '', text: 'без id', done: false },
        { id: '3', text: '   ', done: false },
        'not an object',
        null,
      ],
      Химия: 'not an array',
      '   ': [{ id: '3', text: 'пустой ключ', done: false }],
      Биология: [],
    });
    expect(await loadHomework()).toEqual({
      Физика: [
        {
          id: '1',
          title: 'Конспект',
          text: 'Лаба 3',
          done: true,
          attachments: [
            { id: 'f1', name: 'файл.pdf', type: 'application/pdf', size: 12 },
            { id: 'f4', name: 'bad-size', type: '', size: 0 },
          ],
        },
        { id: '2', title: 'Только заголовок', text: '', done: false },
      ],
    });
  });

  it('сохраняет и отдаёт содержимое файла', async () => {
    const blob = new Blob(['hello'], { type: 'text/plain' });
    await persistHomework(
      {
        Физика: [
          {
            id: '1',
            text: 'Лаба',
            done: false,
            attachments: [{ id: 'f1', name: 'note.txt', type: 'text/plain', size: 5 }],
          },
        ],
      },
      [{ id: 'f1', name: 'note.txt', type: 'text/plain', size: 5, blob }],
    );
    const record = await loadHomeworkFile('f1');
    expect(record.name).toBe('note.txt');
    expect(await record.blob.text()).toBe('hello');
  });

  it('удаляет файл по id', async () => {
    const blob = new Blob(['hello'], { type: 'text/plain' });
    await persistHomework({}, [{ id: 'f1', name: 'note.txt', type: 'text/plain', size: 5, blob }]);
    await persistHomework({}, [], ['f1']);
    expect(await loadHomeworkFile('f1')).toBeNull();
  });

  it('неизвестный файл -> null', async () => {
    expect(await loadHomeworkFile('nope')).toBeNull();
  });
});