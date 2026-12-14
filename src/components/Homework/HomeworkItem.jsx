import { Group, Checkbox, Text, ActionIcon } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';

// Строка todo-списка в модалке. Порядок не сортируем — отмеченные пункты не прыгают.
export default function HomeworkItem({ item, onToggle, onRemove }) {
  return (
    <Group wrap="nowrap" align="flex-start" gap="sm" className="homeworkItem">
      <Checkbox
        checked={item.done}
        onChange={() => onToggle(item.id)}
        aria-label="Задание выполнено"
        mt={2}
      />
      <Text
        size="sm"
        c={item.done ? 'dimmed' : undefined}
        className="homeworkText"
        style={item.done ? { textDecoration: 'line-through' } : undefined}
      >
        {item.text}
      </Text>
      <ActionIcon
        variant="subtle"
        color="red"
        size="sm"
        onClick={() => onRemove(item.id)}
        aria-label="Удалить задание"
        mt={2}
      >
        <IconTrash size={16} />
      </ActionIcon>
    </Group>
  );
}
