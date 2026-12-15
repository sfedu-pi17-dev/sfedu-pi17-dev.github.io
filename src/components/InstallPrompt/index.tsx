import './InstallPrompt.css';

import { ActionIcon, Button, Group, Paper, Text } from '@mantine/core';
import { IconDownload, IconX } from '@tabler/icons-react';

type InstallPromptProps = {
  onInstall: () => void;
  onDismiss: () => void;
};

// Верхний баннер с предложением установить PWA. Показывается только пока браузер
// разрешает установку; отказ нативный (в системном окне) баннер не закрывает,
// счётчик увеличивает только крестик.
export default function InstallPrompt({ onInstall, onDismiss }: InstallPromptProps) {
  return (
    <Paper className="installPrompt" shadow="md" radius="lg">
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Group gap="sm" wrap="nowrap">
          <IconDownload size={24} />
          <Text fw={600} size="sm">
            Установить приложение
          </Text>
        </Group>
        <ActionIcon
          variant="subtle"
          color="gray"
          size={32}
          aria-label="Скрыть предложение"
          onClick={onDismiss}
        >
          <IconX size={20} />
        </ActionIcon>
      </Group>
      <Group justify="space-between" wrap="nowrap" gap="sm" mt={4}>
        <Text size="xs" c="dimmed">
          Быстрый запуск и офлайн-режим
        </Text>
        <Button size="compact-sm" onClick={onInstall}>
          Установить
        </Button>
      </Group>
    </Paper>
  );
}
