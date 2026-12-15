// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// Правило дизайна: размеры раскладки (габариты, отступы, иконки) и интерлиньяж
// кратны 4px; исключение — 1px и 2px для хайрлайнов и тонких сдвигов.
// Кегль намеренно не подчиняется сетке: вертикальный ритм держит line-height,
// а font-size остаётся свободным ради читаемости.
const LAYOUT_PROPERTY =
  /^(?:padding|margin|gap|row-gap|column-gap|width|height|min-width|max-width|min-height|max-height|top|right|bottom|left|inset|border-radius|grid-template-columns|grid-template-rows|border|border-width|line-height)(?:-[a-z]+)?$/;

// Числовые пропсы Mantine: числа трактуются как px, включая size у иконок.
const LAYOUT_PROP =
  /\b(?:gap|mt|mb|ml|mr|mx|my|p|pt|pb|pl|pr|px|py|top|left|right|bottom|width|height|maw|mah|miw|mih|w|h|size)=\{(\d+)\}/g;

const LENGTH = /(-?\d+(?:\.\d+)?)(px|rem)/g;

function isGridStep(px: number): boolean {
  const value = Math.abs(px);
  return value === 0 || value === 1 || value === 2 || value % 4 === 0;
}

function lineAt(source: string, index: number): number {
  return source.slice(0, index).split('\n').length;
}

function sourceFiles(dir: string, extension: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path, extension);
    return entry.name.endsWith(extension) ? [path] : [];
  });
}

function checkStyles(): string[] {
  const problems: string[] = [];
  for (const path of sourceFiles('src', '.css')) {
    const source = readFileSync(path, 'utf8');
    // Комментарии заменяем пробелами, сохраняя переводы строк: номера строк в
    // сообщениях должны совпадать с файлом.
    const code = source.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ''));
    for (const declaration of code.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g)) {
      const [, property, value] = declaration;
      if (!LAYOUT_PROPERTY.test(property)) continue;
      for (const length of value.replace(/var\([^)]*\)/g, '').matchAll(LENGTH)) {
        const px = length[2] === 'px' ? Number(length[1]) : Number(length[1]) * 16;
        if (!isGridStep(px)) {
          problems.push(`${path}:${lineAt(code, declaration.index)} ${property}: ${value.trim()}`);
        }
      }
    }
  }
  return problems;
}

function checkTheme(): string[] {
  const path = 'src/pkg/theme.ts';
  const source = readFileSync(path, 'utf8');
  return [...source.matchAll(/'(-?\d+(?:\.\d+)?)px'/g)]
    .filter((match) => !isGridStep(Number(match[1])))
    .map((match) => `${path}:${lineAt(source, match.index)} ${match[0]}`);
}

function checkProps(): string[] {
  const problems: string[] = [];
  for (const path of sourceFiles('src', '.tsx')) {
    for (const [lineNumber, line] of readFileSync(path, 'utf8').split('\n').entries()) {
      for (const prop of line.matchAll(LAYOUT_PROP)) {
        if (!isGridStep(Number(prop[1]))) {
          problems.push(`${path}:${lineNumber + 1} ${prop[0]}`);
        }
      }
    }
  }
  return problems;
}

describe('размеры кратны 4px', () => {
  it('отступы, габариты и интерлиньяж в CSS', () => {
    expect(checkStyles()).toEqual([]);
  });

  it('отступы и габариты в теме', () => {
    expect(checkTheme()).toEqual([]);
  });

  it('числовые пропсы раскладки в компонентах', () => {
    expect(checkProps()).toEqual([]);
  });
});
