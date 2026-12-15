import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useNow } from './useNow';

describe('useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 15, 10, 30, 20));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('возвращает текущее время', () => {
    const { result } = renderHook(() => useNow());
    expect(result.current[0]).toEqual(new Date(2026, 11, 15, 10, 30, 20));
  });

  it('тикает в начале следующей минуты, а потом раз в минуту', () => {
    const { result } = renderHook(() => useNow());

    act(() => {
      vi.advanceTimersByTime(39_000);
    });
    // До начала следующей минуты состояние не меняется: тик привязан к :00.
    expect(result.current[0]).toEqual(new Date(2026, 11, 15, 10, 30, 20));

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current[0]).toEqual(new Date(2026, 11, 15, 10, 31, 0));

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current[0]).toEqual(new Date(2026, 11, 15, 10, 32, 0));
  });

  it('обновляется по требованию', () => {
    const { result } = renderHook(() => useNow());
    vi.setSystemTime(new Date(2026, 11, 15, 11, 0, 0));
    act(() => {
      result.current[1]();
    });
    expect(result.current[0]).toEqual(new Date(2026, 11, 15, 11, 0, 0));
  });

  it('снимает таймеры при размонтировании', () => {
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');
    const { unmount } = renderHook(() => useNow());
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    clearIntervalSpy.mockRestore();
  });
});
