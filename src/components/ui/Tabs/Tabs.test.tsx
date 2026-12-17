import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Tabs from '@/components/ui/Tabs/Tabs';
import { renderWithProviders } from '@/test/render';

const ITEMS = [
  { value: 'all', label: 'Все', content: <div>Все содержимое</div> },
  { value: 'task', label: 'ДЗ', content: <div>Содержимое ДЗ</div> },
] as const;

describe('Tabs', () => {
  it('показывает переключатель и активную панель', () => {
    renderWithProviders(
      <Tabs items={ITEMS} value="all" onChange={() => {}} ariaLabel="Показать записи" />,
    );
    expect(screen.getByText('Все')).toBeInTheDocument();
    expect(screen.getByText('ДЗ')).toBeInTheDocument();
    expect(screen.getByText('Все содержимое')).toBeInTheDocument();
    expect(screen.queryByText('Содержимое ДЗ')).not.toBeInTheDocument();
  });

  it('сообщает о переключении вкладки', () => {
    const onChange = vi.fn();
    renderWithProviders(
      <Tabs items={ITEMS} value="all" onChange={onChange} ariaLabel="Показать записи" />,
    );
    fireEvent.click(screen.getByText('ДЗ'));
    expect(onChange).toHaveBeenCalledWith('task');
  });
});
