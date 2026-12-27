import { Text } from '@mantine/core';
import { type MouseEvent, useLayoutEffect, useRef } from 'react';

import {
  formatStorageSize,
  type MemoryCategory,
  type MemoryCategoryId,
  ringStops,
} from '@/pkg/memory';
import { getMotionDurationMs, MOTION_EASING } from '@/pkg/motion';

type MemoryRingProps = {
  categories: MemoryCategory[];
  total: number;
  selectedId?: MemoryCategoryId | null;
  onSelect?: (id: MemoryCategoryId) => void;
};

// Проценты кольца считаются от занятого объёма, а не от квоты: свободное место
// ничего не рассказывает о данных приложения. Зазор в цвет фона отделяет
// сегменты друг от друга, чтобы соседние цвета не сливались.
function buildGradient(categories: MemoryCategory[]): string | undefined {
  const stops = ringStops(categories);
  if (!stops.length) return undefined;
  const parts: string[] = [];
  stops.forEach((stop, index) => {
    const inset = Math.min(1, (stop.to - stop.from) / 3);
    const start = stop.from + inset;
    const end = stop.to - inset;
    parts.push(`${stop.color} ${start}% ${end}%`);
    const next = stops[index + 1];
    if (next) {
      const nextInset = Math.min(1, (next.to - next.from) / 3);
      parts.push(`var(--memory-track) ${end}% ${next.from + nextInset}%`);
    }
  });
  return `conic-gradient(from -90deg, ${parts.join(', ')})`;
}

// Отдельный слой только с выбранным сегментом: его можно увеличить, не трогая
// остальные части кольца и не перерисовывая общий градиент.
function buildSelectedGradient(
  categories: MemoryCategory[],
  selectedId?: MemoryCategoryId | null,
): string | undefined {
  if (!selectedId) return undefined;
  let from = 0;
  for (const category of categories) {
    if (category.fraction <= 0) continue;
    const to = from + category.fraction * 100;
    if (category.id === selectedId) {
      const inset = Math.min(1, (to - from) / 3);
      const start = from + inset;
      const end = to - inset;
      return `conic-gradient(from -90deg, transparent 0 ${start}%, ${category.color} ${start}% ${end}%, transparent ${end}% 100%)`;
    }
    from = to;
  }
  return undefined;
}

// Сегмент под точкой нажатия определяем по углу от центра: кольцо нарисовано
// одним conic-gradient, отдельных DOM-сегментов у него нет.
function categoryAt(
  categories: MemoryCategory[],
  event: MouseEvent<HTMLDivElement>,
): MemoryCategoryId | null {
  const rect = event.currentTarget.getBoundingClientRect();
  const radius = Math.min(rect.width, rect.height) / 2;
  if (!radius) return null;

  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const distance = Math.hypot(dx, dy);
  if (distance > radius || distance < radius * 0.53) return null;

  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const percent = ((angle + 90 + 360) % 360) / 3.6;

  let from = 0;
  for (const category of categories) {
    if (category.fraction <= 0) continue;
    const to = from + category.fraction * 100;
    if (percent >= from && percent < to) return category.id;
    from = to;
  }
  return null;
}

export default function MemoryRing({ categories, total, selectedId, onSelect }: MemoryRingProps) {
  const gradient = buildGradient(categories);
  const selectedGradient = buildSelectedGradient(categories, selectedId);
  const description = categories
    .filter((category) => category.size > 0)
    .map((category) => `${category.label}: ${formatStorageSize(category.size)}`)
    .join(', ');
  const selectionRef = useRef<HTMLDivElement>(null);

  // Фон выставляем напрямую, а не через style в JSX: при снятии выделения React
  // не должен стирать картинку, иначе CSS-переход opacity/transform не виден.
  useLayoutEffect(() => {
    const element = selectionRef.current;
    if (!element || !selectedGradient) return;
    element.style.backgroundImage = selectedGradient;
  }, [selectedGradient]);

  useLayoutEffect(() => {
    if (!selectedId) return;
    const element = selectionRef.current;
    if (!element || typeof element.animate !== 'function') return;
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;
    element.animate(
      [
        { opacity: 0, transform: 'scale(1)' },
        { opacity: 1, offset: 0.65, transform: 'scale(1.075)' },
        { opacity: 1, transform: 'scale(1.06)' },
      ],
      { duration: getMotionDurationMs(), easing: MOTION_EASING },
    );
  }, [selectedId]);

  return (
    <div
      className="memoryRingWrap"
      role="img"
      aria-label={`Занято ${formatStorageSize(total)}${description ? `. ${description}` : ''}`}
    >
      <div
        className={onSelect ? 'memoryRing memoryRingInteractive' : 'memoryRing'}
        style={gradient ? { backgroundImage: gradient } : undefined}
        data-selected={selectedId ?? undefined}
        onClick={
          onSelect
            ? (event) => {
                const id = categoryAt(categories, event);
                if (id) onSelect(id);
              }
            : undefined
        }
      />
      <div
        ref={selectionRef}
        className={
          selectedGradient ? 'memoryRingSelection memoryRingSelectionActive' : 'memoryRingSelection'
        }
        aria-hidden
      />
      <div className="memoryRingCenter">
        <Text className="memoryRingValue">{formatStorageSize(total)}</Text>
        <Text className="memoryRingLabel">занято</Text>
      </div>
    </div>
  );
}
