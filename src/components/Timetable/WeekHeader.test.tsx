import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import WeekHeader from './WeekHeader';

function renderHeader(overrides: Partial<Parameters<typeof WeekHeader>[0]> = {}) {
  const onPrevWeek = vi.fn();
  const onNextWeek = vi.fn();
  const onGoToday = vi.fn();
  renderWithProviders(
    <WeekHeader
      isUpper
      isPrevDisabled={false}
      onPrevWeek={onPrevWeek}
      onNextWeek={onNextWeek}
      isTodayView={false}
      onGoToday={onGoToday}
      {...overrides}
    />,
  );
  return { onPrevWeek, onNextWeek, onGoToday };
}

describe('WeekHeader', () => {
  it('показывает тип недели', () => {
    renderHeader();
    expect(screen.getByText('Верхняя')).toBeInTheDocument();
  });

  it('показывает нижнюю неделю по флагу', () => {
    renderHeader({ isUpper: false });
    expect(screen.getByText('Нижняя')).toBeInTheDocument();
  });

  it('блокирует переход назад на первой доступной неделе', () => {
    renderHeader({ isPrevDisabled: true });
    expect(screen.getByRole('button', { name: 'Предыдущая неделя' })).toBeDisabled();
  });

  it('переключает недели и возвращает к сегодняшнему дню', () => {
    const { onPrevWeek, onNextWeek, onGoToday } = renderHeader();
    fireEvent.click(screen.getByRole('button', { name: 'Предыдущая неделя' }));
    fireEvent.click(screen.getByRole('button', { name: 'Следующая неделя' }));
    fireEvent.click(screen.getByRole('button', { name: 'Сегодня' }));
    expect(onPrevWeek).toHaveBeenCalledTimes(1);
    expect(onNextWeek).toHaveBeenCalledTimes(1);
    expect(onGoToday).toHaveBeenCalledTimes(1);
  });

  it('прячет кнопку «Сегодня» на текущей неделе через класс', () => {
    renderHeader({ isTodayView: true });
    expect(screen.getByRole('button', { name: 'Сегодня' })).toHaveClass('todayHidden');
  });
});
