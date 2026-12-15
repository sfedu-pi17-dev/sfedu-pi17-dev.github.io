import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useMemoryUsage } from './useMemoryUsage';

const memoryMocks = vi.hoisted(() => ({
  measureMemory: vi.fn(),
  clearMemoryCategory: vi.fn(),
  buildMemoryCategories: vi.fn(),
  memoryTotal: vi.fn(),
}));

vi.mock('@/pkg/memory', () => ({
  measureMemory: memoryMocks.measureMemory,
  clearMemoryCategory: memoryMocks.clearMemoryCategory,
  buildMemoryCategories: memoryMocks.buildMemoryCategories,
  memoryTotal: memoryMocks.memoryTotal,
}));

const PARTS = { scheduleCache: 30, appShell: 0, schedulePrefs: 0, homework: 50, archive: 20 };

beforeEach(() => {
  vi.clearAllMocks();
  memoryMocks.measureMemory.mockResolvedValue(PARTS);
  memoryMocks.buildMemoryCategories.mockReturnValue([]);
  memoryMocks.memoryTotal.mockReturnValue(100);
  memoryMocks.clearMemoryCategory.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useMemoryUsage', () => {
  it('замеряет память при открытии экрана', async () => {
    const { result } = renderHook(() => useMemoryUsage(true, vi.fn()));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(memoryMocks.measureMemory).toHaveBeenCalledTimes(1);
    expect(result.current.total).toBe(100);
  });

  it('не замеряет, пока экран закрыт', async () => {
    renderHook(() => useMemoryUsage(false, vi.fn()));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(memoryMocks.measureMemory).not.toHaveBeenCalled();
  });

  it('читает квоту браузера', async () => {
    const estimate = vi.fn().mockResolvedValue({ usage: 4, quota: 10 });
    Object.defineProperty(navigator, 'storage', { value: { estimate }, configurable: true });

    const { result } = renderHook(() => useMemoryUsage(true, vi.fn()));

    await waitFor(() => expect(result.current.quota).toEqual({ usage: 4, quota: 10 }));
  });

  it('очищает категорию и сбрасывает задания', async () => {
    const reset = vi.fn();
    const { result } = renderHook(() => useMemoryUsage(true, reset));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.clearCategory('homework');
    });

    expect(memoryMocks.clearMemoryCategory).toHaveBeenCalledWith('homework');
    expect(reset).toHaveBeenCalledTimes(1);
    expect(result.current.clearingId).toBeNull();
    // повторный замер после очистки
    expect(memoryMocks.measureMemory).toHaveBeenCalledTimes(2);
  });

  it('после очистки архива перечитывает задания, а не сбрасывает их', async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useMemoryUsage(true, vi.fn(), reload));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.clearCategory('archive');
    });

    expect(memoryMocks.clearMemoryCategory).toHaveBeenCalledWith('archive');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(memoryMocks.measureMemory).toHaveBeenCalledTimes(2);
  });

  it('защищает от повторной очистки, пока первая идёт', async () => {
    let finish: (() => void) | undefined;
    memoryMocks.clearMemoryCategory.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const { result } = renderHook(() => useMemoryUsage(true, vi.fn()));
    await waitFor(() => expect(result.current.loading).toBe(false));

    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.clearCategory('homework');
      void result.current.clearCategory('homework');
    });

    expect(memoryMocks.clearMemoryCategory).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish?.();
      await first;
    });
    expect(result.current.clearingId).toBeNull();
  });

  it('после очистки «Мои пары» перезапускает приложение', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });

    const { result } = renderHook(() => useMemoryUsage(true, vi.fn()));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.clearCategory('schedulePrefs');
    });

    expect(reload).toHaveBeenCalledTimes(1);
    expect(memoryMocks.measureMemory).toHaveBeenCalledTimes(1);
  });
});
