import { Button, Group, Modal, Text } from '@mantine/core';

// Удаление задания необратимо, а корзина стоит вплотную к чекбоксу и стрелке,
// поэтому перед ним всегда спрашиваем подтверждение. Диалог закрывается по
// отмене, Esc, тапу по фону и системному «назад» — все пути ведут в onCancel.
export default function HomeworkConfirmDialog({ request, onConfirm, onCancel }) {
  const count = request?.ids?.length ?? 0;
  return (
    <Modal
      opened={Boolean(request)}
      onClose={onCancel}
      centered
      size="sm"
      radius="lg"
      withCloseButton={false}
      transitionProps={{ duration: 150 }}
      overlayProps={{ backgroundOpacity: 0.55 }}
      title={count > 1 ? 'Удалить выбранные задания?' : 'Удалить задание?'}
    >
      <Text size="sm" c="dimmed">
        {count > 1
          ? `Будет удалено заданий: ${count}. Восстановить их не получится.`
          : 'Задание будет удалено без возможности восстановления.'}
      </Text>
      <Group grow gap="sm" mt="lg">
        <Button variant="default" onClick={onCancel}>
          Отмена
        </Button>
        <Button color="red" onClick={onConfirm}>
          Удалить
        </Button>
      </Group>
    </Modal>
  );
}
