import { useRef } from 'react';
import { Modal, TextInput, Textarea, Button, ActionIcon } from '@mantine/core';
import { IconPaperclip, IconX } from '@tabler/icons-react';
import { formatFileSize } from '@/pkg/homework.js';

// Редактор новой заметки. Черновик живёт в HomeworkScreen: экран сбрасывает его
// при открытии, поэтому держать редактор смонтированным безопасно (без каскада эффектов).
export default function HomeworkNoteEditor({ opened, draft, onChange, onSave, onClose }) {
  const fileInputRef = useRef(null);
  const canSave = Boolean(draft.title.trim() || draft.text.trim());

  const pickFiles = () => {
    const input = fileInputRef.current;
    if (!input) return;
    input.value = '';
    input.click();
  };

  const handleFileInput = (event) => {
    const picked = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (!picked.length) return;
    onChange({ files: [...draft.files, ...picked] });
  };

  const removeFile = (index) => {
    onChange({ files: draft.files.filter((_, i) => i !== index) });
  };

  return (
    <Modal opened={opened} onClose={onClose} centered title="Новое задание">
      <TextInput
        label="Заголовок"
        placeholder="Необязательно"
        value={draft.title}
        onChange={(event) => onChange({ title: event.currentTarget.value })}
        mb="sm"
      />
      <Textarea
        label="Текст"
        placeholder="Что задали…"
        value={draft.text}
        onChange={(event) => onChange({ text: event.currentTarget.value })}
        autosize
        minRows={3}
        maxRows={10}
        mb="sm"
      />
      {/* Нативный date-инпут: на телефоне открывает системный календарь,
          отдельная библиотека дат ради одного поля не нужна. */}
      <TextInput
        type="date"
        label="Дедлайн"
        description="Необязательно"
        value={draft.deadline}
        onChange={(event) => onChange({ deadline: event.currentTarget.value })}
        mb="sm"
        rightSection={
          draft.deadline ? (
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              aria-label="Убрать дедлайн"
              onClick={() => onChange({ deadline: '' })}
            >
              <IconX size={14} />
            </ActionIcon>
          ) : null
        }
      />
      <div className="homeworkPending">
        <button type="button" className="homeworkAttachBtn" onClick={pickFiles}>
          <IconPaperclip size={14} />
          <span>Прикрепить файл</span>
        </button>
        {draft.files.map((file, index) => (
          <span key={`${file.name}-${file.size}-${index}`} className="homeworkFile">
            <span className="homeworkFileLink homeworkFileStatic">
              <IconPaperclip size={12} />
              <span className="homeworkFileName">{file.name}</span>
              {file.size > 0 && (
                <span className="homeworkFileSize">{formatFileSize(file.size)}</span>
              )}
            </span>
            <button
              type="button"
              className="homeworkFileRemove"
              aria-label="Убрать файл"
              onClick={() => removeFile(index)}
            >
              <IconX size={12} />
            </button>
          </span>
        ))}
      </div>
      <input ref={fileInputRef} type="file" multiple hidden onChange={handleFileInput} />
      <Button fullWidth onClick={onSave} disabled={!canSave}>
        Сохранить
      </Button>
    </Modal>
  );
}
