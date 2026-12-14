import { useState } from 'react';
import { Modal, Text, Textarea, ActionIcon, Group, ScrollArea } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import HomeworkItem from './HomeworkItem.jsx';
import './Homework.css';

// Одна модалка на всё приложение: открыта, пока выбрана дисциплина.
// Автофокус не ставим — на мобилке это каждый раз вытягивает клавиатуру.
export default function HomeworkModal({ discipline, items, onAdd, onToggle, onRemove, onClose }) {
  // Черновик привязан к дисциплине: при открытии другой (и при закрытии) поле пустое.
  // Сброс через эффект означал бы лишний каскадный рендер, поэтому сверяем при чтении.
  const [draft, setDraft] = useState({ discipline: null, text: '' });
  const text = draft.discipline === discipline ? draft.text : '';
  const setText = (value) => setDraft({ discipline, text: value });

  const trimmed = text.trim();
  const add = () => {
    if (!trimmed) return;
    onAdd(trimmed);
    setText('');
  };
  const submit = (event) => {
    event.preventDefault();
    add();
  };

  return (
    <Modal
      opened={discipline !== null}
      onClose={onClose}
      centered
      title="Домашнее задание"
    >
      {discipline && (
        <>
          <Text fw={600} mb="sm">
            {discipline}
          </Text>
          <form onSubmit={submit}>
            <Group gap="xs" wrap="nowrap" align="flex-end" mb="md">
              <Textarea
                placeholder="Что задали…"
                value={text}
                onChange={(event) => setText(event.currentTarget.value)}
                autosize
                minRows={1}
                maxRows={8}
                style={{ flex: 1, minWidth: 0 }}
                // Enter добавляет задание, Shift+Enter переносит строку — как в чатах.
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    add();
                  }
                }}
              />
              <ActionIcon
                type="submit"
                size={36}
                variant="filled"
                disabled={!trimmed}
                aria-label="Добавить задание"
              >
                <IconPlus size={18} />
              </ActionIcon>
            </Group>
          </form>
          {/* present — резервируем место под скроллбар только при переполнении,
              иначе корзина у правого края уезжает под абсолютный скроллбар */}
          {items.length ? (
            <ScrollArea.Autosize
              mah="45vh"
              offsetScrollbars="present"
              scrollbarSize={6}
              classNames={{ scrollbar: 'homeworkScrollbar' }}
            >
              <div className="homeworkList">
                {items.map((item) => (
                  <HomeworkItem
                    key={item.id}
                    item={item}
                    onToggle={onToggle}
                    onRemove={onRemove}
                  />
                ))}
              </div>
            </ScrollArea.Autosize>
          ) : (
            <Text size="sm" c="dimmed" ta="center" py="md">
              Пока заданий нет
            </Text>
          )}
        </>
      )}
    </Modal>
  );
}
