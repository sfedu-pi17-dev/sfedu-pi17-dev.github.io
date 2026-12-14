import { Group, Checkbox, Text, ActionIcon } from '@mantine/core';
import { IconPaperclip, IconTrash, IconX } from '@tabler/icons-react';
import { attachmentsOf, formatFileSize } from '@/pkg/homework.js';

// Строка todo-списка в модалке. Порядок не сортируем — отмеченные пункты не прыгают.
// Файлы задания показываем под текстом: клик по чипу скачивает, крестик удаляет вложение.
export default function HomeworkItem({
  item,
  onToggle,
  onRemove,
  onAttach,
  onDownloadAttachment,
  onRemoveAttachment,
}) {
  const attachments = attachmentsOf(item);
  return (
    <div className="homeworkItem">
      <Group wrap="nowrap" align="flex-start" gap="sm">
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
          color="gray"
          size="sm"
          onClick={() => onAttach(item.id)}
          aria-label="Прикрепить файл"
          mt={2}
        >
          <IconPaperclip size={16} />
        </ActionIcon>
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
      {attachments.length > 0 && (
        <div className="homeworkFiles">
          {attachments.map((attachment) => (
            <span key={attachment.id} className="homeworkFile">
              <button
                type="button"
                className="homeworkFileLink"
                title={attachment.name}
                onClick={() => onDownloadAttachment(attachment)}
              >
                <IconPaperclip size={12} />
                <span className="homeworkFileName">{attachment.name}</span>
                {attachment.size > 0 && (
                  <span className="homeworkFileSize">{formatFileSize(attachment.size)}</span>
                )}
              </button>
              <button
                type="button"
                className="homeworkFileRemove"
                aria-label="Удалить файл"
                onClick={() => onRemoveAttachment(attachment.id)}
              >
                <IconX size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
