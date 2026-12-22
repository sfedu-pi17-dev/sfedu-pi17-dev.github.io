import './InstallPrompt.css';

import { ActionIcon, Button, Group, Paper, Text } from '@mantine/core';
import { IconChevronDown, IconDownload, IconX } from '@tabler/icons-react';

type InstallPromptProps = {
  onInstall: () => void;
  onDismiss: () => void;
};

// Верхний баннер с предложением установить PWA. Показывается только пока браузер
// разрешает установку; отказ нативный (в системном окне) баннер не закрывает,
// счётчик увеличивает только крестик.
export default function InstallPrompt({ onInstall, onDismiss }: InstallPromptProps) {
  return (
    <>
      <div className="installPromptBackdrop" onClick={onDismiss} aria-hidden="true" />
      <Paper className="installPrompt" radius="xl" withBorder>
        <Group justify="space-between" wrap="nowrap" gap="sm" align="center">
          <Group gap="sm" wrap="nowrap" align="center" className="installPromptMain">
            <IconDownload size={20} className="installPromptIcon" />
            <div className="installPromptText">
              <Text fw={600} size="sm" className="installPromptTitle">
                Установить приложение
              </Text>
              <Text size="xs" c="dimmed" className="installPromptDescription">
                Быстрый запуск и офлайн-режим
              </Text>
            </div>
          </Group>
          <Group gap="xs" wrap="nowrap" align="center">
            <Button size="xs" radius="md" onClick={onInstall}>
              Установить
            </Button>
            <ActionIcon
              variant="subtle"
              color="gray"
              size={32}
              aria-label="Скрыть предложение"
              onClick={onDismiss}
            >
              <IconX size={16} />
            </ActionIcon>
          </Group>
        </Group>
        <details className="installPromptDetails">
          <summary className="installPromptDetailsSummary">
            <span>Это безопасно?</span>
            <IconChevronDown size={16} className="installPromptDetailsChevron" aria-hidden />
          </summary>
          <div className="installPromptDetailsBody">
            <Text size="xs" c="dimmed" className="installPromptNoteText">
              Да. Это PWA — технология, которая при установке запускает обычный сайт в отдельном
              окне браузера, без адресной строки. PWA получает ограниченную и безопасную часть
              системных API, которой нет у обычной веб-страницы: работу офлайн, уведомления,
              сохранение записей и вложений на устройстве, обмен файлами, открытие резервной копии
              прямо в приложении и тактильную отдачу. В остальном всё работает так же, как сайт в
              браузере.
            </Text>
            <Text size="xs" c="dimmed" className="installPromptNoteText">
              Это не нативное приложение: полного доступа к системе, как у программ из App Store и
              Play Маркета, у него нет. Поэтому PWA не размещают в сторах — оно устанавливается
              прямо с сайта и само обновляется при открытии, когда есть интернет.
            </Text>
          </div>
        </details>
      </Paper>
    </>
  );
}
