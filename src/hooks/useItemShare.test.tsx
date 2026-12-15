import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Item, RecordFile } from '@/pkg/types';

import { useItemShare } from './useItemShare';

const storageMocks = vi.hoisted(() => ({ loadRecordFile: vi.fn() }));

// sanitizeItem/sanitizeAttachment нужны самому shareItem, поэтому подменяем
// только чтение blob'ов, а не весь модуль.
vi.mock('@/pkg/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/pkg/storage')>()),
  loadRecordFile: storageMocks.loadRecordFile,
}));

const ITEM: Item = {
  id: 'i1',
  text: 'Сделать отчёт',
  createdAt: 1_700_000_000_000,
  attachments: [{ id: 'f1', name: 'фото.png', type: 'image/png', size: 4 }],
};

const FILE: RecordFile = {
  id: 'f1',
  name: 'фото.png',
  type: 'image/png',
  size: 4,
  blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' }),
};

function setShare(value: unknown, canShare: unknown = vi.fn(() => true)): void {
  Object.defineProperty(navigator, 'share', { value, configurable: true, writable: true });
  Object.defineProperty(navigator, 'canShare', {
    value: canShare,
    configurable: true,
    writable: true,
  });
}

function resetShare(): void {
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
}

// jsdom не умеет object URL, а скачивание без него падает.
function stubObjectUrl(): { revoke: ReturnType<typeof vi.fn> } {
  const revoke = vi.fn();
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:item'),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: revoke,
    configurable: true,
    writable: true,
  });
  return { revoke };
}

afterEach(() => {
  resetShare();
  storageMocks.loadRecordFile.mockReset();
});

describe('useItemShare', () => {
  it('отдаёт файл в системное меню «Поделиться»', async () => {
    storageMocks.loadRecordFile.mockResolvedValue(FILE);
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);
    const { result } = renderHook(() => useItemShare());

    await act(() => result.current.shareItem(ITEM));

    expect(storageMocks.loadRecordFile).toHaveBeenCalledWith('f1');
    expect(share).toHaveBeenCalledTimes(1);
    const payload = share.mock.calls[0][0] as { files: File[]; title: string };
    expect(payload.title).toBe('Задание');
    expect(payload.files[0].name).toMatch(/^Сделать-отчёт-.*\.sfutask$/);
    const body = await payload.files[0].text();
    expect(body).toContain('"kind": "item"');
    expect(body).toContain('"id": "i1"');
    expect(result.current.error).toBeNull();
  });

  it('без Web Share скачивает файл', async () => {
    storageMocks.loadRecordFile.mockResolvedValue(FILE);
    setShare(undefined, undefined);
    const { revoke } = stubObjectUrl();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { result } = renderHook(() => useItemShare());

    await act(() => result.current.shareItem(ITEM));

    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:item');
    expect(result.current.error).toBeNull();
    click.mockRestore();
  });

  it('скачивает файл, если системное меню не приняло его', async () => {
    const denied = new DOMException('denied', 'NotAllowedError');
    setShare(vi.fn().mockRejectedValue(denied));
    stubObjectUrl();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { result } = renderHook(() => useItemShare());

    await act(() => result.current.shareItem(ITEM));

    expect(click).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
    click.mockRestore();
  });

  it('скачивает файл, если canShare бросает исключение', async () => {
    setShare(
      vi.fn(),
      vi.fn(() => {
        throw new TypeError('unsupported');
      }),
    );
    stubObjectUrl();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { result } = renderHook(() => useItemShare());

    await act(() => result.current.shareItem(ITEM));

    expect(click).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
    click.mockRestore();
  });

  it('не показывает ошибку, если пользователь закрыл меню', async () => {
    const abort = new DOMException('cancelled', 'AbortError');
    setShare(vi.fn().mockRejectedValue(abort));
    const { result } = renderHook(() => useItemShare());

    await act(() => result.current.shareItem({ id: 'i2', text: 'Текст' }));

    expect(result.current.error).toBeNull();
  });

  it('сообщает, что делиться нечем', async () => {
    setShare(undefined, undefined);
    const { result } = renderHook(() => useItemShare());

    await act(() => result.current.shareItem({ id: 'i3', text: '   ' }));

    expect(result.current.error).toBe('В задании нет текста.');
    act(() => result.current.dismissError());
    expect(result.current.error).toBeNull();
  });

  it('сам скрывает сообщение об ошибке', async () => {
    vi.useFakeTimers();
    try {
      setShare(undefined, undefined);
      const { result } = renderHook(() => useItemShare());

      await act(() => result.current.shareItem({ id: 'i4', text: '   ' }));
      expect(result.current.error).toBe('В задании нет текста.');

      await act(() => vi.advanceTimersByTimeAsync(6000));
      expect(result.current.error).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('новые вложения не читает из IndexedDB', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);
    const { result } = renderHook(() => useItemShare());

    await act(() =>
      result.current.shareDraft(
        {
          title: 'Черновик',
          text: 'Текст',
          attachments: [{ id: 'f1', name: 'фото.png', type: 'image/png', size: 4 }],
        },
        1,
        [FILE],
      ),
    );

    expect(storageMocks.loadRecordFile).not.toHaveBeenCalled();
    const payload = share.mock.calls[0][0] as { files: File[] };
    expect(payload.files[0].name).toMatch(/^Черновик-.*\.sfutask$/);
  });

  it('читает присланный файл задания', async () => {
    const { result } = renderHook(() => useItemShare());
    const text = JSON.stringify({
      app: 'sfedu-schedule',
      formatVersion: 1,
      kind: 'item',
      item: { id: 'x', text: 'Общее задание' },
      files: [],
    });
    const file = new File([text], 'zadanie.sfutask', { type: 'application/x-sfutask' });

    let shared = null;
    await act(async () => {
      shared = await result.current.readItemFile(file);
    });

    expect(shared).toMatchObject({ note: { text: 'Общее задание' }, files: [] });
  });

  it('не принимает слишком большой файл', async () => {
    const { result } = renderHook(() => useItemShare());
    const file = new File(['{}'], 'big.sfutask');
    Object.defineProperty(file, 'size', { value: 200 * 1024 * 1024 });

    let shared = null;
    await act(async () => {
      shared = await result.current.readItemFile(file);
    });

    expect(shared).toBeNull();
    expect(result.current.error).toBe('Файл больше 100 МБ.');
  });

  it('показывает ошибку разбора и чтения', async () => {
    const { result } = renderHook(() => useItemShare());

    let shared = null;
    await act(async () => {
      shared = await result.current.readItemFile(new File(['{}'], 'bad.sfutask'));
    });
    expect(shared).toBeNull();
    expect(result.current.error).toBe('Файл создан другим приложением.');

    const broken = new File(['x'], 'broken.sfutask');
    Object.defineProperty(broken, 'text', { value: () => Promise.reject(new Error('io')) });
    await act(async () => {
      shared = await result.current.readItemFile(broken);
    });
    expect(shared).toBeNull();
    expect(result.current.error).toBe('Не удалось прочитать файл.');
  });
});
