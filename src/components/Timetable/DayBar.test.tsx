import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { DayCode } from '@/pkg/types';
import { renderWithProviders } from '@/test/render';

import DayBar from './DayBar';

const DAYS: DayCode[] = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

const dayDates = Object.fromEntries(
  DAYS.map((day, index) => [day, new Date(2026, 11, 14 + index)]),
) as Record<DayCode, Date>;

function renderBar(overrides: Partial<Parameters<typeof DayBar>[0]> = {}) {
  const onSelectDay = vi.fn();
  renderWithProviders(
    <DayBar
      todayDay="вт"
      selectedDay="пн"
      isCurrentWeek
      dayDates={dayDates}
      dayChanged={() => false}
      onSelectDay={onSelectDay}
      {...overrides}
    />,
  );
  return { onSelectDay };
}

describe('DayBar', () => {
  it('показывает все дни недели с датами', () => {
    renderBar();
    expect(screen.getAllByRole('button')).toHaveLength(6);
    expect(screen.getByText('Пн')).toBeInTheDocument();
    expect(screen.getByText('14.12')).toBeInTheDocument();
    expect(screen.getByText('19.12')).toBeInTheDocument();
  });

  it('подсвечивает сегодняшний день только на текущей неделе', () => {
    renderBar();
    expect(screen.getByRole('button', { name: /Вт/ })).toHaveClass('dayToday');
    expect(screen.getByRole('button', { name: /Пн/ })).not.toHaveClass('dayToday');
  });

  it('не подсвечивает сегодняшний день на другой неделе', () => {
    renderBar({ isCurrentWeek: false });
    for (const button of screen.getAllByRole('button')) {
      expect(button).not.toHaveClass('dayToday');
    }
  });

  it('обозначает выбранный день', () => {
    renderBar();
    const pressed = screen
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-pressed') === 'true');
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toHaveTextContent('Пн');
  });

  it('помечает изменённые дни отдельным классом', () => {
    renderBar({ dayChanged: (day) => day === 'ср' });
    expect(screen.getByRole('button', { name: /Ср/ })).toHaveClass('dayChanged');
    expect(screen.getByRole('button', { name: /Пн/ })).not.toHaveClass('dayChanged');
  });

  it('сообщает о выборе дня', () => {
    const { onSelectDay } = renderBar();
    fireEvent.click(screen.getByText('Ср'));
    expect(onSelectDay).toHaveBeenCalledWith('ср');
  });
});
