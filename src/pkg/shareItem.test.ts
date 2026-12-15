// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  buildItemShare,
  ITEM_SHARE_EXTENSION,
  itemShareFileName,
  parseItemShare,
  serializeItemShare,
} from './shareItem';
import type { ItemNote, RecordFile } from './types';

const NOTE: ItemNote = {
  title: 'Лабораторная работа',
  text: 'Сделать до пары',
  deadline: '2026-12-20',
  attachments: [{ id: 'f1', name: 'фото.png', type: 'image/png', size: 4 }],
};

const FILE: RecordFile = {
  id: 'f1',
  name: 'фото.png',
  type: 'image/png',
  size: 4,
  blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' }),
};

describe('buildItemShare', () => {
  it('собирает запись с вложением и читается обратно', async () => {
    const envelope = await buildItemShare(NOTE, 1_700_000_000_000, [FILE]);
    const result = parseItemShare(serializeItemShare(envelope));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.shared.note).toMatchObject({
      title: 'Лабораторная работа',
      text: 'Сделать до пары',
      deadline: '2026-12-20',
    });
    expect(result.shared.createdAt).toBe(1_700_000_000_000);
    expect(result.shared.id).toBe(envelope.item.id);
    expect(result.shared.files).toHaveLength(1);
    expect(result.shared.files[0].blob.size).toBe(4);
  });

  it('сохраняет id карточки, чтобы повторный импорт её узнал', async () => {
    const envelope = await buildItemShare(NOTE, 1, [], 'card-uuid');
    expect(envelope.item.id).toBe('card-uuid');
    const result = parseItemShare(serializeItemShare(envelope));
    expect(result.ok && result.shared.id).toBe('card-uuid');
  });

  it('вложение без файла остаётся в записи, но без данных', async () => {
    const envelope = await buildItemShare(NOTE, 1, []);
    expect(envelope.files).toEqual([]);
    expect(envelope.item.attachments).toHaveLength(1);
  });

  it('пустую запись не отправляет', async () => {
    await expect(buildItemShare({ title: '  ', text: '' }, 1)).rejects.toThrow('Пустая запись');
  });
});

describe('parseItemShare', () => {
  it('битый JSON', () => {
    expect(parseItemShare('{')).toEqual({
      ok: false,
      error: 'Файл повреждён или это не задание.',
    });
  });

  it('файл другого приложения', () => {
    expect(parseItemShare(JSON.stringify({ app: 'other' }))).toEqual({
      ok: false,
      error: 'Файл создан другим приложением.',
    });
  });

  it('версия из будущего и неизвестная версия', () => {
    const base = { app: 'sfedu-schedule', formatVersion: 2, kind: 'item' };
    expect(parseItemShare(JSON.stringify(base))).toEqual({
      ok: false,
      error: 'Файл создан более новой версией приложения. Обновите приложение.',
    });
    expect(parseItemShare(JSON.stringify({ ...base, formatVersion: 0 }))).toEqual({
      ok: false,
      error: 'Неподдерживаемая версия файла.',
    });
  });

  it('это резервная копия, а не задание', () => {
    expect(
      parseItemShare(JSON.stringify({ app: 'sfedu-schedule', formatVersion: 1, kind: 'full' })),
    ).toEqual({ ok: false, error: 'Это не отдельное задание, а резервная копия.' });
  });

  it('в файле нет задания', () => {
    expect(
      parseItemShare(
        JSON.stringify({ app: 'sfedu-schedule', formatVersion: 1, kind: 'item', item: {} }),
      ),
    ).toEqual({ ok: false, error: 'В файле нет задания.' });
  });

  it('чистит лишние вложения и файлы', () => {
    const text = JSON.stringify({
      app: 'sfedu-schedule',
      formatVersion: 1,
      kind: 'item',
      item: {
        id: 'x',
        text: 'Текст',
        attachments: [
          { id: 'f1', name: 'фото.png', type: 'image/png', size: 4 },
          { id: '', name: 'битое' },
        ],
      },
      files: [
        { id: 'f1', name: 'фото.png', type: 'image/png', size: 4, dataBase64: 'AQIDBA==' },
        { id: 'f2', name: 'лишний.png', type: 'image/png', size: 1, dataBase64: 'AQ==' },
        { id: 'f1', name: 'фото.png', type: 'image/png', size: 4, dataBase64: 'AQIDBA==' },
      ],
    });

    const result = parseItemShare(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.shared.note.attachments).toEqual([
      { id: 'f1', name: 'фото.png', type: 'image/png', size: 4 },
    ]);
    expect(result.shared.files.map((file) => file.id)).toEqual(['f1']);
  });
});

describe('itemShareFileName', () => {
  it('делает имя из заголовка', () => {
    expect(itemShareFileName({ title: 'Лабораторная работа' }, new Date(2026, 11, 16))).toBe(
      `Лабораторная-работа-2026-12-16${ITEM_SHARE_EXTENSION}`,
    );
  });

  it('без заголовка берёт начало текста и чистит запрещённые символы', () => {
    expect(itemShareFileName({ text: 'Тема: отчёт / черновик' }, new Date(2026, 11, 16))).toBe(
      `Тема-отчёт-черновик-2026-12-16${ITEM_SHARE_EXTENSION}`,
    );
  });

  it('без текста даёт запасное имя', () => {
    expect(itemShareFileName({}, new Date(2026, 11, 16))).toBe(
      `zadanie-2026-12-16${ITEM_SHARE_EXTENSION}`,
    );
  });
});
