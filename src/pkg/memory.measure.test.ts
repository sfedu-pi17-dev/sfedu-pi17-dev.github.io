// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { clearMemoryCategory, measureMemory } from './memory';

const storageMocks = vi.hoisted(() => ({
  clearHomeworkData: vi.fn(),
  clearScheduleCache: vi.fn(),
  clearSchedulePreferences: vi.fn(),
  loadDeselectedPairs: vi.fn(),
  loadDisabledExtraDisciplines: vi.fn(),
  loadGymPairs: vi.fn(),
  loadHomeworkFiles: vi.fn(),
  loadRecords: vi.fn(),
  persistRecords: vi.fn(),
}));

vi.mock('./storage', () => storageMocks);

function createStorageMock() {
  const store: Record<string, string> = {};
  return {
    store,
    getItem: (key: string) => (key in store ? store[key] : null),
    setItem: (key: string, value: string) => {
      store[key] = String(value);
    },
    removeItem: (key: string) => {
      delete store[key];
    },
  };
}

function bytes(value: unknown): number {
  return new Blob([JSON.stringify(value)]).size;
}

function makeCaches(names: string[], size = 5, matchNull = false) {
  const match = vi.fn(async () =>
    matchNull
      ? null
      : {
          clone: () => ({ blob: async () => new Blob([new Uint8Array(size)]) }),
        },
  );
  return {
    keys: vi.fn(async () => names),
    open: vi.fn(async () => ({ keys: async () => ['a', 'b'], match })),
    delete: vi.fn(async () => true),
    match,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  const localStorageMock = createStorageMock();
  globalThis.localStorage = localStorageMock as unknown as Storage;
  storageMocks.loadDeselectedPairs.mockReturnValue([]);
  storageMocks.loadGymPairs.mockReturnValue([]);
  storageMocks.loadDisabledExtraDisciplines.mockReturnValue([]);
  storageMocks.loadRecords.mockResolvedValue({});
  storageMocks.loadHomeworkFiles.mockResolvedValue([]);
  storageMocks.persistRecords.mockResolvedValue(undefined);
  vi.stubGlobal('caches', undefined);
});

describe('measureMemory', () => {
  it('суммирует localStorage, оболочку и задания', async () => {
    const localStorageMock = localStorage as unknown as ReturnType<typeof createStorageMock>;
    localStorageMock.store['sfedu.schedule'] = JSON.stringify([{ week: 'upper' }]);
    storageMocks.loadDeselectedPairs.mockReturnValue(['upper|пн|1']);
    storageMocks.loadRecords.mockResolvedValue({ Физика: [{ id: '1', text: 'Лаба' }] });
    storageMocks.loadHomeworkFiles.mockResolvedValue([{ id: 'f1', size: 700 }]);
    vi.stubGlobal('caches', makeCaches(['workbox-precache-v2-test']));

    const parts = await measureMemory();

    expect(parts.scheduleCache).toBe(new Blob([localStorageMock.store['sfedu.schedule']]).size);
    expect(parts.appShell).toBe(10);
    expect(parts.schedulePrefs).toBe(bytes(['upper|пн|1']));
    expect(parts.homework).toBe(bytes({ Физика: [{ id: '1', text: 'Лаба' }] }) + 700);
    expect(parts.archive).toBe(0);
  });

  it('делит задания и вложения между активными и архивом', async () => {
    const active = {
      id: 'active',
      text: 'Сделать',
      attachments: [{ id: 'f-active', name: 'a.png', type: 'image/png', size: 100 }],
    };
    const archived = {
      id: 'archived',
      text: 'Сделано',
      archivedAt: 1_700_000_000_000,
      attachments: [{ id: 'f-archived', name: 'b.png', type: 'image/png', size: 300 }],
    };
    storageMocks.loadRecords.mockResolvedValue({ Физика: [active, archived] });
    storageMocks.loadHomeworkFiles.mockResolvedValue([
      { id: 'f-active', size: 100 },
      { id: 'f-archived', size: 300 },
    ]);

    const parts = await measureMemory();

    expect(parts.homework).toBe(bytes({ Физика: [active] }) + 100);
    expect(parts.archive).toBe(bytes({ Физика: [archived] }) + 300);
  });

  it('вложение, оставшееся и в активных, и в архиве, считает активным', async () => {
    const attachment = { id: 'f-shared', name: 'a.png', type: 'image/png', size: 100 };
    storageMocks.loadRecords.mockResolvedValue({
      Физика: [
        { id: 'active', text: 'Сделать', attachments: [attachment] },
        { id: 'archived', text: 'Сделано', archivedAt: 1, attachments: [attachment] },
      ],
    });
    storageMocks.loadHomeworkFiles.mockResolvedValue([{ id: 'f-shared', size: 100 }]);

    const parts = await measureMemory();

    expect(parts.homework).toBe(
      bytes({ Физика: [{ id: 'active', text: 'Сделать', attachments: [attachment] }] }) + 100,
    );
    expect(parts.archive).toBe(
      bytes({
        Физика: [{ id: 'archived', text: 'Сделано', archivedAt: 1, attachments: [attachment] }],
      }),
    );
  });

  it('пустые данные дают нули', async () => {
    expect(await measureMemory()).toEqual({
      scheduleCache: 0,
      appShell: 0,
      schedulePrefs: 0,
      homework: 0,
      archive: 0,
    });
  });

  it('не падает, если Cache Storage недоступен или сломан', async () => {
    const broken = makeCaches(['workbox-precache-v2-test']);
    broken.open.mockRejectedValue(new Error('denied'));
    vi.stubGlobal('caches', broken);

    expect((await measureMemory()).appShell).toBe(0);
  });

  it('пропускает ответы, которых уже нет в кэше', async () => {
    vi.stubGlobal('caches', makeCaches(['workbox-precache-v2-test'], 5, true));
    expect((await measureMemory()).appShell).toBe(0);
  });

  it('не падает, если хранилище заданий недоступно', async () => {
    storageMocks.loadRecords.mockRejectedValue(new Error('denied'));
    expect((await measureMemory()).homework).toBe(0);
  });
});

describe('clearMemoryCategory', () => {
  it('чистит кэш расписания', async () => {
    const cachesMock = makeCaches(['workbox-precache-v2-test', 'schedule-csv-v1']);
    vi.stubGlobal('caches', cachesMock);

    await clearMemoryCategory('scheduleCache');

    expect(storageMocks.clearScheduleCache).toHaveBeenCalledTimes(1);
    expect(cachesMock.delete).toHaveBeenCalledWith('schedule-csv-v1');
    expect(cachesMock.delete).toHaveBeenCalledTimes(1);
  });

  it('чистит только офлайн-оболочку', async () => {
    const cachesMock = makeCaches(['workbox-precache-v2-a', 'workbox-precache-v2-b', 'other']);
    vi.stubGlobal('caches', cachesMock);

    await clearMemoryCategory('appShell');

    expect(cachesMock.delete).toHaveBeenCalledTimes(2);
    expect(cachesMock.delete).toHaveBeenCalledWith('workbox-precache-v2-a');
    expect(cachesMock.delete).toHaveBeenCalledWith('workbox-precache-v2-b');
  });

  it('чистит пометки пар', async () => {
    await clearMemoryCategory('schedulePrefs');
    expect(storageMocks.clearSchedulePreferences).toHaveBeenCalledTimes(1);
  });

  it('чистит задания', async () => {
    await clearMemoryCategory('homework');
    expect(storageMocks.clearHomeworkData).toHaveBeenCalledTimes(1);
  });

  it('чистит только архив, оставляя активные задания и их файлы', async () => {
    storageMocks.loadRecords.mockResolvedValue({
      Физика: [
        { id: 'active', text: 'Сделать', attachments: [{ id: 'f-active' }] },
        { id: 'archived', text: 'Сделано', archivedAt: 1, attachments: [{ id: 'f-archived' }] },
      ],
      Химия: [{ id: 'old', text: 'Старое', archivedAt: 2 }],
    });

    await clearMemoryCategory('archive');

    expect(storageMocks.persistRecords).toHaveBeenCalledWith(
      { Физика: [{ id: 'active', text: 'Сделать', attachments: [{ id: 'f-active' }] }] },
      [],
      ['f-archived'],
    );
    expect(storageMocks.clearHomeworkData).not.toHaveBeenCalled();
  });

  it('не трогает файл, на который ссылается активная запись', async () => {
    const shared = { id: 'f-shared', name: 'a.png', type: 'image/png', size: 10 };
    storageMocks.loadRecords.mockResolvedValue({
      Физика: [
        { id: 'active', text: 'Сделать', attachments: [shared] },
        { id: 'archived', text: 'Сделано', archivedAt: 1, attachments: [shared] },
      ],
    });

    await clearMemoryCategory('archive');

    expect(storageMocks.persistRecords).toHaveBeenCalledWith(
      { Физика: [{ id: 'active', text: 'Сделать', attachments: [shared] }] },
      [],
      [],
    );
  });

  it('молча пропускает недоступный Cache Storage', async () => {
    const cachesMock = makeCaches([], 5);
    cachesMock.keys.mockRejectedValue(new Error('denied'));
    vi.stubGlobal('caches', cachesMock);

    await expect(clearMemoryCategory('appShell')).resolves.toBeUndefined();
  });
});
