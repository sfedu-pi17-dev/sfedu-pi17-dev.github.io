import { Button, Group, Modal, Text } from '@mantine/core';

import type { MemoryCategory } from '@/pkg/memory';

type ClearConfirmModalProps = {
  category: MemoryCategory | null;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

const CONSEQUENCES: Record<string, string> = {
  schedulePrefs: 'Физра, «не ходить» и добор пропадут. Из расписания эти пометки не восстановятся.',
  homework: 'Все задания, заметки и вложения будут удалены. Восстановить их не получится.',
  archive: 'Выполненные задания и их вложения будут удалены. Восстановить их не получится.',
};

export default function ClearConfirmModal({
  category,
  busy,
  onConfirm,
  onCancel,
}: ClearConfirmModalProps) {
  return (
    <Modal
      opened={Boolean(category)}
      onClose={onCancel}
      centered
      size="sm"
      radius="lg"
      withCloseButton={false}
      transitionProps={{ duration: 150 }}
      overlayProps={{ backgroundOpacity: 0.55 }}
      title="Удалить данные?"
    >
      <Text size="sm" c="dimmed">
        {category ? CONSEQUENCES[category.id] : ''}
      </Text>
      <Group grow gap="sm" mt="lg">
        <Button variant="default" onClick={onCancel} disabled={busy}>
          Отмена
        </Button>
        <Button color="red" onClick={onConfirm} loading={busy}>
          Удалить
        </Button>
      </Group>
    </Modal>
  );
}
