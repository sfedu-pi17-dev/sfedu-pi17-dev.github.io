// Одна запись в отдельном файле `.sfutask` — чтобы поделиться заданием или
// заметкой с другим человеком. Формат повторяет резервную копию, но содержит
// ровно одну запись и её вложения; настройки и другие дисциплины не попадают.

import { BACKUP_APP_ID, decodeBase64, encodeBlobBase64 } from './backup';
import { dateKey } from './domain';
import { sanitizeAttachment, sanitizeItem } from './storage';
import type { Attachment, Item, ItemNote, RecordFile } from './types';

export const ITEM_SHARE_FORMAT_VERSION = 1;
export const ITEM_SHARE_MIME = 'application/x-sfutask';
export const ITEM_SHARE_EXTENSION = '.sfutask';
// .json — для файлов, пересланных мессенджером без сохранения расширения.
export const ITEM_SHARE_ACCEPT = `.sfutask,${ITEM_SHARE_MIME},.json`;
export const MAX_ITEM_SHARE_BYTES = 100 * 1024 * 1024;

type SharedFile = Attachment & { dataBase64: string };

export type ItemShareEnvelope = {
  app: string;
  formatVersion: number;
  kind: 'item';
  exportedAt: string;
  item: Item;
  files: SharedFile[];
};

export type SharedItem = {
  // id исходной карточки: по нему при импорте узнаём, что такая запись уже есть.
  id: string;
  note: ItemNote;
  createdAt: number;
  files: RecordFile[];
};

export type ItemShareParseResult = { ok: true; shared: SharedItem } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function makeId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function sanitizeFiles(raw: unknown, attachments: Attachment[]): RecordFile[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set(attachments.map((attachment) => attachment.id));
  const files: RecordFile[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.dataBase64 !== 'string') continue;
    const attachment = sanitizeAttachment(entry);
    if (!attachment || seen.has(attachment.id) || !allowed.has(attachment.id)) continue;
    const bytes = decodeBase64(entry.dataBase64);
    if (!bytes) continue;
    seen.add(attachment.id);
    const blob = new Blob([bytes], { type: attachment.type || 'application/octet-stream' });
    files.push({ ...attachment, size: blob.size, blob });
  }
  return files;
}

// Собирает файл задания. id сохраняем от карточки (uuid), чтобы повторный
// импорт того же файла можно было узнать; для черновика без id генерируем новый.
// Вложения без blob'а (например, файл уже удалён) просто не попадают в файл —
// сама запись от этого не ломается.
export async function buildItemShare(
  note: ItemNote,
  createdAt: number,
  files: RecordFile[] = [],
  id?: string,
): Promise<ItemShareEnvelope> {
  const item = sanitizeItem({ ...note, id: id?.trim() || makeId(), createdAt });
  if (!item) throw new Error('Пустая запись');
  const byId = new Map(files.map((file) => [file.id, file]));
  const shared = await Promise.all(
    (item.attachments ?? []).flatMap((attachment) => {
      const file = byId.get(attachment.id);
      if (!file?.blob) return [];
      return [
        encodeBlobBase64(file.blob).then((dataBase64) => ({
          ...attachment,
          size: file.blob.size || attachment.size,
          dataBase64,
        })),
      ];
    }),
  );
  return {
    app: BACKUP_APP_ID,
    formatVersion: ITEM_SHARE_FORMAT_VERSION,
    kind: 'item',
    exportedAt: new Date().toISOString(),
    item,
    files: shared,
  };
}

export function parseItemShare(text: string): ItemShareParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Файл повреждён или это не задание.' };
  }
  if (!isRecord(raw) || raw.app !== BACKUP_APP_ID) {
    return { ok: false, error: 'Файл создан другим приложением.' };
  }
  if (raw.formatVersion !== ITEM_SHARE_FORMAT_VERSION) {
    return {
      ok: false,
      error:
        typeof raw.formatVersion === 'number' && raw.formatVersion > ITEM_SHARE_FORMAT_VERSION
          ? 'Файл создан более новой версией приложения. Обновите приложение.'
          : 'Неподдерживаемая версия файла.',
    };
  }
  if (raw.kind !== 'item') {
    return { ok: false, error: 'Это не отдельное задание, а резервная копия.' };
  }
  const item = sanitizeItem(raw.item);
  if (!item) {
    return { ok: false, error: 'В файле нет задания.' };
  }
  const files = sanitizeFiles(raw.files, item.attachments ?? []);
  return {
    ok: true,
    shared: {
      id: item.id,
      note: {
        kind: item.kind,
        title: item.title,
        text: item.text,
        deadline: item.deadline,
        html: item.html,
        attachments: item.attachments,
      },
      createdAt: item.createdAt ?? Date.now(),
      files,
    },
  };
}

// Имя по заголовку (или началу текста): так в мессенджере видно, чем делятся.
export function itemShareFileName(note: ItemNote, date: Date = new Date()): string {
  const source = (note.title || note.text || '').replace(/\s+/g, ' ').trim();
  const slug = source
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .trim()
    .slice(0, 40)
    .trim()
    .replace(/\s+/g, '-');
  return `${slug || 'zadanie'}-${dateKey(date)}${ITEM_SHARE_EXTENSION}`;
}

export function serializeItemShare(share: ItemShareEnvelope): string {
  return JSON.stringify(share, null, 2);
}
