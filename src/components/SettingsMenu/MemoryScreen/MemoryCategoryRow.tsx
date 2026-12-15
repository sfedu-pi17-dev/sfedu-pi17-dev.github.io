import { ActionIcon } from '@mantine/core';
import {
  IconApps,
  IconArchive,
  IconCalendarStats,
  IconNotes,
  type IconProps,
  IconStar,
  IconTrash,
} from '@tabler/icons-react';
import type { ComponentType } from 'react';

import { formatStorageSize, type MemoryCategory, type MemoryCategoryId } from '@/pkg/memory';

type MemoryCategoryRowProps = {
  category: MemoryCategory;
  clearing: boolean;
  disabled: boolean;
  onClear: () => void;
};

const ICONS: Record<MemoryCategoryId, ComponentType<IconProps>> = {
  scheduleCache: IconCalendarStats,
  appShell: IconApps,
  schedulePrefs: IconStar,
  homework: IconNotes,
  archive: IconArchive,
};

export default function MemoryCategoryRow({
  category,
  clearing,
  disabled,
  onClear,
}: MemoryCategoryRowProps) {
  const Icon = ICONS[category.id];
  return (
    <div className="memoryCategoryRow">
      <span className="memoryCategoryDot" style={{ backgroundColor: category.color }} aria-hidden />
      <Icon size={20} className="memoryCategoryIcon" />
      <span className="memoryCategoryText">
        <span className="memoryCategoryTitle">{category.label}</span>
        <span className="memoryCategoryDescription">{category.description}</span>
      </span>
      <span className="memoryCategorySize">
        <span>{formatStorageSize(category.size)}</span>
        {category.size > 0 && (
          <span className="memoryCategoryPercent">{category.percentLabel}</span>
        )}
      </span>
      <ActionIcon
        variant="subtle"
        color={category.safe ? 'gray' : 'red'}
        size={36}
        loading={clearing}
        disabled={disabled || category.size <= 0}
        onClick={onClear}
        aria-label={`Удалить: ${category.label}`}
      >
        <IconTrash size={20} />
      </ActionIcon>
    </div>
  );
}
