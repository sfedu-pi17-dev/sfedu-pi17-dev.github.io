import { describe, it, expect } from 'vitest';
import {
  EMPTY_ITEMS,
  EMPTY_ATTACHMENTS,
  DEFAULT_ARCHIVE_RETENTION,
  ARCHIVE_RETENTION_MS,
  normalizeDiscipline,
  itemsOf,
  attachmentsOf,
  unfinishedCount,
  activeItems,
  archivedItems,
  addItem,
  attachFiles,
  removeAttachment,
  archiveItem,
  restoreItem,
  pruneArchive,
  retentionMs,
  isArchiveRetention,
  removeItem,
  formatFileSize,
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
    const items = [{ id: '1', text: 'Читать' }];
    expect(itemsOf({ Программирование: items }, ' Программирование ')).toBe(items);
  });
});

describe('addItem', () => {
  const id = 'id-1';

  it('обрезает текст', () => {
    const next = addItem({}, 'Физика', { text: '  Лаба 3 ' }, id);
    expect(next).toEqual({ Физика: [{ id, text: 'Лаба 3' }] });
  });

  it('сохраняет заголовок и тело', () => {
    const next = addItem({}, 'Физика', { title: '  Конспект ', text: ' Глава 3 ' }, id);
    expect(next.Физика[0]).toEqual({ id, title: 'Конспект', text: 'Глава 3' });
  });

  it('заметка только с заголовком валидна', () => {
    const next = addItem({}, 'Физика', { title: 'Конспект' }, id);
    expect(next.Физика[0]).toEqual({ id, title: 'Конспект', text: '' });
  });

  it('дописывает в существующий список дисциплины', () => {
    const map = { Физика: [{ id: 'old', text: 'Лаба 2', archivedAt: 1 }] };
    const next = addItem(map, 'Физика', { text: 'Лаба 3' }, id);
    expect(next.Физика).toHaveLength(2);
    expect(next.Физика[1]).toEqual({ id, text: 'Лаба 3' });
  });

  it('игнорирует пустые заголовок и тело, а также пустую дисциплину', () => {
    const map = {};
    expect(addItem(map, 'Физика', { title: '  ', text: '   ' }, id)).toBe(map);
    expect(addItem(map, 'Физика', {}, id)).toBe(map);
    expect(addItem(map, '  ', { text: 'Лаба' }, id)).toBe(map);
  });

  it('не мутирует исходный map', () => {
    const map = { Физика: [{ id: 'old', text: 'Лаба 2' }] };
    const copy = structuredClone(map);
    addItem(map, 'Физика', { text: 'Лаба 3' }, id);
    expect(map).toEqual(copy);
  });

  it('сохраняет переданные вложения', () => {
    const attachment = { id: 'file-1', name: 'лаб.pdf', type: 'application/pdf', size: 100 };
    const next = addItem({}, 'Физика', { text: 'Лаба 3' }, id, [attachment]);
    expect(next.Физика[0].attachments).toEqual([attachment]);
  });

  it('без вложений не добавляет пустой массив', () => {
    const next = addItem({}, 'Физика', { text: 'Лаба 3' }, id);
    expect(next.Физика[0]).toEqual({ id, text: 'Лаба 3' });
  });
});

describe('attachmentsOf', () => {
  it('возвращает стабильный пустой массив без вложений', () => {
    expect(attachmentsOf({ id: '1', text: 'a' })).toBe(EMPTY_ATTACHMENTS);
    expect(attachmentsOf(null)).toBe(EMPTY_ATTACHMENTS);
  });
});

describe('attachFiles', () => {
  const map = { Физика: [{ id: '1', text: 'Лаба' }] };
  const attachment = { id: 'f1', name: 'лаб.pdf', type: 'application/pdf', size: 10 };

  it('дописывает вложения к нужному заданию', () => {
    const next = attachFiles(map, 'Физика', '1', [attachment]);
    expect(next.Физика[0].attachments).toEqual([attachment]);
    expect(map.Физика[0].attachments).toBeUndefined();
  });

  it('дописывает к существующим вложениям', () => {
    const withFile = attachFiles(map, 'Физика', '1', [attachment]);
    const next = attachFiles(withFile, 'Физика', '1', [{ ...attachment, id: 'f2' }]);
    expect(next.Физика[0].attachments.map((a) => a.id)).toEqual(['f1', 'f2']);
  });

  it('неизвестное задание или пустой список -> тот же объект', () => {
    expect(attachFiles(map, 'Физика', 'nope', [attachment])).toBe(map);
    expect(attachFiles(map, 'Физика', '1', [])).toBe(map);
  });
});

describe('removeAttachment', () => {
  const attachment = { id: 'f1', name: 'лаб.pdf', type: 'application/pdf', size: 10 };
  const map = {
    Физика: [{ id: '1', text: 'Лаба', attachments: [attachment] }],
  };

  it('удаляет вложение и убирает пустой массив', () => {
    const next = removeAttachment(map, 'Физика', '1', 'f1');
    expect(next.Физика[0]).toEqual({ id: '1', text: 'Лаба' });
    expect(map.Физика[0].attachments).toEqual([attachment]);
  });

  it('оставляет остальные вложения', () => {
    const two = attachFiles(map, 'Физика', '1', [{ ...attachment, id: 'f2' }]);
    const next = removeAttachment(two, 'Физика', '1', 'f1');
    expect(next.Физика[0].attachments.map((a) => a.id)).toEqual(['f2']);
  });

  it('неизвестное задание или вложение -> тот же объект', () => {
    expect(removeAttachment(map, 'Физика', 'nope', 'f1')).toBe(map);
    expect(removeAttachment(map, 'Физика', '1', 'nope')).toBe(map);
  });
});

describe('archiveItem', () => {
  it('помечает только нужный id моментом выполнения', () => {
    const map = {
      Физика: [
        { id: '1', text: 'Лаба 2' },
        { id: '2', text: 'Лаба 3' },
      ],
    };
    const next = archiveItem(map, 'Физика', '2', 5000);
    expect(next.Физика).toEqual([
      { id: '1', text: 'Лаба 2' },
      { id: '2', text: 'Лаба 3', archivedAt: 5000 },
    ]);
    expect(map.Физика[1].archivedAt).toBeUndefined();
  });

  it('уже выполненное или неизвестное задание -> тот же объект по ссылке', () => {
    const map = { Физика: [{ id: '1', text: 'Лаба 2', archivedAt: 1 }] };
    expect(archiveItem(map, 'Физика', '1')).toBe(map);
    expect(archiveItem(map, 'Физика', 'nope')).toBe(map);
    expect(archiveItem(map, 'Химия', '1')).toBe(map);
  });
});

describe('restoreItem', () => {
  const map = { Физика: [{ id: '1', text: 'Лаба', archivedAt: 100 }] };

  it('снимает отметку выполнения, не мутируя исходный map', () => {
    const next = restoreItem(map, 'Физика', '1');
    expect(next.Физика[0]).toEqual({ id: '1', text: 'Лаба' });
    expect(map.Физика[0].archivedAt).toBe(100);
  });

  it('активное или неизвестное задание -> тот же объект по ссылке', () => {
    const active = { Физика: [{ id: '1', text: 'Лаба' }] };
    expect(restoreItem(active, 'Физика', '1')).toBe(active);
    expect(restoreItem(map, 'Физика', 'nope')).toBe(map);
    expect(restoreItem(map, 'Химия', '1')).toBe(map);
  });
});

describe('activeItems и archivedItems', () => {
  const items = [
    { id: '1', text: 'a' },
    { id: '2', text: 'b', archivedAt: 100 },
    { id: '3', text: 'c', archivedAt: 200 },
  ];

  it('активные — без archivedAt, исходная ссылка при отсутствии архива', () => {
    const active = [{ id: '1', text: 'a' }];
    expect(activeItems(active)).toBe(active);
    expect(activeItems(items).map((item) => item.id)).toEqual(['1']);
  });

  it('архивные — по убыванию даты выполнения', () => {
    expect(archivedItems(items).map((item) => item.id)).toEqual(['3', '2']);
    expect(archivedItems([{ id: '1', text: 'a' }])).toEqual([]);
  });
});

describe('pruneArchive', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = 10 * day;
  const map = {
    Физика: [
      { id: 'active', text: 'активное' },
      { id: 'fresh', text: 'недавно', archivedAt: now - 0.5 * day },
      { id: 'old', text: 'давно', archivedAt: now - 40 * day },
    ],
    Химия: [{ id: 'onlyOld', text: 'давно', archivedAt: now - 40 * day }],
  };

  it('удаляет архивные старше срока и опустевшие дисциплины', () => {
    expect(pruneArchive(map, 'month', now)).toEqual({
      Физика: [
        { id: 'active', text: 'активное' },
        { id: 'fresh', text: 'недавно', archivedAt: now - 0.5 * day },
      ],
    });
  });

  it('активные задания не трогает', () => {
    const active = { Физика: [{ id: '1', text: 'a' }] };
    expect(pruneArchive(active, 'immediate', now)).toBe(active);
  });

  it('«сразу» удаляет только что выполненное задание', () => {
    const justArchived = { Физика: [{ id: '1', text: 'a', archivedAt: now }] };
    expect(pruneArchive(justArchived, 'immediate', now)).toEqual({});
  });

  it('без изменений возвращает тот же объект', () => {
    const fresh = { Физика: [{ id: '1', text: 'a', archivedAt: now - day }] };
    expect(pruneArchive(fresh, 'month', now)).toBe(fresh);
  });

  it('неизвестный или пустой срок работает как месяц', () => {
    expect(retentionMs('nope')).toBe(ARCHIVE_RETENTION_MS.month);
    expect(retentionMs(undefined)).toBe(ARCHIVE_RETENTION_MS.month);
    expect(isArchiveRetention('nope')).toBe(false);
    expect(isArchiveRetention(DEFAULT_ARCHIVE_RETENTION)).toBe(true);
  });
});

describe('removeItem', () => {
  const map = {
    Физика: [
      { id: '1', text: 'Лаба 2' },
      { id: '2', text: 'Лаба 3', archivedAt: 1 },
    ],
    Химия: [{ id: '3', text: 'Задачи' }],
  };

  it('удаляет пункт, оставляя остальные', () => {
    const next = removeItem(map, 'Физика', '1');
    expect(next.Физика).toEqual([{ id: '2', text: 'Лаба 3', archivedAt: 1 }]);
    expect(next.Химия).toEqual(map.Химия);
  });

  it('удаляет ключ дисциплины, когда список опустел', () => {
    const next = removeItem({ Химия: [{ id: '3', text: 'Задачи' }] }, 'Химия', '3');
    expect(next).toEqual({});
    expect('Химия' in next).toBe(false);
  });

  it('неизвестный id -> тот же объект по ссылке', () => {
    expect(removeItem(map, 'Физика', 'nope')).toBe(map);
    expect(removeItem(map, 'Химия', '1')).toBe(map);
  });
});

describe('unfinishedCount', () => {
  it('считает только неархивные', () => {
    expect(
      unfinishedCount([
        { id: '1', text: 'a' },
        { id: '2', text: 'b', archivedAt: 1 },
        { id: '3', text: 'c' },
      ]),
    ).toBe(2);
  });

  it('пустой список -> 0', () => {
    expect(unfinishedCount(EMPTY_ITEMS)).toBe(0);
  });
});

describe('formatFileSize', () => {
  it('байты, килобайты и мегабайты', () => {
    expect(formatFileSize(0)).toBe('');
    expect(formatFileSize(500)).toBe('500 Б');
    expect(formatFileSize(1536)).toBe('1.5 КБ');
    expect(formatFileSize(20 * 1024)).toBe('20 КБ');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 МБ');
  });

  it('невалидное значение -> пусто', () => {
    expect(formatFileSize(-1)).toBe('');
    expect(formatFileSize(null)).toBe('');
    expect(formatFileSize('12')).toBe('');
  });
});
