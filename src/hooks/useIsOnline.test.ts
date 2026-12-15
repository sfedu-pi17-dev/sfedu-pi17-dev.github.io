import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useIsOnline } from './useIsOnline';

const originalOnLine = navigator.onLine;

function setOnLine(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value });
}

describe('useIsOnline', () => {
  afterEach(() => {
    setOnLine(originalOnLine);
    vi.restoreAllMocks();
  });

  it('берёт начальное состояние из navigator.onLine', () => {
    setOnLine(false);
    const { result } = renderHook(() => useIsOnline());
    expect(result.current).toBe(false);
  });

  it('реагирует на потерю и восстановление сети', () => {
    setOnLine(true);
    const { result } = renderHook(() => useIsOnline());

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current).toBe(false);

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(result.current).toBe(true);
  });

  it('снимает обработчики при размонтировании', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => useIsOnline());
    unmount();
    expect(removeSpy).toHaveBeenCalledWith('online', expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith('offline', expect.any(Function));
  });
});
