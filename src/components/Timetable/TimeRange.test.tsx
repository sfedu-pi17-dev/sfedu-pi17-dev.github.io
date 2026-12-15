import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import TimeRange from './TimeRange';

describe('TimeRange', () => {
  it('показывает начало и конец пары', () => {
    render(<TimeRange value="8:00 - 9:35" />);
    expect(screen.getByText('8:00')).toHaveClass('timeStart');
    expect(screen.getByText('9:35')).toHaveClass('timeEnd');
    expect(screen.getByText('–')).toHaveClass('timeSep');
  });

  it('выделяет начало, когда пара ещё не началась', () => {
    render(<TimeRange value="8:00 - 9:35" highlight="start" />);
    expect(screen.getByText('8:00')).toHaveClass('timeActive');
    expect(screen.getByText('9:35')).not.toHaveClass('timeActive');
  });

  it('выделяет конец, когда пара идёт', () => {
    render(<TimeRange value="8:00 - 9:35" highlight="end" />);
    expect(screen.getByText('9:35')).toHaveClass('timeActive');
    expect(screen.getByText('8:00')).not.toHaveClass('timeActive');
  });

  it('не рисует дефис и конец, если время задано одним значением', () => {
    render(<TimeRange value="8:00" />);
    expect(screen.getByText('8:00')).toHaveClass('timeStart');
    expect(screen.queryByText('–')).not.toBeInTheDocument();
  });

  it('показывает время перерыва', () => {
    render(<TimeRange value="8:00 - 9:35" breakTime="8:45" />);
    expect(screen.getByText('8:45')).toBeInTheDocument();
  });

  it('пустое значение не ломает разметку', () => {
    render(<TimeRange value={null} />);
    expect(screen.queryByText('–')).not.toBeInTheDocument();
    expect(
      screen.getByText((_, element) => element?.className === 'timeRange'),
    ).toBeInTheDocument();
  });
});
