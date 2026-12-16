import './Blocks.css';

import { ActionIcon, Group, Modal, Title } from '@mantine/core';
import { IconArrowLeft, IconSettings } from '@tabler/icons-react';
import type { ReactNode } from 'react';

type BlockScreenShellProps = {
  title: string;
  onClose: () => void;
  onSettings?: () => void;
  children: ReactNode;
};

// Общая оболочка экрана блока: полноэкранный слой, шапка и прокручиваемое
// содержимое. Её используют все виды блоков, поэтому переход между ними выглядит
// одинаково.
export default function BlockScreenShell({
  title,
  onClose,
  onSettings,
  children,
}: BlockScreenShellProps) {
  return (
    <Modal
      opened
      onClose={onClose}
      fullScreen
      withCloseButton={false}
      transitionProps={{ transition: 'slide-left', duration: 250 }}
      zIndex={300}
      title={
        <Group gap="xs" wrap="nowrap" w="100%">
          <ActionIcon variant="subtle" color="gray" size={36} onClick={onClose} aria-label="Назад">
            <IconArrowLeft size={24} />
          </ActionIcon>
          <Title order={3} className="blockScreenTitle">
            {title}
          </Title>
          {onSettings && (
            <ActionIcon
              variant="subtle"
              color="gray"
              size={36}
              onClick={onSettings}
              aria-label="Настройки блока"
            >
              <IconSettings size={24} />
            </ActionIcon>
          )}
        </Group>
      }
      classNames={{
        content: 'blockScreenContent',
        header: 'blockScreenHeader',
        body: 'blockScreenBody',
      }}
    >
      <div className="blockScreenScroll">{children}</div>
    </Modal>
  );
}
