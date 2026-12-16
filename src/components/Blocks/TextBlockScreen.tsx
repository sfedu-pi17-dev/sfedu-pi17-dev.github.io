import { Button, Group, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useState } from 'react';

import BlockScreenShell from '@/components/Blocks/BlockScreenShell';
import type { AttendanceScore } from '@/pkg/blocks';
import { attendanceScoreLabel, createTextBlock } from '@/pkg/blocks';
import type { TextBlock, TextBlockVariant } from '@/pkg/types';

type TextBlockScreenProps = {
  block: TextBlock | null;
  blockId: string;
  variant: TextBlockVariant;
  defaultTitle: string;
  // Значения из расписания и трекера посещаемости: пока в блоке нет своего
  // текста, показываются они, а балл и вовсе считается только трекером.
  autoTeacher?: string;
  autoScore?: AttendanceScore | null;
  onSave: (block: TextBlock) => void;
  onDelete: () => void;
  onClose: () => void;
  // У последнего блока «Препод» удаления нет: он должен остаться у дисциплины.
  canDelete?: boolean;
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
  autoTeacher = '',
  autoScore = null,
  onSave,
  onDelete,
  onClose,
  canDelete = true,
}: TextBlockScreenProps) {
  const blockVariant = block?.variant ?? variant;
  const isTeacher = blockVariant === 'teacher';
  const autoScoreText = !isTeacher && autoScore ? attendanceScoreLabel(autoScore) : '';

  const [title, setTitle] = useState(block?.title ?? defaultTitle);
  const [text, setText] = useState(block?.text ?? '');
  const [contacts, setContacts] = useState(block?.contacts ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const field = FIELD_LABELS[blockVariant];

  const valid = title.trim().length > 0;

  const save = () => {
    if (!valid) return;
    if (block) {
      const next: TextBlock = { ...block, title: title.trim(), text: text.trim() };
      const nextContacts = isTeacher ? contacts.trim() : '';
      if (nextContacts) next.contacts = nextContacts;
      else delete next.contacts;
      onSave(next);
    } else {
      onSave(createTextBlock(blockId, blockVariant, { title, text, contacts }));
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

        {autoScoreText ? (
          <div className="blockAuto">
            <span className="blockAutoValue">{autoScoreText}</span>
            <Text size="xs" c="dimmed">
              Баллы из трекера посещаемости
            </Text>
          </div>
        ) : isTeacher ? (
          <TextInput
            label={field.label}
            placeholder={autoTeacher || field.placeholder}
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
          />
        ) : (
          <Textarea
            label={field.label}
            placeholder={field.placeholder}
            value={text}
            autosize
            minRows={2}
            maxRows={6}
            onChange={(event) => setText(event.currentTarget.value)}
          />
        )}

        {isTeacher && autoTeacher && !text.trim() && (
          <Text size="xs" c="dimmed">
            Из расписания: {autoTeacher}
          </Text>
        )}

        {isTeacher && (
          <TextInput
            label="Контакты"
            description="Необязательно"
            placeholder="Почта, телефон или мессенджер"
            value={contacts}
            onChange={(event) => setContacts(event.currentTarget.value)}
          />
        )}

        <Button fullWidth radius="lg" disabled={!valid} onClick={save}>
          {block ? 'Сохранить' : 'Создать блок'}
        </Button>

        {block && canDelete && !confirmDelete && (
          <Button variant="subtle" color="red" onClick={() => setConfirmDelete(true)}>
            Удалить блок
          </Button>
        )}

        {block && canDelete && confirmDelete && (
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
