// @vitest-environment node
// jsdom отдаёт localStorage только через getter на window, а тесты подменяют
// globalThis.localStorage своим стором — в node-окружении это делается штатно.
import 'fake-indexeddb/auto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import type { RecordsMap, ScheduleRecord } from '@/pkg/types';

import { ITEM_KIND_NOTE } from './records';
import {
  loadArchiveRetention,
  loadDeselectedPairs,
  loadDisabledExtraDisciplines,
  loadGymPairs,
  loadRecordFile,
  loadRecords,
  loadRecordsEnabled,
  loadScheduleCache,
  persistRecords,
  saveArchiveRetention,
  saveDeselectedPairs,
  saveDisabledExtraDisciplines,
  saveGymPairs,
  saveRecordsEnabled,
  saveScheduleCache,
} from './storage';

// Мок localStorage поднимаем на уровень модуля, чтобы оба describe (кэш и выбор
// иностранной пары) делили один и тот же изолированный стор.
function createStorageMock() {
  const store: Record<string, string> = {};
  return {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      store[k] = String(v);
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  };
}

function deleteRecordsDb() {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('sfedu.homework');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

beforeEach(async () => {
  globalThis.localStorage = createStorageMock() as unknown as Storage;
  await deleteRecordsDb();
});

afterAll(() => {
  Reflect.deleteProperty(globalThis, 'localStorage');
});

describe('кэш в localStorage', () => {
  it('сохраняет и загружает расписание', () => {
    // storage не валидирует форму: кэш должен пережить и частичные записи.
    const data = [{ week: 'upper', day: 'пн', lectureNumber: 1 }] as unknown as ScheduleRecord[];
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
    localStorage.setItem(
      'sfedu.schedule',
      JSON.stringify([{ week: 'upper', day: 'пн', lectureNumber: 1 }]),
    );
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

describe('настройка «Записи по дисциплинам»', () => {
  it('по умолчанию выключена', () => {
    expect(loadRecordsEnabled()).toBe(false);
  });

  it('включение переживает перезапуск', () => {
    saveRecordsEnabled(true);
    expect(loadRecordsEnabled()).toBe(true);
    expect(localStorage.getItem('sfedu.homeworkEnabled')).toBe('true');
  });

  it('выключение убирает ключ', () => {
    saveRecordsEnabled(true);
    saveRecordsEnabled(false);
    expect(loadRecordsEnabled()).toBe(false);
    expect(localStorage.getItem('sfedu.homeworkEnabled')).toBeNull();
  });
});

describe('срок хранения архива', () => {
  it('по умолчанию — месяц', () => {
    expect(loadArchiveRetention()).toBe('month');
  });

  it('сохраняет и загружает выбранный срок', () => {
    saveArchiveRetention('week');
    expect(loadArchiveRetention()).toBe('week');
    expect(localStorage.getItem('sfedu.homeworkArchiveRetention')).toBe('week');
  });

  it('неизвестное значение не сохраняется и читается как месяц', () => {
    localStorage.setItem('sfedu.homeworkArchiveRetention', 'forever');
    expect(loadArchiveRetention()).toBe('month');
    saveArchiveRetention('forever');
    expect(localStorage.getItem('sfedu.homeworkArchiveRetention')).toBeNull();
  });
});

describe('записи в IndexedDB', () => {
  it('по умолчанию пустой объект', async () => {
    expect(await loadRecords()).toEqual({});
  });

  it('сохраняет и загружает списки по дисциплинам', async () => {
    const map = {
      Физика: [{ id: '1', text: 'Лаба 3' }],
      Химия: [{ id: '2', text: 'Задачи', archivedAt: 100 }],
    };
    await persistRecords(map);
    expect(await loadRecords()).toEqual(map);
  });

  it('сохраняет вид «заметка» при загрузке', async () => {
    const map = {
      Физика: [{ id: 'n1', text: 'Конспект', kind: ITEM_KIND_NOTE }],
    } as unknown as RecordsMap;
    await persistRecords(map);
    expect(await loadRecords()).toEqual(map);
  });

  it('удаляет из БД дисциплины, которых больше нет в map', async () => {
    const chemistry = [{ id: '2', text: 'Задачи', archivedAt: 100 }];
    await persistRecords({
      Физика: [{ id: '1', text: 'Лаба 3' }],
      Химия: chemistry,
    });
    await persistRecords({ Химия: chemistry });
    expect(await loadRecords()).toEqual({ Химия: chemistry });
  });

  it('отбрасывает невалидные записи, обрезает ключи, текст и метаданные файлов', async () => {
    await persistRecords({
      '  Физика  ': [
        {
          id: ' 1 ',
          title: '  Конспект ',
          text: '  Лаба 3 ',
          html: '  <b>Лаба 3</b>  ',
          archivedAt: 12345,
          attachments: [
            { id: ' f1 ', name: ' файл.pdf ', type: 'application/pdf', size: 12, offset: 4 },
            { id: '', name: 'без id' },
            { id: 'f3', name: '   ' },
            { id: 'f4', name: 'bad-size', size: -5, offset: -1 },
          ],
        },
        { id: '2', title: '  Только заголовок ' },
        { id: '2b', text: 'Пустая разметка', html: '   ' },
        { id: '', text: 'без id' },
        { id: '3', text: '   ' },
        'not an object',
        null,
      ],
      Химия: 'not an array',
      '   ': [{ id: '3', text: 'пустой ключ' }],
      Биология: [],
    } as unknown as RecordsMap);
    expect(await loadRecords()).toEqual({
      Физика: [
        {
          id: '1',
          title: 'Конспект',
          text: 'Лаба 3',
          html: '<b>Лаба 3</b>',
          archivedAt: 12345,
          attachments: [
            { id: 'f1', name: 'файл.pdf', type: 'application/pdf', size: 12, offset: 4 },
            { id: 'f4', name: 'bad-size', type: '', size: 0 },
          ],
        },
        { id: '2', title: 'Только заголовок', text: '' },
        { id: '2b', text: 'Пустая разметка' },
      ],
    });
  });

  it('сохраняет createdAt и валидный дедлайн, отбрасывает невалидный', async () => {
    await persistRecords({
      Физика: [
        { id: '1', text: 'Лаба', createdAt: 12345, deadline: '2026-12-18' },
        { id: '2', text: 'Лаба 2', createdAt: -5, deadline: '2026-02-31' },
      ],
    });
    expect(await loadRecords()).toEqual({
      Физика: [
        { id: '1', text: 'Лаба', createdAt: 12345, deadline: '2026-12-18' },
        { id: '2', text: 'Лаба 2' },
      ],
    });
  });

  it('сохраняет и отдаёт содержимое файла', async () => {
    const blob = new Blob(['hello'], { type: 'text/plain' });
    await persistRecords(
      {
        Физика: [
          {
            id: '1',
            text: 'Лаба',
            attachments: [{ id: 'f1', name: 'note.txt', type: 'text/plain', size: 5 }],
          },
        ],
      },
      [{ id: 'f1', name: 'note.txt', type: 'text/plain', size: 5, blob }],
    );
    const record = await loadRecordFile('f1');
    expect(record?.name).toBe('note.txt');
    expect(await record?.blob.text()).toBe('hello');
  });

  it('удаляет файл по id', async () => {
    const blob = new Blob(['hello'], { type: 'text/plain' });
    await persistRecords({}, [{ id: 'f1', name: 'note.txt', type: 'text/plain', size: 5, blob }]);
    await persistRecords({}, [], ['f1']);
    expect(await loadRecordFile('f1')).toBeNull();
  });

  it('неизвестный файл -> null', async () => {
    expect(await loadRecordFile('nope')).toBeNull();
  });
});
