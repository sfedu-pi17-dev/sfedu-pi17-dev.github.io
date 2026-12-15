import './ThemeMenu.css';

import { ActionIcon, Menu, useComputedColorScheme, useMantineColorScheme } from '@mantine/core';
import {
  IconArchive,
  IconCheck,
  IconChecklist,
  IconDeviceLaptop,
  IconDownload,
  IconMoon,
  IconSettings,
  IconSun,
} from '@tabler/icons-react';

import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { ARCHIVE_RETENTION_OPTIONS } from '@/pkg/records';
import type { ArchiveRetention } from '@/pkg/types';

type ThemeMenuProps = {
  recordsEnabled: boolean;
  onToggleRecords: () => void;
  archiveRetention: ArchiveRetention;
  onChangeArchiveRetention: (value: ArchiveRetention) => void;
};

export default function ThemeMenu({
  recordsEnabled,
  onToggleRecords,
  archiveRetention,
  onChangeArchiveRetention,
}: ThemeMenuProps) {
  // Mantine — единственный источник правды. defaultColorScheme="auto" в MantineProvider
  // заставляет приложение следовать системной теме, выбор в меню переключает явно.
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const isLight = useComputedColorScheme('light') === 'light';
  const { canInstall, promptInstall } = useInstallPrompt();

  return (
    <Menu shadow="md" width={200}>
      <Menu.Target>
        <ActionIcon
          size="xl"
          color={isLight ? 'dark' : 'gray'}
          variant="transparent"
          aria-label="Выбор темы"
        >
          <IconSettings size={20} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown className="settingsMenu">
        <Menu.Label>Тема оформления</Menu.Label>
        <Menu.Item
          leftSection={<IconDeviceLaptop size={14} />}
          rightSection={colorScheme === 'auto' ? <IconCheck size={14} /> : null}
          color={colorScheme === 'auto' ? 'blue' : undefined}
          onClick={() => setColorScheme('auto')}
        >
          Системная
        </Menu.Item>
        <Menu.Item
          leftSection={<IconSun size={14} />}
          rightSection={colorScheme === 'light' ? <IconCheck size={14} /> : null}
          color={colorScheme === 'light' ? 'blue' : undefined}
          onClick={() => setColorScheme('light')}
        >
          Светлая
        </Menu.Item>
        <Menu.Item
          leftSection={<IconMoon size={14} />}
          rightSection={colorScheme === 'dark' ? <IconCheck size={14} /> : null}
          color={colorScheme === 'dark' ? 'blue' : undefined}
          onClick={() => setColorScheme('dark')}
        >
          Темная
        </Menu.Item>
        <Menu.Divider />
        {/* Галочка — как у выбранной темы: пункт работает как переключатель */}
        <Menu.Item
          leftSection={<IconChecklist size={14} />}
          rightSection={recordsEnabled ? <IconCheck size={14} /> : null}
          color={recordsEnabled ? 'blue' : undefined}
          onClick={onToggleRecords}
        >
          Записи по дисциплинам (тестируется)
        </Menu.Item>
        {recordsEnabled && (
          <Menu.Sub>
            <Menu.Sub.Target>
              <Menu.Sub.Item leftSection={<IconArchive size={14} />}>
                Очищать архив через
              </Menu.Sub.Item>
            </Menu.Sub.Target>
            <Menu.Sub.Dropdown>
              {ARCHIVE_RETENTION_OPTIONS.map((option) => (
                <Menu.Item
                  key={option.value}
                  rightSection={archiveRetention === option.value ? <IconCheck size={14} /> : null}
                  color={archiveRetention === option.value ? 'blue' : undefined}
                  onClick={() => onChangeArchiveRetention(option.value)}
                >
                  {option.label}
                </Menu.Item>
              ))}
            </Menu.Sub.Dropdown>
          </Menu.Sub>
        )}
        {canInstall && (
          <>
            <Menu.Divider />
            <Menu.Item
              leftSection={<IconDownload size={14} />}
              onClick={() => void promptInstall()}
            >
              Установить app
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  );
}
