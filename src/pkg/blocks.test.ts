import { describe, expect, it } from 'vitest';

import {
  addVisit,
  attendanceScore,
  attendanceStats,
  blockSummary,
  createAttendanceBlock,
  createNoteBlock,
  createTextBlock,
  dayVisitCount,
  DEFAULT_TEACHER_BLOCK_ID,
  ensureTeacherBlock,
  isTeacherBlock,
  moveBlock,
  removeBlock,
  removeVisits,
  resetVisits,
  sanitizeAttendanceBlock,
  sanitizeBlockList,
  sanitizeBlocksMap,
  sanitizeNoteBlock,
  sanitizeTextBlock,
} from './blocks';
import type { AttendanceBlock } from './types';

function makeBlock(overrides: Partial<AttendanceBlock> = {}): AttendanceBlock {
  return {
    id: 'block-1',
    type: 'attendance',
    title: 'Лекции',
    createdAt: 1_000,
    maxPairs: 18,
    initialVisited: 0,
    pointsPerPair: null,
    dates: [],
    ...overrides,
  };
}

describe('createAttendanceBlock', () => {
  it('создаёт блок с настройками по умолчанию', () => {
    const block = createAttendanceBlock(
      'id-1',
      { title: '  Практика  ', maxPairs: 16, initialVisited: 2, pointsPerPair: 3 },
      5_000,
    );
    expect(block).toEqual({
      id: 'id-1',
      type: 'attendance',
      title: 'Практика',
      createdAt: 5_000,
      maxPairs: 16,
      initialVisited: 2,
      pointsPerPair: 3,
      dates: [],
    });
  });

  it('пустое название заменяет подписью, а неверные числа поджимает', () => {
    const block = createAttendanceBlock(
      'id-2',
      { title: '   ', maxPairs: 0, initialVisited: 5, pointsPerPair: -1 },
      1,
    );
    expect(block.title).toBe('Посещаемость');
    expect(block.maxPairs).toBe(1);
    expect(block.initialVisited).toBe(1);
    expect(block.pointsPerPair).toBeNull();
  });
});

describe('attendanceStats', () => {
  it('считает посещения, остаток и проценты', () => {
    const block = makeBlock({ initialVisited: 2, dates: ['2026-09-03', '2026-09-10'] });
    expect(attendanceStats(block)).toMatchObject({
      visited: 4,
      remaining: 14,
      exceeded: 0,
      percent: 22,
      points: null,
      maxPoints: null,
    });
  });

  it('набранные баллы включают посещения до начала ведения', () => {
    const block = makeBlock({
      initialVisited: 3,
      dates: ['2026-09-03'],
      pointsPerPair: 2,
    });
    expect(attendanceStats(block)).toMatchObject({ visited: 4, points: 8, maxPoints: 36 });
  });

  it('превышение цели не ломает процент', () => {
    const block = makeBlock({
      maxPairs: 2,
      initialVisited: 1,
      dates: ['2026-09-03', '2026-09-10'],
    });
    expect(attendanceStats(block)).toMatchObject({
      visited: 3,
      remaining: 0,
      exceeded: 1,
      percent: 100,
    });
  });
});

describe('отметки посещений', () => {
  it('одна дата может быть отмечена несколько раз', () => {
    const once = addVisit(makeBlock(), '2026-09-03');
    const twice = addVisit(once, '2026-09-03');
    expect(dayVisitCount(twice, '2026-09-03')).toBe(2);
    expect(twice.dates).toEqual(['2026-09-03', '2026-09-03']);
  });

  it('невалидную дату не добавляет', () => {
    const block = makeBlock();
    expect(addVisit(block, '2026-02-31')).toBe(block);
    expect(addVisit(block, 'не дата')).toBe(block);
  });

  it('снятие возвращает исходный блок, если отметки не было', () => {
    const block = makeBlock({ dates: ['2026-09-03'] });
    expect(removeVisits(block, '2026-09-10')).toBe(block);
  });

  it('снимает все отметки дня', () => {
    const block = makeBlock({ dates: ['2026-09-03', '2026-09-03', '2026-09-10'] });
    expect(removeVisits(block, '2026-09-03').dates).toEqual(['2026-09-10']);
  });

  it('сброс обнуляет отметки и перенесённые посещения', () => {
    const block = makeBlock({ initialVisited: 3, dates: ['2026-09-03'] });
    expect(resetVisits(block)).toMatchObject({ initialVisited: 0, dates: [] });
  });
});

describe('moveBlock', () => {
  const ids = (list: { id: string }[]) => list.map((item) => item.id);
  const list = [makeBlock({ id: 'a' }), makeBlock({ id: 'b' }), makeBlock({ id: 'c' })];

  it('переносит блок на новое место', () => {
    expect(ids(moveBlock(list, 'a', 2))).toEqual(['b', 'c', 'a']);
    expect(ids(moveBlock(list, 'c', 0))).toEqual(['c', 'a', 'b']);
  });

  it('индекс за границами поджимает к краю', () => {
    expect(ids(moveBlock(list, 'a', 99))).toEqual(['b', 'c', 'a']);
    expect(ids(moveBlock(list, 'c', -5))).toEqual(['c', 'a', 'b']);
  });

  it('не трогает исходный массив и возвращает его же при пустом переносе', () => {
    expect(ids(moveBlock(list, 'b', 2))).toEqual(['a', 'c', 'b']);
    expect(ids(list)).toEqual(['a', 'b', 'c']);
    expect(moveBlock(list, 'b', 1)).toBe(list);
    expect(moveBlock(list, 'нет', 0)).toBe(list);
  });
});

describe('blockSummary', () => {
  it('показывает посещения к цели', () => {
    expect(blockSummary(makeBlock({ initialVisited: 2, dates: ['2026-09-03'] }))).toBe('3 из 18');
  });

  it('у текстового блока показывает первую строку', () => {
    const block = createTextBlock('t', 'score', { title: 'Мой балл', text: ' 78 из 100\nещё' });
    expect(blockSummary(block)).toBe('78 из 100');
  });

  it('пустой текстовый блок просит заполнить', () => {
    const block = createTextBlock('t', 'teacher', { title: 'ФИО', text: '   ' });
    expect(blockSummary(block)).toBe('Заполнить');
  });

  it('вместо пустого текста показывает значение трекера или расписания', () => {
    const block = createTextBlock('t', 'teacher', { title: 'ФИО', text: '   ' });
    expect(blockSummary(block, 'Каплицкий И. О.')).toBe('Каплицкий И. О.');
    expect(blockSummary(block, '   ')).toBe('Заполнить');
  });
});

describe('attendanceScore', () => {
  it('суммирует баллы всех трекеров с баллами за пару', () => {
    const blocks = [
      makeBlock({ maxPairs: 18, initialVisited: 2, pointsPerPair: 3 }),
      makeBlock({ id: 'block-2', maxPairs: 16, initialVisited: 0, pointsPerPair: 2 }),
      makeBlock({ id: 'block-3', pointsPerPair: null }),
    ];
    expect(attendanceScore(blocks)).toEqual({ points: 6, max: 54 + 32 });
  });

  it('без баллов за пару считать нечего', () => {
    expect(attendanceScore([makeBlock({ pointsPerPair: null })])).toBeNull();
    expect(attendanceScore([])).toBeNull();
  });
});

describe('текстовые блоки', () => {
  it('создаёт блок с названием по умолчанию и обрезанным текстом', () => {
    expect(createTextBlock('t', 'teacher', { title: '  ', text: '  Иванов И. И.  ' }, 7)).toEqual({
      id: 't',
      type: 'text',
      variant: 'teacher',
      title: 'Препод',
      createdAt: 7,
      text: 'Иванов И. И.',
    });
  });

  it('чинит повреждённые данные', () => {
    expect(sanitizeTextBlock({ id: ' t ', type: 'text', variant: 'чужой', text: 5 })).toEqual({
      id: 't',
      type: 'text',
      variant: 'score',
      title: 'Мой балл',
      createdAt: 0,
      text: '',
    });
  });

  it('отбрасывает блок без id', () => {
    expect(sanitizeTextBlock({ type: 'text', id: '', text: 'x' })).toBeNull();
    expect(sanitizeTextBlock({ type: 'other', id: 'x' })).toBeNull();
  });

  it('контакты есть только у преподавателя и без проверки формата', () => {
    const teacher = createTextBlock('t', 'teacher', {
      title: 'ФИО',
      text: 'Иванов И. И.',
      contacts: '  +7 900 000-00-00, telegram: @ivanov  ',
    });
    expect(teacher.contacts).toBe('+7 900 000-00-00, telegram: @ivanov');
    const score = createTextBlock('s', 'score', {
      title: 'Балл',
      text: '78',
      contacts: 'ivanov@sfedu.ru',
    });
    expect(score.contacts).toBeUndefined();
    expect(
      createTextBlock('t2', 'teacher', { title: '', text: '', contacts: 'как удобно' }),
    ).toEqual({
      id: 't2',
      type: 'text',
      variant: 'teacher',
      title: 'Препод',
      createdAt: expect.any(Number),
      text: '',
      contacts: 'как удобно',
    });
  });

  it('чинит контакты в сохранённых данных', () => {
    expect(
      sanitizeTextBlock({
        id: 't',
        type: 'text',
        variant: 'teacher',
        contacts: '  кабинет 305  ',
      }),
    ).toMatchObject({ contacts: 'кабинет 305' });
    expect(
      sanitizeTextBlock({ id: 't', type: 'text', variant: 'teacher', contacts: '   ' }),
    ).toEqual({
      id: 't',
      type: 'text',
      variant: 'teacher',
      title: 'Препод',
      createdAt: 0,
      text: '',
    });
    expect(
      sanitizeTextBlock({ id: 't', type: 'text', variant: 'teacher', email: 'ivanov@sfedu.ru' }),
    ).toMatchObject({ contacts: 'ivanov@sfedu.ru' });
    expect(
      sanitizeTextBlock({ id: 't', type: 'text', variant: 'score', contacts: 'ivanov@sfedu.ru' }),
    ).not.toHaveProperty('contacts');
  });

  it('заменяет старое название блока преподавателя на «Препод»', () => {
    expect(
      sanitizeTextBlock({
        id: 't',
        type: 'text',
        variant: 'teacher',
        title: 'ФИО преподавателя',
      })?.title,
    ).toBe('Препод');
  });
});

describe('sanitizeAttendanceBlock', () => {
  it('чинит повреждённые данные', () => {
    const block = sanitizeAttendanceBlock({
      id: '  id-1 ',
      type: 'attendance',
      title: '',
      createdAt: 'вчера',
      maxPairs: '12',
      initialVisited: 20,
      pointsPerPair: 0,
      dates: ['2026-09-03', '2026-02-31', '2026-09-03'],
    });
    expect(block).toEqual({
      id: 'id-1',
      type: 'attendance',
      title: 'Посещаемость',
      createdAt: 0,
      maxPairs: 12,
      initialVisited: 12,
      pointsPerPair: null,
      dates: ['2026-09-03', '2026-09-03'],
    });
  });

  it('отбрасывает чужие виды блоков и блоки без id', () => {
    expect(sanitizeAttendanceBlock({ type: 'other', id: 'x', maxPairs: 1 })).toBeNull();
    expect(sanitizeAttendanceBlock({ type: 'attendance', id: '', maxPairs: 1 })).toBeNull();
    expect(sanitizeAttendanceBlock(null)).toBeNull();
  });

  it('список убирает повторы id', () => {
    const list = sanitizeBlockList([
      { id: 'a', type: 'attendance', maxPairs: 2 },
      { id: 'a', type: 'attendance', maxPairs: 3 },
      { id: 'b', type: 'attendance', maxPairs: 4 },
    ]);
    expect(list.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('список сохраняет текстовые блоки рядом с посещаемостью', () => {
    const list = sanitizeBlockList([
      { id: 'a', type: 'attendance', maxPairs: 2 },
      { id: 'b', type: 'text', variant: 'teacher', text: 'Иванов И. И.' },
    ]);
    expect(list).toHaveLength(2);
    expect(list[1]).toMatchObject({ type: 'text', variant: 'teacher', text: 'Иванов И. И.' });
  });
});

describe('sanitizeBlocksMap', () => {
  it('оставляет только непустые дисциплины с валидными блоками', () => {
    const map = sanitizeBlocksMap({
      ' Физ-ра ': [{ id: 'a', type: 'attendance', maxPairs: 18 }],
      Английский: [],
      '': [{ id: 'b', type: 'attendance', maxPairs: 1 }],
      Мусор: 'не массив',
    });
    expect(Object.keys(map)).toEqual(['Физ-ра']);
    expect(map['Физ-ра']).toHaveLength(1);
  });

  it('не-объект превращается в пустую карту', () => {
    expect(sanitizeBlocksMap(null)).toEqual({});
    expect(sanitizeBlocksMap([])).toEqual({});
  });
});

describe('блок-заметка', () => {
  it('всегда оставляет минимум один блок «Препод»', () => {
    const empty = ensureTeacherBlock([]);
    expect(empty).toHaveLength(1);
    expect(isTeacherBlock(empty[0])).toBe(true);
    expect(empty[0]).toMatchObject({
      id: DEFAULT_TEACHER_BLOCK_ID,
      type: 'text',
      variant: 'teacher',
      title: 'Препод',
      text: '',
    });

    const note = createNoteBlock('n1', { text: 'конспект' });
    expect(ensureTeacherBlock([note]).map((block) => block.id)).toEqual([
      DEFAULT_TEACHER_BLOCK_ID,
      'n1',
    ]);

    const existingTeacher = createTextBlock('t1', 'teacher', {
      title: 'Препод',
      text: 'Иванов Иван Иванович',
    });
    const list = [note, existingTeacher];
    expect(ensureTeacherBlock(list)).toBe(list);
  });

  it('не даёт удалить последний блок «Препод», но разрешает удалить лишний', () => {
    const [defaultTeacher, note] = ensureTeacherBlock([createNoteBlock('n1', { text: 'x' })]);
    expect(removeBlock([defaultTeacher, note], defaultTeacher.id)).toEqual([defaultTeacher, note]);
    expect(removeBlock([defaultTeacher, note], 'n1')).toEqual([defaultTeacher]);

    const extraTeacher = createTextBlock('t2', 'teacher', { title: 'Препод', text: 'Петров' });
    expect(removeBlock([defaultTeacher, extraTeacher], extraTeacher.id)).toEqual([defaultTeacher]);
  });

  it('создаёт заметку с текстом и вложениями', () => {
    expect(
      createNoteBlock(
        'n1',
        {
          text: '  конспект  ',
          html: '  <b>конспект</b>  ',
          attachments: [
            { id: 'f1', name: 'photo.png', type: 'image/png', size: 10 },
            { id: '', name: 'bad', type: '', size: 0 },
          ],
        },
        7,
      ),
    ).toEqual({
      id: 'n1',
      type: 'note',
      title: 'Заметка',
      createdAt: 7,
      text: 'конспект',
      html: '<b>конспект</b>',
      attachments: [{ id: 'f1', name: 'photo.png', type: 'image/png', size: 10 }],
    });
  });

  it('сохраняет своё название заметки, а пустое заменяет на «Заметка»', () => {
    expect(createNoteBlock('n1', { title: '  Конспект ', text: 'текст' }, 7)).toMatchObject({
      title: 'Конспект',
    });
    expect(createNoteBlock('n2', { title: '   ', text: 'текст' }, 7)).toMatchObject({
      title: 'Заметка',
    });
  });

  it('чистит сохранённые данные и отбрасывает пустые заметки', () => {
    expect(
      sanitizeNoteBlock({
        id: ' n1 ',
        type: 'note',
        title: '  ',
        text: '  текст  ',
        attachments: [{ id: 'f1', name: 'a.txt', type: 'text/plain', size: 3 }],
      }),
    ).toEqual({
      id: 'n1',
      type: 'note',
      title: 'Заметка',
      createdAt: 0,
      text: 'текст',
      attachments: [{ id: 'f1', name: 'a.txt', type: 'text/plain', size: 3 }],
    });
    expect(sanitizeNoteBlock({ id: 'n', type: 'note', text: '   ' })).toBeNull();
    expect(sanitizeNoteBlock({ type: 'note', id: '', text: 'x' })).toBeNull();
  });

  it('в сводке показывает первую строку текста или число вложений', () => {
    const textBlock = createNoteBlock('n1', { text: '  первая строка \n вторая' });
    expect(blockSummary(textBlock)).toBe('первая строка');
    const withFile = createNoteBlock('n2', {
      attachments: [{ id: 'f1', name: 'a.txt', type: 'text/plain', size: 3 }],
    });
    expect(blockSummary(withFile)).toBe('Вложений: 1');
    expect(blockSummary(createNoteBlock('n3', {}))).toBe('Заполнить');
  });

  it('список блоков сохраняет заметку рядом с другими видами', () => {
    const list = sanitizeBlockList([
      { id: 'a', type: 'attendance', maxPairs: 2 },
      { id: 'n', type: 'note', text: 'конспект' },
    ]);
    expect(list).toHaveLength(2);
    expect(list[1]).toMatchObject({ type: 'note', title: 'Заметка', text: 'конспект' });
  });
});
