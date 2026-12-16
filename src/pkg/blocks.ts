// Блоки на экране дисциплины: необязательные плагины поверх заметок.
// Пока есть один вид — посещаемость со счётчиком пар и календарём отметок.
// Здесь только чистые операции над данными, без React и localStorage.

import { isDateKey } from './records';
import type { AttendanceBlock, Block, BlocksMap } from './types';

export const BLOCK_TYPE_ATTENDANCE = 'attendance';
export const ATTENDANCE_BLOCK_TITLE = 'Посещаемость';
export const MAX_ATTENDANCE_PAIRS = 999;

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

function makeTitle(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value.trim() : ATTENDANCE_BLOCK_TITLE;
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
    title: makeTitle(draft.title),
    createdAt,
    maxPairs,
    initialVisited: Math.min(maxPairs, Math.max(0, initial)),
    pointsPerPair: points !== null && points > 0 ? points : null,
    dates: [],
  };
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

export function blockSummary(block: Block): string {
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
    title: makeTitle(raw.title),
    createdAt,
    maxPairs: clampPairs(maxPairs),
    initialVisited: Math.min(clampPairs(maxPairs), Math.max(0, initial ?? 0)),
    pointsPerPair: points !== null && points > 0 ? points : null,
    dates,
  };
}

export function sanitizeBlockList(raw: unknown): Block[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const blocks: Block[] = [];
  for (const item of raw) {
    const block = sanitizeAttendanceBlock(item);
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
