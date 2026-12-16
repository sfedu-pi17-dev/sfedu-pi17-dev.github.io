import { ActionIcon, Skeleton, Text } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { useEffect, useState } from 'react';

import {
  type DisciplineMemory,
  formatStorageSize,
  measureDisciplineMemory,
  MEMORY_CATEGORY_META,
} from '@/pkg/memory';

export type BreakdownCategoryId = 'homework' | 'archive';

type MemoryBreakdownProps = {
  category: BreakdownCategoryId;
  deleting: string | null;
  refreshToken: number;
  onDelete: (discipline: string) => void;
  onClearAll: () => void;
};

// Разворот строки «Домашние задания» или «Архив»: полосы памяти по дисциплинам.
// Одна серия, поэтому идентичность несёт подпись, а не цвет; пустые дисциплины
// не показываются — их отсекает measureDisciplineMemory.
export default function MemoryBreakdown({
  category,
  deleting,
  refreshToken,
  onDelete,
  onClearAll,
}: MemoryBreakdownProps) {
  const [items, setItems] = useState<DisciplineMemory[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void measureDisciplineMemory(category).then((list) => {
      if (!cancelled) setItems(list);
    });
    return () => {
      cancelled = true;
    };
  }, [category, refreshToken]);

  const meta = MEMORY_CATEGORY_META[category];
  const total = (items ?? []).reduce((sum, item) => sum + item.size, 0);
  const max = items?.[0]?.size ?? 0;

  return (
    <div className="memoryBreakdown">
      <button type="button" className="memoryDiscClearAll" onClick={onClearAll}>
        <span>Удалить все</span>
        <span className="memoryDiscClearAllIcon">
          <IconTrash size={16} />
        </span>
      </button>
      {items === null ? (
        [0, 1, 2].map((index) => (
          <div key={index} className="memoryDiscRow">
            <div className="memoryDiscMain">
              <Skeleton height={16} />
              <Skeleton height={8} />
            </div>
          </div>
        ))
      ) : items.length ? (
        <>
          {items.map((item) => (
            <div key={item.discipline} className="memoryDiscRow">
              <div className="memoryDiscMain">
                <div className="memoryDiscHead">
                  <span className="memoryDiscName" title={item.discipline}>
                    {item.discipline}
                  </span>
                  <span className="memoryDiscValue">{formatStorageSize(item.size)}</span>
                </div>
                <div className="memoryDiscTrack">
                  <div
                    className="memoryDiscBar"
                    style={{
                      width: `${Math.max(2, Math.round((item.size / max) * 100))}%`,
                      backgroundColor: meta.color,
                    }}
                  />
                </div>
              </div>
              <ActionIcon
                variant="subtle"
                color="red"
                size={32}
                loading={deleting === item.discipline}
                disabled={deleting !== null && deleting !== item.discipline}
                onClick={() => onDelete(item.discipline)}
                aria-label={`Удалить: ${item.discipline}`}
              >
                <IconTrash size={16} />
              </ActionIcon>
            </div>
          ))}
          <Text size="xs" c="dimmed">
            Всего {formatStorageSize(total)}. Вложения считаются один раз — у дисциплины, которая
            ссылается на файл первой.
          </Text>
        </>
      ) : (
        <Text size="sm" c="dimmed">
          Пока пусто
        </Text>
      )}
    </div>
  );
}
