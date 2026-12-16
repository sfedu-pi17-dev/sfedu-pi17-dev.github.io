import { Button, Modal, Stack, Text } from '@mantine/core';

import { formatDay, pairWord } from './attendanceFormat';

type AttendanceDayDialogProps = {
  date: string | null;
  count: number;
  onAdd: () => void;
  onRemove: () => void;
  onClose: () => void;
};

export default function AttendanceDayDialog({
  date,
  count,
  onAdd,
  onRemove,
  onClose,
}: AttendanceDayDialogProps) {
  return (
    <Modal
      opened={date !== null}
      onClose={onClose}
      centered
      radius="lg"
      zIndex={400}
      title={date ? formatDay(date) : ''}
    >
      <Stack gap="sm">
        <Text size="sm">
          В этот день уже отмечено: {count} {pairWord(count)}. Можно добавить ещё одну пару или
          снять все отметки дня.
        </Text>
        <Button fullWidth onClick={onAdd}>
          Добавить ещё пару
        </Button>
        <Button fullWidth variant="default" onClick={onRemove}>
          {count > 1 ? 'Снять все отметки' : 'Снять отметку'}
        </Button>
      </Stack>
    </Modal>
  );
}
