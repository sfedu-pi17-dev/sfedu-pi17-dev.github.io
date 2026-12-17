import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import RecordsButton from './RecordsButton';

describe('RecordsButton', () => {
  it('без записей не показывает бейдж и остаётся кликабельной', () => {
    renderWithProviders(<RecordsButton />);
    const button = screen.getByRole('button', { name: 'Задания по дисциплине' });
    expect(button).not.toHaveClass('recordsBtnDimmed');
    expect(button).not.toHaveClass('recordsBtnActive');
    expect(within(button).queryByText(/\d/)).not.toBeInTheDocument();
  });

  it('приглушает кнопку на исключённой паре', () => {
    renderWithProviders(<RecordsButton dimmed />);
    expect(screen.getByRole('button')).toHaveClass('recordsBtnDimmed');
  });

  it('показывает количество записей', () => {
    renderWithProviders(<RecordsButton count={3} />);
    const button = screen.getByRole('button', { name: 'Задания по дисциплине: 3' });
    expect(within(button).getByText('3')).toHaveClass('recordsBadge');
  });

  it('ограничивает бейдж значением 9+', () => {
    renderWithProviders(<RecordsButton count={12} />);
    expect(within(screen.getByRole('button')).getByText('9+')).toBeInTheDocument();
  });

  it('подсвечивает иконку при дедлайне на эту пару', () => {
    renderWithProviders(<RecordsButton count={1} due />);
    expect(screen.getByRole('button')).toHaveClass('recordsBtnActive');
  });

  it('не подсвечивает дедлайн на исключённой паре и прячет бейдж', () => {
    renderWithProviders(<RecordsButton count={4} due dimmed />);
    const button = screen.getByRole('button');
    expect(button).not.toHaveClass('recordsBtnActive');
    expect(within(button).queryByText('4')).not.toBeInTheDocument();
  });

  it('вызывает обработчик по клику', () => {
    const onClick = vi.fn();
    renderWithProviders(<RecordsButton onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
