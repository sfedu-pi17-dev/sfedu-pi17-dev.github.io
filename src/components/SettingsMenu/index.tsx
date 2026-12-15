import './SettingsMenu.css';

import {
  ActionIcon,
  Group,
  Modal,
  Switch,
  Title,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import {
  IconArrowLeft,
  IconCheck,
  IconChecklist,
  IconDatabase,
  IconDeviceLaptop,
  IconDownload,
  IconMoon,
  IconSettings,
  IconSun,
} from '@tabler/icons-react';

import { useBackScreen } from '@/hooks/useBackScreen';
import type { BackupController } from '@/hooks/useBackup';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import type { ArchiveRetention, ColorSchemeValue } from '@/pkg/types';

import MemoryScreen from './MemoryScreen';
import SettingsRow from './SettingsRow';

type SettingsMenuProps = {
  recordsEnabled: boolean;
  onToggleRecords: () => void;
  dataMemoryEnabled: boolean;
  onToggleDataMemory: () => void;
  archiveRetention: ArchiveRetention;
  onChangeArchiveRetention: (value: ArchiveRetention) => void;
  backup: BackupController;
  onResetRecords: () => void;
  onReloadRecords: () => void | Promise<void>;
};

const THEME_OPTIONS: Array<{
  value: ColorSchemeValue;
  label: string;
  icon: typeof IconSun;
}> = [
  { value: 'auto', label: 'Системная', icon: IconDeviceLaptop },
  { value: 'light', label: 'Светлая', icon: IconSun },
  { value: 'dark', label: 'Тёмная', icon: IconMoon },
];

export default function SettingsMenu({
  recordsEnabled,
  onToggleRecords,
  dataMemoryEnabled,
  onToggleDataMemory,
  archiveRetention,
  onChangeArchiveRetention,
  backup,
  onResetRecords,
  onReloadRecords,
}: SettingsMenuProps) {
  const [opened, openMenu, closeMenu] = useBackScreen<boolean>();
  const [memoryOpen, openMemory, closeMemory] = useBackScreen<boolean>();
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const isLight = useComputedColorScheme('light') === 'light';
  const { canInstall, promptInstall } = useInstallPrompt();

  const close = () => {
    closeMenu();
  };

  return (
    <>
      <ActionIcon
        size="xl"
        color={isLight ? 'dark' : 'gray'}
        variant="transparent"
        aria-label="Настройки"
        onClick={() => openMenu(true)}
      >
        <IconSettings size={20} />
      </ActionIcon>

      <Modal
        opened={Boolean(opened)}
        onClose={close}
        fullScreen
        withCloseButton={false}
        transitionProps={{ transition: 'slide-left', duration: 250 }}
        title={
          <Group gap="xs" wrap="nowrap" w="100%">
            <ActionIcon variant="subtle" color="gray" size={36} onClick={close} aria-label="Назад">
              <IconArrowLeft size={24} />
            </ActionIcon>
            <Title order={3}>Настройки</Title>
          </Group>
        }
        classNames={{
          content: 'settingsScreenContent',
          header: 'settingsScreenHeader',
          body: 'settingsScreenBody',
        }}
      >
        <div className="settingsLayout">
          <div className="settingsScroll">
            <section>
              <div className="settingsSectionTitle">Тема оформления</div>
              <div className="settingsCard">
                {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
                  <SettingsRow
                    key={value}
                    icon={<Icon size={20} />}
                    title={label}
                    right={
                      colorScheme === value ? (
                        <IconCheck size={20} className="settingsCheck" />
                      ) : null
                    }
                    onClick={() => setColorScheme(value)}
                  />
                ))}
              </div>
            </section>

            <section>
              <div className="settingsSectionTitle">Экспериментальные функции</div>
              <div className="settingsCard">
                <SettingsRow
                  icon={<IconChecklist size={20} />}
                  title="Записи по дисциплинам"
                  description="Задания, заметки и дедлайны"
                  right={
                    <Switch
                      checked={recordsEnabled}
                      onChange={onToggleRecords}
                      aria-label="Записи по дисциплинам"
                      size="md"
                    />
                  }
                />
                <SettingsRow
                  icon={<IconDatabase size={20} />}
                  title="Данные и память"
                  description="Экран памяти, очистки и резервной копии"
                  right={
                    <Switch
                      checked={dataMemoryEnabled}
                      onChange={onToggleDataMemory}
                      aria-label="Данные и память"
                      size="md"
                    />
                  }
                />
              </div>
            </section>

            {dataMemoryEnabled && (
              <section>
                <div className="settingsSectionTitle">Данные</div>
                <div className="settingsCard">
                  <SettingsRow
                    icon={<IconDatabase size={20} />}
                    title="Данные и память"
                    description="Кэш, настройки, задания и резервная копия"
                    chevron
                    onClick={() => openMemory(true)}
                  />
                </div>
              </section>
            )}

            {canInstall && (
              <section>
                <div className="settingsSectionTitle">Приложение</div>
                <div className="settingsCard">
                  <SettingsRow
                    icon={<IconDownload size={20} />}
                    title="Установить app"
                    description="Быстрый запуск и офлайн-режим"
                    onClick={() => void promptInstall()}
                  />
                </div>
              </section>
            )}
          </div>
        </div>
      </Modal>

      <MemoryScreen
        opened={Boolean(memoryOpen)}
        onClose={closeMemory}
        backup={backup}
        onResetRecords={onResetRecords}
        onReloadRecords={onReloadRecords}
        archiveRetention={archiveRetention}
        onChangeArchiveRetention={onChangeArchiveRetention}
      />
    </>
  );
}
