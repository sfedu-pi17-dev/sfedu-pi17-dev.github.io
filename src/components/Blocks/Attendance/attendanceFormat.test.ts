import { describe, expect, it } from 'vitest';

import { formatDay, monthGrid, monthLabel, pairWord } from './attendanceFormat';

describe('monthGrid', () => {
  it('начинает неделю с понедельника и не теряет дни', () => {
    const grid = monthGrid(2026, 11);
    expect(grid.offset).toBe(1);
    expect(grid.days).toHaveLength(31);
    expect(grid.days[0]).toEqual({ key: '2026-12-01', day: 1 });
    expect(grid.days[30]).toEqual({ key: '2026-12-31', day: 31 });
  });

  it('учитывает високосный февраль', () => {
    expect(monthGrid(2024, 1).days).toHaveLength(29);
    expect(monthGrid(2026, 1).days).toHaveLength(28);
  });

  it('месяц, начинающийся с воскресенья, сдвигает всё на шесть клеток', () => {
    expect(monthGrid(2026, 1).offset).toBe(6);
  });
});

describe('подписи', () => {
  it('название месяца с годом', () => {
    expect(monthLabel(2026, 11)).toBe('Декабрь 2026');
  });

  it('дата в родительном падеже', () => {
    expect(formatDay('2026-12-16')).toBe('16 декабря 2026');
  });

  it('склоняет слово «пара»', () => {
    expect([1, 2, 5, 11, 21, 22, 25].map(pairWord)).toEqual([
      'пара',
      'пары',
      'пар',
      'пар',
      'пара',
      'пары',
      'пар',
    ]);
  });
});
