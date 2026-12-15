import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ParsedBackup } from '@/pkg/backup';
import type { BackupSettings, RecordFile, RecordsMap } from '@/pkg/types';

import { useBackup } from './useBackup';

const backupMocks = vi.hoisted(() => ({
  parseBackup: vi.fn(),
  buildBackup: vi.fn(),
  mergeRecords: vi.fn(),
  mergeFiles: vi.fn(),
  hasBackupRecords: vi.fn(),
  backupFileName: vi.fn(),
  serializeBackup: vi.fn(),
}));

const storageMocks = vi.hoisted(() => ({
  applyBackupSettings: vi.fn(),
  loadAllRecordFiles: vi.fn(),
  loadBackupSettings: vi.fn(),
  loadRecords: vi.fn(),
  persistRecords: vi.fn(),
  replaceHomeworkData: vi.fn(),
}));

const pendingMocks = vi.hoisted(() => ({ onBackupFileOpened: vi.fn() }));

vi.mock('@/pkg/backup', () => ({
  BACKUP_MIME: 'application/x-sfusch-backup',
  MAX_BACKUP_BYTES: 100 * 1024 * 1024,
  parseBackup: backupMocks.parseBackup,
  buildBackup: backupMocks.buildBackup,
  mergeRecords: backupMocks.mergeRecords,
  mergeFiles: backupMocks.mergeFiles,
  hasBackupRecords: backupMocks.hasBackupRecords,
  backupFileName: backupMocks.backupFileName,
  serializeBackup: backupMocks.serializeBackup,
}));

vi.mock('@/pkg/storage', () => ({
  applyBackupSettings: storageMocks.applyBackupSettings,
  loadAllRecordFiles: storageMocks.loadAllRecordFiles,
  loadBackupSettings: storageMocks.loadBackupSettings,
  loadRecords: storageMocks.loadRecords,
  persistRecords: storageMocks.persistRecords,
  replaceHomeworkData: storageMocks.replaceHomeworkData,
}));

vi.mock('@/pkg/pendingBackup', () => ({
  onBackupFileOpened: pendingMocks.onBackupFileOpened,
}));

// Диалог в тесте не должен ходить по истории браузера: подменяем слой
// управляемым состоянием, как это делает настоящий useBackScreen.
vi.mock('@/hooks/useBackScreen', async () => {
  const { useState } = await import('react');
  return {
    useBackScreen: () => {
      const [value, setValue] = useState<unknown>(null);
      const open = (next: unknown) => {
        if (next !== null && next !== undefined) setValue(next);
      };
      const close = () => setValue(null);
      return [value, open, close] as const;
    },
  };
});

const SETTINGS: BackupSettings = {
  homeworkEnabled: true,
  archiveRetention: 'month',
  colorScheme: 'auto',
  deselectedPairs: [],
  gymPairs: [],
  disabledExtraDisciplines: [],
};

const RECORDS: RecordsMap = { Физика: [{ id: '1', text: 'Лаба' }] };

const FILES: RecordFile[] = [
  { id: 'f1', name: 'a.txt', type: 'text/plain', size: 3, blob: new Blob(['abc']) },
];

function makeParsed(overrides: Partial<ParsedBackup> = {}): ParsedBackup {
  return {
    kind: 'full',
    exportedAt: '2026-12-16T00:00:00.000Z',
    settings: SETTINGS,
    records: RECORDS,
    files: FILES,
    summary: {
      kind: 'full',
      exportedAt: '2026-12-16T00:00:00.000Z',
      disciplines: 1,
      active: 1,
      archived: 0,
      attachments: 0,
      size: 3,
    },
    ...overrides,
  };
}

function makeFile(size = 10): File {
  return {
    size,
    text: vi.fn().mockResolvedValue('{"app":"sfedu-schedule"}'),
  } as unknown as File;
}

function setup() {
  const onRecordsReload = vi.fn().mockResolvedValue(undefined);
  const onEnableRecords = vi.fn();
  const view = renderHook(() => useBackup({ onRecordsReload, onEnableRecords }));
  return { ...view, onRecordsReload, onEnableRecords };
}

beforeEach(() => {
  vi.clearAllMocks();
  storageMocks.loadRecords.mockResolvedValue({});
  storageMocks.loadAllRecordFiles.mockResolvedValue([]);
  storageMocks.loadBackupSettings.mockReturnValue(SETTINGS);
  storageMocks.persistRecords.mockResolvedValue(undefined);
  storageMocks.replaceHomeworkData.mockResolvedValue(undefined);
  backupMocks.serializeBackup.mockReturnValue('{}');
  backupMocks.backupFileName.mockReturnValue('sfedu-backup-2026-12-16.sfusch');
  backupMocks.hasBackupRecords.mockReturnValue(true);
  backupMocks.buildBackup.mockResolvedValue({ kind: 'full', data: {} });
  backupMocks.mergeRecords.mockReturnValue({ merged: true });
  backupMocks.mergeFiles.mockReturnValue([]);
  pendingMocks.onBackupFileOpened.mockReturnValue(() => {});
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:test'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('чтение файла', () => {
  it('разбирает копию и открывает диалог', async () => {
    const parsed = makeParsed();
    backupMocks.parseBackup.mockReturnValue({ ok: true, backup: parsed });
    const { result } = setup();

    await act(async () => {
      await result.current.openFile(makeFile());
    });

    expect(backupMocks.parseBackup).toHaveBeenCalledWith('{"app":"sfedu-schedule"}');
    expect(result.current.pending).toEqual(parsed);
    expect(result.current.busy).toBe(false);
  });

  it('отклоняет файл больше лимита до чтения', async () => {
    const { result } = setup();
    const file = makeFile(100 * 1024 * 1024 + 1);

    await act(async () => {
      await result.current.openFile(file);
    });

    expect(file.text).not.toHaveBeenCalled();
    expect(backupMocks.parseBackup).not.toHaveBeenCalled();
    expect(result.current.error).toContain('100 МБ');
  });

  it('показывает причину, если файл не подошёл', async () => {
    backupMocks.parseBackup.mockReturnValue({ ok: false, error: 'Файл повреждён.' });
    const { result } = setup();

    await act(async () => {
      await result.current.openFile(makeFile());
    });

    expect(result.current.error).toBe('Файл повреждён.');
    expect(result.current.pending).toBeNull();
  });

  it('ловит ошибку чтения файла', async () => {
    const file = {
      size: 10,
      text: vi.fn().mockRejectedValue(new Error('disk')),
    } as unknown as File;
    const { result } = setup();

    await act(async () => {
      await result.current.openFile(file);
    });

    expect(result.current.error).toContain('Не удалось прочитать файл');
  });
});

describe('экспорт', () => {
  it('собирает полную копию и скачивает файл', async () => {
    const { result } = setup();

    await act(async () => {
      await result.current.exportAll();
    });

    expect(backupMocks.buildBackup).toHaveBeenCalledWith('full', {
      settings: SETTINGS,
      records: {},
      files: [],
    });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
  });

  it('экспортирует только задания', async () => {
    const { result } = setup();

    await act(async () => {
      await result.current.exportHomework();
    });

    expect(backupMocks.buildBackup).toHaveBeenCalledWith(
      'homework',
      expect.objectContaining({ settings: SETTINGS }),
    );
  });

  it('показывает ошибку, если собрать копию не удалось', async () => {
    backupMocks.buildBackup.mockRejectedValue(new Error('quota'));
    const { result } = setup();

    await act(async () => {
      await result.current.exportAll();
    });

    expect(result.current.error).toContain('Не удалось создать резервную копию');
  });
});

describe('импорт', () => {
  it('объединяет записи и включает ДЗ', async () => {
    const parsed = makeParsed({ settings: null });
    backupMocks.parseBackup.mockReturnValue({ ok: true, backup: parsed });
    const { result, onRecordsReload, onEnableRecords } = setup();

    await act(async () => {
      await result.current.openFile(makeFile());
    });
    await act(async () => {
      await result.current.applyImport('merge');
    });

    expect(backupMocks.mergeRecords).toHaveBeenCalledWith({}, parsed.records);
    expect(storageMocks.persistRecords).toHaveBeenCalledWith({ merged: true }, []);
    expect(onEnableRecords).toHaveBeenCalledTimes(1);
    expect(onRecordsReload).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBeNull();
  });

  it('заменяет задания целиком', async () => {
    const parsed = makeParsed({ settings: null, kind: 'homework' });
    backupMocks.parseBackup.mockReturnValue({ ok: true, backup: parsed });
    const { result } = setup();

    await act(async () => {
      await result.current.openFile(makeFile());
    });
    await act(async () => {
      await result.current.applyImport('replace');
    });

    expect(storageMocks.replaceHomeworkData).toHaveBeenCalledWith(parsed.records, parsed.files);
    expect(storageMocks.persistRecords).not.toHaveBeenCalled();
  });

  it('применяет настройки и перезапускает приложение при их изменении', async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });

    const parsed = makeParsed({ settings: { ...SETTINGS, colorScheme: 'dark' } });
    backupMocks.parseBackup.mockReturnValue({ ok: true, backup: parsed });
    const { result } = setup();

    await act(async () => {
      await result.current.openFile(makeFile());
    });
    await act(async () => {
      await result.current.applyImport('merge');
    });

    expect(storageMocks.applyBackupSettings).toHaveBeenCalledWith(parsed.settings);
    expect(reload).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('не включает ДЗ, если в копии нет записей', async () => {
    backupMocks.hasBackupRecords.mockReturnValue(false);
    const parsed = makeParsed({ settings: null, records: {}, files: [] });
    backupMocks.parseBackup.mockReturnValue({ ok: true, backup: parsed });
    const { result, onEnableRecords } = setup();

    await act(async () => {
      await result.current.openFile(makeFile());
    });
    await act(async () => {
      await result.current.applyImport('merge');
    });

    expect(onEnableRecords).not.toHaveBeenCalled();
  });

  it('показывает ошибку записи и не закрывает диалог', async () => {
    storageMocks.persistRecords.mockRejectedValue(new Error('quota'));
    const parsed = makeParsed({ settings: null });
    backupMocks.parseBackup.mockReturnValue({ ok: true, backup: parsed });
    const { result } = setup();

    await act(async () => {
      await result.current.openFile(makeFile());
    });
    await act(async () => {
      await result.current.applyImport('merge');
    });

    expect(result.current.error).toContain('Не удалось записать данные');
    expect(result.current.pending).toEqual(parsed);
  });
});
