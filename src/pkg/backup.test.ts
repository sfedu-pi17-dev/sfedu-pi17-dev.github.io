// @vitest-environment node
import { describe, expect, it } from 'vitest';

import type { BackupSettings, RecordFile, RecordsMap } from '@/pkg/types';

import {
  BACKUP_APP_ID,
  BACKUP_EXTENSION,
  BACKUP_FORMAT_VERSION,
  BACKUP_MIME,
  backupFileName,
  buildBackup,
  describeBackup,
  mergeFiles,
  mergeRecords,
  parseBackup,
  serializeBackup,
} from './backup';

const SETTINGS: BackupSettings = {
  homeworkEnabled: true,
  archiveRetention: 'week',
  colorScheme: 'dark',
  deselectedPairs: ['upper|пн|1'],
  gymPairs: ['lower|ср|2'],
  disabledExtraDisciplines: ['Программирование'],
};

const RECORDS: RecordsMap = {
  'Высшая математика': [
    {
      id: 'a',
      text: 'Лаба',
      createdAt: 1000,
      deadline: '2026-12-20',
      attachments: [{ id: 'f1', name: 'a.txt', type: 'text/plain', size: 3, offset: 0 }],
    },
    { id: 'b', text: 'Старое', archivedAt: 2000 },
  ],
  Физика: [{ id: 'c', text: 'Конспект', kind: 'note' }],
};

function makeFiles(): RecordFile[] {
  return [
    {
      id: 'f1',
      name: 'a.txt',
      type: 'text/plain',
      size: 3,
      blob: new Blob(['abc'], { type: 'text/plain' }),
    },
  ];
}

async function makeBackup(kind: 'full' | 'homework' = 'full') {
  return buildBackup(kind, { settings: SETTINGS, records: RECORDS, files: makeFiles() });
}

describe('формат резервной копии', () => {
  it('полная копия переживает сериализацию и разбор', async () => {
    const backup = await makeBackup();
    const result = parseBackup(serializeBackup(backup));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.kind).toBe('full');
    expect(result.backup.settings).toEqual(SETTINGS);
    expect(result.backup.records).toEqual(RECORDS);
    expect(result.backup.files).toHaveLength(1);
    expect(result.backup.files[0].name).toBe('a.txt');
    expect(await result.backup.files[0].blob.text()).toBe('abc');
  });

  it('в копии только заданий нет настроек', async () => {
    const backup = await makeBackup('homework');
    expect(backup.data.settings).toBeUndefined();

    const result = parseBackup(serializeBackup(backup));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.kind).toBe('homework');
    expect(result.backup.settings).toBeNull();
    expect(result.backup.records).toEqual(RECORDS);
  });

  it('константы описывают свой формат', () => {
    expect(BACKUP_APP_ID).toBe('sfedu-schedule');
    expect(BACKUP_MIME).toBe('application/x-sfusch-backup');
    expect(BACKUP_EXTENSION).toBe('.sfusch');
  });

  it('имя файла зависит от вида и даты', () => {
    const date = new Date(2026, 11, 16);
    expect(backupFileName('full', date)).toBe('sfedu-backup-2026-12-16.sfusch');
    expect(backupFileName('homework', date)).toBe('sfedu-homework-2026-12-16.sfusch');
  });
});

describe('ошибки разбора', () => {
  it('битый JSON', () => {
    const result = parseBackup('{not json');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('повреждён');
  });

  it('файл другого приложения', () => {
    const result = parseBackup(JSON.stringify({ app: 'other', formatVersion: 1 }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('другим приложением');
  });

  it('будущая версия формата', () => {
    const result = parseBackup(
      JSON.stringify({
        app: BACKUP_APP_ID,
        formatVersion: BACKUP_FORMAT_VERSION + 1,
        kind: 'homework',
        data: { homework: { records: {}, files: [] } },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('более новой версией');
  });

  it('неизвестный вид копии', () => {
    const result = parseBackup(
      JSON.stringify({
        app: BACKUP_APP_ID,
        formatVersion: BACKUP_FORMAT_VERSION,
        kind: 'settings',
        data: { homework: { records: {}, files: [] } },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('вид резервной копии');
  });

  it('нет блока с заданиями', () => {
    const result = parseBackup(
      JSON.stringify({
        app: BACKUP_APP_ID,
        formatVersion: BACKUP_FORMAT_VERSION,
        kind: 'homework',
        data: {},
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('нет данных');
  });

  it('полная копия без настроек', () => {
    const result = parseBackup(
      JSON.stringify({
        app: BACKUP_APP_ID,
        formatVersion: BACKUP_FORMAT_VERSION,
        kind: 'full',
        data: { homework: { records: {}, files: [] } },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('нет настроек');
  });
});

describe('санитизация импорта', () => {
  it('отбрасывает битые записи и вложения, не роняя импорт', () => {
    const result = parseBackup(
      JSON.stringify({
        app: BACKUP_APP_ID,
        formatVersion: BACKUP_FORMAT_VERSION,
        kind: 'homework',
        exportedAt: '2026-12-16T00:00:00.000Z',
        data: {
          homework: {
            records: {
              '  Физика  ': [
                { id: '1', text: '  Лаба  ', attachments: [{ id: 'f1', name: 'x.txt' }] },
                { id: '', text: 'без id' },
                { id: '2', text: '   ' },
                'not an object',
              ],
              '   ': [{ id: '3', text: 'пустой ключ' }],
              Биология: [],
            },
            files: [
              {
                id: 'f1',
                name: 'x.txt',
                type: 'text/plain',
                size: 1,
                dataBase64: btoa('x'),
              },
              {
                id: 'f1',
                name: 'дубль.txt',
                type: 'text/plain',
                size: 1,
                dataBase64: btoa('y'),
              },
              { id: 'bad', name: 'bad.txt', type: '', size: 0, dataBase64: '!!!' },
            ],
          },
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.records).toEqual({
      Физика: [
        {
          id: '1',
          text: 'Лаба',
          attachments: [{ id: 'f1', name: 'x.txt', type: '', size: 0 }],
        },
      ],
    });
    expect(result.backup.files).toHaveLength(1);
    expect(result.backup.files[0].name).toBe('x.txt');
  });

  it('без настроек подставляет безопасные значения', async () => {
    const backup = await makeBackup();
    const raw = JSON.parse(serializeBackup(backup)) as Record<string, unknown>;
    (raw.data as Record<string, unknown>).settings = {
      homeworkEnabled: 'yes',
      archiveRetention: 'forever',
      colorScheme: 'neon',
      deselectedPairs: ['ok', 5],
      gymPairs: null,
      disabledExtraDisciplines: ['  ', 'Физика'],
    };

    const result = parseBackup(JSON.stringify(raw));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.settings).toEqual({
      homeworkEnabled: false,
      archiveRetention: 'month',
      colorScheme: 'auto',
      deselectedPairs: ['ok'],
      gymPairs: [],
      disabledExtraDisciplines: ['Физика'],
    });
  });
});

describe('слияние', () => {
  it('импорт побеждает по id, локальные уникальные остаются, архив в конце', () => {
    const local: RecordsMap = {
      A: [
        { id: '1', text: 'local 1' },
        { id: '2', text: 'local 2' },
        { id: '3', text: 'local archive', archivedAt: 5 },
      ],
      B: [{ id: 'b', text: 'local B' }],
    };
    const imported: RecordsMap = {
      A: [
        { id: '2', text: 'import 2' },
        { id: '4', text: 'import archive', archivedAt: 9 },
        { id: '1', text: 'import 1' },
      ],
    };

    const merged = mergeRecords(local, imported);
    expect(merged.A.map((item) => item.id)).toEqual(['2', '1', '4', '3']);
    expect(merged.A[0].text).toBe('import 2');
    expect(merged.B).toEqual(local.B);
    expect(local.A.map((item) => item.id)).toEqual(['1', '2', '3']);
  });

  it('файлы сливаются по id, импортированные перезаписывают', () => {
    const local = makeFiles();
    const imported: RecordFile[] = [
      {
        id: 'f1',
        name: 'new.txt',
        type: 'text/plain',
        size: 1,
        blob: new Blob(['n']),
      },
      {
        id: 'f2',
        name: 'second.txt',
        type: 'text/plain',
        size: 1,
        blob: new Blob(['s']),
      },
    ];
    const merged = mergeFiles(local, imported);
    expect(merged.map((file) => file.id)).toEqual(['f1', 'f2']);
    expect(merged[0].name).toBe('new.txt');
  });
});

describe('сводка', () => {
  it('считает дисциплины, активные, архив и размер вложений', () => {
    const summary = describeBackup({
      kind: 'full',
      exportedAt: '2026-12-16T00:00:00.000Z',
      records: RECORDS,
      files: makeFiles(),
    });
    expect(summary).toEqual({
      kind: 'full',
      exportedAt: '2026-12-16T00:00:00.000Z',
      disciplines: 2,
      active: 2,
      archived: 1,
      attachments: 1,
      size: 3,
    });
  });
});
