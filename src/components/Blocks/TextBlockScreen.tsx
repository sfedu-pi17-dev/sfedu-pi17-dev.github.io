import { Button, Group, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useState } from 'react';

import BlockScreenShell from '@/components/Blocks/BlockScreenShell';
import { createTextBlock } from '@/pkg/blocks';
import type { TextBlock, TextBlockVariant } from '@/pkg/types';

type TextBlockScreenProps = {
  block: TextBlock | null;
  blockId: string;
  variant: TextBlockVariant;
  defaultTitle: string;
  onSave: (block: TextBlock) => void;
  onDelete: () => void;
  onClose: () => void;
};

const FIELD_LABELS: Readonly<Record<TextBlockVariant, { label: string; placeholder: string }>> =
  Object.freeze({
    score: { label: 'Балл', placeholder: 'Например, 78 из 100' },
    teacher: { label: 'ФИО', placeholder: 'Иванов Иван Иванович' },
  });

export default function TextBlockScreen({
  block,
  blockId,
  variant,
  defaultTitle,
  onSave,
  onDelete,
  onClose,
}: TextBlockScreenProps) {
  const [title, setTitle] = useState(block?.title ?? defaultTitle);
  const [text, setText] = useState(block?.text ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const field = FIELD_LABELS[block?.variant ?? variant];
  const valid = title.trim().length > 0;

  const save = () => {
    if (!valid) return;
    if (block) {
      onSave({ ...block, title: title.trim(), text: text.trim() });
    } else {
      onSave(createTextBlock(blockId, variant, { title, text }));
    }
    onClose();
  };

  return (
    <BlockScreenShell title={block?.title ?? defaultTitle} onClose={onClose}>
      <Stack gap="md">
        <TextInput
          label="Название"
          value={title}
          maxLength={60}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
        <Textarea
          label={field.label}
          placeholder={field.placeholder}
          value={text}
          autosize
          minRows={2}
          maxRows={6}
          onChange={(event) => setText(event.currentTarget.value)}
        />
        <Button fullWidth radius="lg" disabled={!valid} onClick={save}>
          {block ? 'Сохранить' : 'Создать блок'}
        </Button>

        {block && !confirmDelete && (
          <Button variant="subtle" color="red" onClick={() => setConfirmDelete(true)}>
            Удалить блок
          </Button>
        )}

        {confirmDelete && (
          <div className="blockConfirm">
            <Text size="sm">Блок будет удалён. Это необратимо.</Text>
            <Group grow gap="sm">
              <Button color="red" onClick={onDelete}>
                Удалить
              </Button>
              <Button variant="default" onClick={() => setConfirmDelete(false)}>
                Отмена
              </Button>
            </Group>
          </div>
        )}
      </Stack>
    </BlockScreenShell>
  );
}
