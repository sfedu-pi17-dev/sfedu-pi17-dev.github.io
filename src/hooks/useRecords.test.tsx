import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecordsMap } from '@/pkg/types';

import { useRecords } from './useRecords';

const storageMocks = vi.hoisted(() => ({
  loadArchiveRetention: vi.fn(),
  loadRecords: vi.fn(),
  persistRecords: vi.fn(),
  saveArchiveRetention: vi.fn(),
}));

vi.mock('@/pkg/storage', () => ({
  loadArchiveRetention: storageMocks.loadArchiveRetention,
  loadRecords: storageMocks.loadRecords,
  persistRecords: storageMocks.persistRecords,
  saveArchiveRetention: storageMocks.saveArchiveRetention,
}));

const SHARED = { id: 'f1', name: 'фото.png', type: 'image/png', size: 4 };

const MAP: RecordsMap = {
  Физика: [
    { id: 'a', text: 'Первое', attachments: [SHARED] },
    { id: 'b', text: 'Второе', attachments: [SHARED] },
  ],
};

beforeEach(() => {
  storageMocks.loadArchiveRetention.mockReturnValue('month');
  storageMocks.loadRecords.mockResolvedValue(MAP);
  storageMocks.persistRecords.mockReset();
});

describe('useRecords', () => {
  it('не удаляет файл, пока на него ссылается другая запись', async () => {
    const { result } = renderHook(() => useRecords());
    await waitFor(() => expect(result.current.itemsFor('Физика')).toHaveLength(2));

    act(() => result.current.remove('Физика', 'a'));

    expect(storageMocks.persistRecords).toHaveBeenLastCalledWith(
      { Физика: [{ id: 'b', text: 'Второе', attachments: [SHARED] }] },
      [],
      [],
    );
  });

  it('удаляет файл, когда последняя ссылка ушла', async () => {
    const { result } = renderHook(() => useRecords());
    await waitFor(() => expect(result.current.itemsFor('Физика')).toHaveLength(2));

    act(() => result.current.removeMany('Физика', ['a', 'b']));

    expect(storageMocks.persistRecords).toHaveBeenLastCalledWith({}, [], ['f1']);
  });

  it('сохраняет id из присланного файла, чтобы повторный импорт его узнал', async () => {
    const { result } = renderHook(() => useRecords());
    await waitFor(() => expect(result.current.itemsFor('Физика')).toHaveLength(2));

    act(() => result.current.add('Физика', { text: 'Импорт' }, [], 'shared-1'));

    const saved = storageMocks.persistRecords.mock.calls.at(-1)?.[0] as RecordsMap;
    expect(saved.Физика.at(-1)).toMatchObject({ id: 'shared-1', text: 'Импорт' });
  });

  it('занятый id заменяет новым id', async () => {
    const { result } = renderHook(() => useRecords());
    await waitFor(() => expect(result.current.itemsFor('Физика')).toHaveLength(2));

    act(() => result.current.add('Физика', { text: 'Копия' }, [], 'a'));

    const saved = storageMocks.persistRecords.mock.calls.at(-1)?.[0] as RecordsMap;
    const added = saved.Физика.at(-1);
    expect(added?.text).toBe('Копия');
    expect(added?.id).not.toBe('a');
    expect(added?.id).not.toBe('b');
  });

  it('чистит файл, который больше не упоминается в записях при переносе в архив', async () => {
    storageMocks.loadArchiveRetention.mockReturnValue('immediate');
    const { result } = renderHook(() => useRecords());
    await waitFor(() => expect(result.current.itemsFor('Физика')).toHaveLength(2));

    act(() => result.current.archive('Физика', 'a'));

    expect(storageMocks.persistRecords).toHaveBeenLastCalledWith(
      { Физика: [{ id: 'b', text: 'Второе', attachments: [SHARED] }] },
      [],
      [],
    );
  });
});
