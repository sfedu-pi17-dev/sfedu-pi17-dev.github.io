import { Text } from '@mantine/core';

import { formatStorageSize, type MemoryCategory, ringStops } from '@/pkg/memory';

type MemoryRingProps = {
  categories: MemoryCategory[];
  total: number;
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

export default function MemoryRing({ categories, total }: MemoryRingProps) {
  const gradient = buildGradient(categories);
  const description = categories
    .filter((category) => category.size > 0)
    .map((category) => `${category.label}: ${formatStorageSize(category.size)}`)
    .join(', ');

  return (
    <div
      className="memoryRingWrap"
      role="img"
      aria-label={`Занято ${formatStorageSize(total)}${description ? `. ${description}` : ''}`}
    >
      <div className="memoryRing" style={gradient ? { backgroundImage: gradient } : undefined} />
      <div className="memoryRingCenter">
        <Text className="memoryRingValue">{formatStorageSize(total)}</Text>
        <Text className="memoryRingLabel">занято</Text>
      </div>
    </div>
  );
}
