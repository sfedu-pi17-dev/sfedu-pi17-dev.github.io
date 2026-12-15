import { Button, Group, Modal, Text } from '@mantine/core';

export type DeleteRequest = { ids: string[] };

type RecordsConfirmDialogProps = {
  request: DeleteRequest | null;
  onConfirm: () => void;
  onCancel: () => void;
};

// Удаление записи необратимо, а корзина стоит вплотную к чекбоксу и стрелке,
// поэтому перед ним всегда спрашиваем подтверждение. Диалог закрывается по
// отмене, Esc, тапу по фону и системному «назад» — все пути ведут в onCancel.
export default function RecordsConfirmDialog({
  request,
  onConfirm,
  onCancel,
}: RecordsConfirmDialogProps) {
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
      title={count > 1 ? 'Удалить выбранные записи?' : 'Удалить запись?'}
    >
      <Text size="sm" c="dimmed">
        {count > 1
          ? `Будет удалено записей: ${count}. Восстановить их не получится.`
          : 'Запись будет удалена без возможности восстановления.'}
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
