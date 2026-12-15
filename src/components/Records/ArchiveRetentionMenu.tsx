import { ActionIcon, Menu } from '@mantine/core';
import { IconCheck, IconSettings } from '@tabler/icons-react';

import { ARCHIVE_RETENTION_OPTIONS } from '@/pkg/records';
import type { ArchiveRetention } from '@/pkg/types';

type ArchiveRetentionMenuProps = {
  retention: ArchiveRetention;
  onChangeRetention: (value: ArchiveRetention) => void;
};

// Настройки на экране архива: здесь нужен только срок автоочистки, остальные
// пункты общего меню приложения к архиву не относятся.
export default function ArchiveRetentionMenu({
  retention,
  onChangeRetention,
}: ArchiveRetentionMenuProps) {
  return (
    <Menu shadow="md" width={230} position="bottom-end">
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          size={36}
          aria-label="Настройки архива"
          style={{ marginLeft: 'auto' }}
        >
          <IconSettings size={20} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Очищать архив через</Menu.Label>
        {ARCHIVE_RETENTION_OPTIONS.map((option) => (
          <Menu.Item
            key={option.value}
            rightSection={retention === option.value ? <IconCheck size={14} /> : null}
            color={retention === option.value ? 'blue' : undefined}
            onClick={() => onChangeRetention(option.value)}
          >
            {option.label}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
