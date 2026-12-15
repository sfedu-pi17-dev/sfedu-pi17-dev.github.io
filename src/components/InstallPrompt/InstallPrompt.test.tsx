import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import InstallPrompt from './index';

describe('InstallPrompt', () => {
  it('предлагает установить приложение', () => {
    renderWithProviders(<InstallPrompt onInstall={vi.fn()} onDismiss={vi.fn()} />);

    expect(screen.getByText('Установить приложение')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Установить' })).toBeInTheDocument();
  });

  it('запускает установку по кнопке', () => {
    const onInstall = vi.fn();
    renderWithProviders(<InstallPrompt onInstall={onInstall} onDismiss={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Установить' }));
    expect(onInstall).toHaveBeenCalledTimes(1);
  });

  it('закрывается крестиком', () => {
    const onDismiss = vi.fn();
    renderWithProviders(<InstallPrompt onInstall={vi.fn()} onDismiss={onDismiss} />);

    fireEvent.click(screen.getByRole('button', { name: 'Скрыть предложение' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
