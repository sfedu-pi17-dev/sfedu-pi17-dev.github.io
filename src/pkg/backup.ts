// Резервная копия пользовательских данных. Формат — один JSON в файле `.sfusch`:
// настройки (только у полной копии) и личные записи с вложениями в base64.
// Кэш расписания и офлайн-оболочка сюда не входят: они восстановимы из сети.

import { dateKey } from './domain';
import { isArchiveRetention, normalizeDiscipline } from './records';
import { sanitizeAttachment, sanitizeItem } from './storage';
import type {
  BackupEnvelope,
  BackupFile,
  BackupKind,
  BackupSettings,
  ColorSchemeValue,
  Item,
  RecordFile,
  RecordsMap,
} from './types';

export const BACKUP_APP_ID = 'sfedu-schedule';
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_MIME = 'application/x-sfusch-backup';
export const BACKUP_EXTENSION = '.sfusch';
// .json — для копий, скачанных до появления своего расширения.
export const BACKUP_ACCEPT = `.sfusch,${BACKUP_MIME},.json`;
export const MAX_BACKUP_BYTES = 100 * 1024 * 1024;

export type BackupSummary = {
  kind: BackupKind;
  exportedAt: string;
  disciplines: number;
  active: number;
  archived: number;
  attachments: number;
  size: number;
};

export type ParsedBackup = {
  kind: BackupKind;
  exportedAt: string;
  settings: BackupSettings | null;
  records: RecordsMap;
  files: RecordFile[];
  summary: BackupSummary;
};

export type BackupParseResult = { ok: true; backup: ParsedBackup } | { ok: false; error: string };

export type BackupSource = {
  settings: BackupSettings;
  records: RecordsMap;
  files: RecordFile[];
};

const COLOR_SCHEMES: readonly ColorSchemeValue[] = ['auto', 'light', 'dark'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
}

function sanitizeSettings(raw: unknown): BackupSettings | null {
  if (!isRecord(raw)) return null;
  return {
    homeworkEnabled: raw.homeworkEnabled === true,
    archiveRetention: isArchiveRetention(raw.archiveRetention) ? raw.archiveRetention : 'month',
    colorScheme: COLOR_SCHEMES.includes(raw.colorScheme as ColorSchemeValue)
      ? (raw.colorScheme as ColorSchemeValue)
      : 'auto',
    deselectedPairs: stringList(raw.deselectedPairs),
    gymPairs: stringList(raw.gymPairs),
    disabledExtraDisciplines: stringList(raw.disabledExtraDisciplines),
  };
}

function sanitizeRecords(raw: unknown): RecordsMap {
  if (!isRecord(raw)) return {};
  const records: RecordsMap = {};
  for (const [key, value] of Object.entries(raw)) {
    const discipline = normalizeDiscipline(key);
    if (!discipline || !Array.isArray(value)) continue;
    const items = value.map(sanitizeItem).filter((item): item is Item => item !== null);
    if (items.length) records[discipline] = items;
  }
  return records;
}

export function decodeBase64(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function sanitizeFiles(raw: unknown): RecordFile[] {
  if (!Array.isArray(raw)) return [];
  const files: RecordFile[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.dataBase64 !== 'string') continue;
    const attachment = sanitizeAttachment(entry);
    if (!attachment || seen.has(attachment.id)) continue;
    const bytes = decodeBase64(entry.dataBase64);
    if (!bytes) continue;
    seen.add(attachment.id);
    const blob = new Blob([bytes], { type: attachment.type || 'application/octet-stream' });
    files.push({ ...attachment, size: blob.size, blob });
  }
  return files;
}

export function encodeBlobBase64(blob: Blob): Promise<string> {
  return blob.arrayBuffer().then((buffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  });
}

export async function buildBackup(kind: BackupKind, source: BackupSource): Promise<BackupEnvelope> {
  const files: BackupFile[] = await Promise.all(
    source.files.map(async ({ blob, ...meta }) => ({
      ...meta,
      size: blob.size || meta.size,
      dataBase64: await encodeBlobBase64(blob),
    })),
  );
  return {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    kind,
    exportedAt: new Date().toISOString(),
    data: {
      ...(kind === 'full' ? { settings: source.settings } : {}),
      homework: { records: source.records, files },
    },
  };
}

export function describeBackup(backup: {
  kind: BackupKind;
  exportedAt: string;
  records: RecordsMap;
  files: Array<{ size: number }>;
}): BackupSummary {
  let active = 0;
  let archived = 0;
  let attachments = 0;
  for (const items of Object.values(backup.records)) {
    for (const item of items) {
      if (item.archivedAt) archived += 1;
      else active += 1;
      attachments += item.attachments?.length ?? 0;
    }
  }
  return {
    kind: backup.kind,
    exportedAt: backup.exportedAt,
    disciplines: Object.keys(backup.records).length,
    active,
    archived,
    attachments,
    size: backup.files.reduce((sum, file) => sum + (Number.isFinite(file.size) ? file.size : 0), 0),
  };
}

export function parseBackup(text: string): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Файл повреждён или это не резервная копия.' };
  }
  if (!isRecord(raw) || raw.app !== BACKUP_APP_ID) {
    return { ok: false, error: 'Файл создан другим приложением.' };
  }
  if (raw.formatVersion !== BACKUP_FORMAT_VERSION) {
    return {
      ok: false,
      error:
        typeof raw.formatVersion === 'number' && raw.formatVersion > BACKUP_FORMAT_VERSION
          ? 'Файл создан более новой версией приложения. Обновите приложение.'
          : 'Неподдерживаемая версия файла.',
    };
  }
  if (raw.kind !== 'full' && raw.kind !== 'homework') {
    return { ok: false, error: 'Неизвестный вид резервной копии.' };
  }
  if (!isRecord(raw.data) || !isRecord(raw.data.homework)) {
    return { ok: false, error: 'В файле нет данных для импорта.' };
  }
  const kind = raw.kind;
  const settings = kind === 'full' ? sanitizeSettings(raw.data.settings) : null;
  if (kind === 'full' && !settings) {
    return { ok: false, error: 'В файле нет настроек.' };
  }
  const records = sanitizeRecords(raw.data.homework.records);
  const files = sanitizeFiles(raw.data.homework.files);
  const exportedAt = typeof raw.exportedAt === 'string' ? raw.exportedAt : '';
  return {
    ok: true,
    backup: {
      kind,
      exportedAt,
      settings,
      records,
      files,
      summary: describeBackup({ kind, exportedAt, records, files }),
    },
  };
}

export function mergeRecords(local: RecordsMap, imported: RecordsMap): RecordsMap {
  const merged: RecordsMap = { ...local };
  for (const [discipline, importedItems] of Object.entries(imported)) {
    const localItems = Array.isArray(local[discipline]) ? local[discipline] : [];
    const importedIds = new Set(importedItems.map((item) => item.id));
    const items = [...importedItems, ...localItems.filter((item) => !importedIds.has(item.id))];
    merged[discipline] = [
      ...items.filter((item) => !item.archivedAt),
      ...items.filter((item) => item.archivedAt),
    ];
  }
  return merged;
}

export function mergeFiles(local: RecordFile[], imported: RecordFile[]): RecordFile[] {
  const byId = new Map(local.map((file) => [file.id, file]));
  for (const file of imported) byId.set(file.id, file);
  return [...byId.values()];
}

export function hasBackupRecords(records: RecordsMap): boolean {
  return Object.values(records).some((items) => items.length > 0);
}

export function backupFileName(kind: BackupKind, date: Date = new Date()): string {
  const prefix = kind === 'full' ? 'sfedu-backup' : 'sfedu-homework';
  return `${prefix}-${dateKey(date)}${BACKUP_EXTENSION}`;
}

export function serializeBackup(backup: BackupEnvelope): string {
  return JSON.stringify(backup, null, 2);
}
