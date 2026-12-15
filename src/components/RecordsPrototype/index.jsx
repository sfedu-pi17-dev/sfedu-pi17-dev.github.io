import './RecordsPrototype.css';

import { ActionIcon, Group, Modal, SegmentedControl, Text } from '@mantine/core';
import { IconFlask, IconX } from '@tabler/icons-react';
import { useState } from 'react';

import PrototypeScreen from './PrototypeScreen.jsx';

const VARIANTS = [
  { value: 'header', label: 'В шапке' },
  { value: 'tabs', label: 'У табов' },
];

export default function RecordsPrototype() {
  const [opened, setOpened] = useState(false);
  const [variant, setVariant] = useState('header');
  const close = () => setOpened(false);

  return (
    <>
      <ActionIcon
        variant="subtle"
        color="gray"
        size={36}
        onClick={() => setOpened(true)}
        aria-label="Прототипы экрана дисциплины"
      >
        <IconFlask size={22} />
      </ActionIcon>

      <Modal
        opened={opened}
        onClose={close}
        fullScreen
        withCloseButton={false}
        transitionProps={{ transition: 'slide-left', duration: 250 }}
        classNames={{
          content: 'recordProtoContent',
          body: 'recordProtoModalBody',
        }}
      >
        <div className="recordProtoDevBar">
          <Text size="xs" c="dimmed" className="recordProtoDevLabel">
            Прототип · экран дисциплины
          </Text>
          <Group gap="xs" wrap="nowrap">
            <SegmentedControl
              size="xs"
              radius="xl"
              value={variant}
              onChange={setVariant}
              data={VARIANTS}
              aria-label="Вариант прототипа"
            />
            <ActionIcon
              variant="subtle"
              color="gray"
              size={32}
              onClick={close}
              aria-label="Закрыть прототип"
            >
              <IconX size={18} />
            </ActionIcon>
          </Group>
        </div>
        <div className="recordProtoStage">
          <PrototypeScreen variant={variant} onBack={close} />
        </div>
      </Modal>
    </>
  );
}
