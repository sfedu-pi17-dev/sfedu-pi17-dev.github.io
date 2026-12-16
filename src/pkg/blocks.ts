// Блоки на экране дисциплины: необязательные плагины поверх заметок.
// Виды: посещаемость со счётчиком пар и календарём отметок и текстовый блок
// (мой балл, препод) — небольшая заметка из одного поля.
// Здесь только чистые операции над данными, без React и localStorage.

import { isDateKey, sanitizeAttachment } from './records';
import type {
  Attachment,
  AttendanceBlock,
  Block,
  BlocksMap,
  NoteBlock,
  TextBlock,
  TextBlockVariant,
} from './types';

export const BLOCK_TYPE_ATTENDANCE = 'attendance';
export const BLOCK_TYPE_TEXT = 'text';
export const BLOCK_TYPE_NOTE = 'note';
export const ATTENDANCE_BLOCK_TITLE = 'Посещаемость';
export const NOTE_BLOCK_TITLE = 'Заметка';
export const DEFAULT_TEACHER_BLOCK_ID = 'default-teacher';
export const MAX_ATTENDANCE_PAIRS = 999;

export const TEXT_BLOCK_TITLES: Readonly<Record<TextBlockVariant, string>> = Object.freeze({
  score: 'Мой балл',
  teacher: 'Препод',
});

export type AttendanceDraft = {
  title: string;
  maxPairs: number;
  initialVisited: number;
  pointsPerPair: number | null;
};

export type AttendanceStats = {
  visited: number;
  remaining: number;
  exceeded: number;
  percent: number;
  points: number | null;
  maxPoints: number | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toInteger(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && Number.isInteger(n) ? n : null;
}

function clampPairs(value: number): number {
  return Math.min(MAX_ATTENDANCE_PAIRS, Math.max(1, Math.round(value)));
}

function makeTitle(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export function makeBlockId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function createAttendanceBlock(
  id: string,
  draft: AttendanceDraft,
  createdAt: number = Date.now(),
): AttendanceBlock {
  const maxPairs = clampPairs(Number(draft.maxPairs));
  const initial = toInteger(draft.initialVisited) ?? 0;
  const points = toInteger(draft.pointsPerPair);
  return {
    id,
    type: BLOCK_TYPE_ATTENDANCE,
    title: makeTitle(draft.title, ATTENDANCE_BLOCK_TITLE),
    createdAt,
    maxPairs,
    initialVisited: Math.min(maxPairs, Math.max(0, initial)),
    pointsPerPair: points !== null && points > 0 ? points : null,
    dates: [],
  };
}

export type TextBlockDraft = {
  title: string;
  text: string;
  contacts?: string;
};

// Контакты — свободный текст: там может быть телефон, почта или мессенджер,
// поэтому формат не проверяем и только обрезаем пробелы.
function normalizeContacts(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function createTextBlock(
  id: string,
  variant: TextBlockVariant,
  draft: TextBlockDraft,
  createdAt: number = Date.now(),
): TextBlock {
  const block: TextBlock = {
    id,
    type: BLOCK_TYPE_TEXT,
    variant,
    title: makeTitle(draft.title, TEXT_BLOCK_TITLES[variant]),
    createdAt,
    text: draft.text.trim(),
  };
  const contacts = variant === 'teacher' ? normalizeContacts(draft.contacts) : '';
  if (contacts) block.contacts = contacts;
  return block;
}

export function isTeacherBlock(block: Block): block is TextBlock {
  return block.type === BLOCK_TYPE_TEXT && block.variant === 'teacher';
}

export function createDefaultTeacherBlock(): TextBlock {
  return createTextBlock(
    DEFAULT_TEACHER_BLOCK_ID,
    'teacher',
    { title: TEXT_BLOCK_TITLES.teacher, text: '' },
    0,
  );
}

// Блок «Препод» обязателен: если у дисциплины нет ни одного такого блока,
// подставляем фиксированный, а пользовательский порядок остальных сохраняем.
export function ensureTeacherBlock(blocks: Block[]): Block[] {
  if (blocks.some(isTeacherBlock)) return blocks;
  return [createDefaultTeacherBlock(), ...blocks];
}

export type NoteBlockDraft = {
  title?: string;
  text?: string;
  html?: string;
  attachments?: Attachment[];
};

export function createNoteBlock(
  id: string,
  draft: NoteBlockDraft = {},
  createdAt: number = Date.now(),
): NoteBlock {
  const block: NoteBlock = {
    id,
    type: BLOCK_TYPE_NOTE,
    title: makeTitle(draft.title, NOTE_BLOCK_TITLE),
    createdAt,
    text: (draft.text ?? '').trim(),
  };
  const html = draft.html?.trim();
  if (html) block.html = html;
  const attachments = (draft.attachments ?? [])
    .map(sanitizeAttachment)
    .filter((attachment): attachment is Attachment => attachment !== null);
  if (attachments.length) block.attachments = attachments;
  return block;
}

export function attendanceStats(block: AttendanceBlock): AttendanceStats {
  const visited = block.initialVisited + block.dates.length;
  const remaining = Math.max(0, block.maxPairs - visited);
  const exceeded = Math.max(0, visited - block.maxPairs);
  const percent =
    block.maxPairs > 0 ? Math.min(100, Math.round((visited / block.maxPairs) * 100)) : 0;
  const points = block.pointsPerPair === null ? null : visited * block.pointsPerPair;
  const maxPoints = block.pointsPerPair === null ? null : block.maxPairs * block.pointsPerPair;
  return { visited, remaining, exceeded, percent, points, maxPoints };
}

export function dayVisitCount(block: AttendanceBlock, date: string): number {
  return block.dates.filter((item) => item === date).length;
}

export function addVisit(block: AttendanceBlock, date: string): AttendanceBlock {
  if (!isDateKey(date)) return block;
  return { ...block, dates: [...block.dates, date].sort() };
}

// Снимаем все отметки дня: повторная отметка — осознанное исключение, поэтому
// частичное снятие «одной из двух» только запутывало бы.
export function removeVisits(block: AttendanceBlock, date: string): AttendanceBlock {
  const dates = block.dates.filter((item) => item !== date);
  if (dates.length === block.dates.length) return block;
  return { ...block, dates };
}

export function resetVisits(block: AttendanceBlock): AttendanceBlock {
  if (!block.dates.length && !block.initialVisited) return block;
  return { ...block, dates: [], initialVisited: 0 };
}

// Последний блок «Препод» не удаляется: он обязателен для дисциплины.
export function removeBlock(blocks: Block[], id: string): Block[] {
  const target = blocks.find((block) => block.id === id);
  if (!target) return blocks;
  if (isTeacherBlock(target) && blocks.filter(isTeacherBlock).length <= 1) return blocks;
  return blocks.filter((block) => block.id !== id);
}

// Порядок блоков после перетаскивания. Индекс приходит из позиции пальца среди
// строк, поэтому поджимается к границам списка; неизменённый порядок возвращается
// тем же массивом, чтобы не перерисовывать карточку и не писать localStorage.
export function moveBlock(blocks: Block[], id: string, toIndex: number): Block[] {
  const fromIndex = blocks.findIndex((block) => block.id === id);
  if (fromIndex === -1) return blocks;
  const targetIndex = Math.min(Math.max(toIndex, 0), blocks.length - 1);
  if (targetIndex === fromIndex) return blocks;
  const next = [...blocks];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export type AttendanceScore = { points: number; max: number };

// Баллы всех трекеров посещаемости дисциплины: «Мой балл» показывает их сам,
// чтобы одно и то же не вписывали дважды. null — если ни одному трекеру баллы
// за пару не заданы и считать нечего.
export function attendanceScore(blocks: Block[]): AttendanceScore | null {
  let points = 0;
  let max = 0;
  let found = false;
  for (const block of blocks) {
    if (block.type !== BLOCK_TYPE_ATTENDANCE) continue;
    const stats = attendanceStats(block);
    if (stats.points === null || stats.maxPoints === null) continue;
    found = true;
    points += stats.points;
    max += stats.maxPoints;
  }
  return found ? { points, max } : null;
}

export function attendanceScoreLabel(score: AttendanceScore): string {
  return `${score.points} из ${score.max}`;
}

// fallback — значение из расписания или трекера, которое показывается, пока
// в блоке нет своего текста.
export function blockSummary(block: Block, fallback?: string): string {
  if (block.type === BLOCK_TYPE_NOTE) {
    const line = block.text
      .split('\n')
      .map((item) => item.trim())
      .find(Boolean);
    if (line) return line;
    if (block.attachments?.length) return `Вложений: ${block.attachments.length}`;
    return 'Заполнить';
  }
  if (block.type === BLOCK_TYPE_TEXT) {
    // В строке видно только начало — этого достаточно, чтобы узнать содержимое.
    return block.text.split('\n')[0]?.trim() || fallback?.trim() || 'Заполнить';
  }
  const { visited } = attendanceStats(block);
  return `${visited} из ${block.maxPairs}`;
}

export function sanitizeAttendanceBlock(raw: unknown): AttendanceBlock | null {
  if (!isRecord(raw) || raw.type !== BLOCK_TYPE_ATTENDANCE) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) return null;
  const maxPairs = toInteger(raw.maxPairs);
  if (maxPairs === null || maxPairs < 1) return null;
  const initial = toInteger(raw.initialVisited);
  const points = toInteger(raw.pointsPerPair);
  const dates = Array.isArray(raw.dates) ? raw.dates.filter(isDateKey).sort() : [];
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : 0;
  return {
    id,
    type: BLOCK_TYPE_ATTENDANCE,
    title: makeTitle(raw.title, ATTENDANCE_BLOCK_TITLE),
    createdAt,
    maxPairs: clampPairs(maxPairs),
    initialVisited: Math.min(clampPairs(maxPairs), Math.max(0, initial ?? 0)),
    pointsPerPair: points !== null && points > 0 ? points : null,
    dates,
  };
}

export function sanitizeTextBlock(raw: unknown): TextBlock | null {
  if (!isRecord(raw) || raw.type !== BLOCK_TYPE_TEXT) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) return null;
  const variant: TextBlockVariant = raw.variant === 'teacher' ? 'teacher' : 'score';
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : 0;
  const rawTitle = makeTitle(raw.title, TEXT_BLOCK_TITLES[variant]);
  const title =
    variant === 'teacher' && rawTitle === 'ФИО преподавателя'
      ? TEXT_BLOCK_TITLES.teacher
      : rawTitle;
  const block: TextBlock = {
    id,
    type: BLOCK_TYPE_TEXT,
    variant,
    title,
    createdAt,
    text: typeof raw.text === 'string' ? raw.text : '',
  };
  const contacts = variant === 'teacher' ? normalizeContacts(raw.contacts ?? raw.email) : '';
  if (contacts) block.contacts = contacts;
  return block;
}

export function sanitizeNoteBlock(raw: unknown): NoteBlock | null {
  if (!isRecord(raw) || raw.type !== BLOCK_TYPE_NOTE) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) return null;
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : 0;
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  const html = typeof raw.html === 'string' && raw.html.trim() ? raw.html.trim() : undefined;
  const attachments = Array.isArray(raw.attachments)
    ? raw.attachments
        .map(sanitizeAttachment)
        .filter((attachment): attachment is Attachment => attachment !== null)
    : [];
  if (!text && !html && !attachments.length) return null;
  const block: NoteBlock = {
    id,
    type: BLOCK_TYPE_NOTE,
    title: makeTitle(raw.title, NOTE_BLOCK_TITLE),
    createdAt,
    text,
  };
  if (html) block.html = html;
  if (attachments.length) block.attachments = attachments;
  return block;
}

export function sanitizeBlock(raw: unknown): Block | null {
  if (!isRecord(raw)) return null;
  if (raw.type === BLOCK_TYPE_TEXT) return sanitizeTextBlock(raw);
  if (raw.type === BLOCK_TYPE_NOTE) return sanitizeNoteBlock(raw);
  return sanitizeAttendanceBlock(raw);
}

export function sanitizeBlockList(raw: unknown): Block[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const blocks: Block[] = [];
  for (const item of raw) {
    const block = sanitizeBlock(item);
    if (!block || seen.has(block.id)) continue;
    seen.add(block.id);
    blocks.push(block);
  }
  return blocks;
}

export function sanitizeBlocksMap(raw: unknown): BlocksMap {
  if (!isRecord(raw)) return {};
  const map: BlocksMap = {};
  for (const [discipline, list] of Object.entries(raw)) {
    const key = discipline.trim();
    if (!key) continue;
    const blocks = sanitizeBlockList(list);
    if (blocks.length) map[key] = blocks;
  }
  return map;
}
