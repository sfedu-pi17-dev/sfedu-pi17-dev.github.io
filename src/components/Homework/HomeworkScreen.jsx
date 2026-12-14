import { useRef, useState } from 'react';
import { Modal, Text, Textarea, ActionIcon, Group, Title } from '@mantine/core';
import { IconArrowLeft, IconPlus, IconPaperclip, IconX } from '@tabler/icons-react';
import { loadHomeworkFile } from '@/pkg/storage.js';
import { formatFileSize } from '@/pkg/homework.js';
import { useBackScreen } from '@/hooks/useBackScreen.js';
import HomeworkItem from './HomeworkItem.jsx';
import HomeworkImageViewer from './HomeworkImageViewer.jsx';
import './Homework.css';

const EMPTY_FILES = [];

// Один экран на всё приложение: открыт, пока выбрана дисциплина.
// Автофокус не ставим — на мобилке это каждый раз вытягивает клавиатуру.
export default function HomeworkScreen({
  discipline,
  items,
  onAdd,
  onToggle,
  onRemove,
  onAttach,
  onRemoveAttachment,
  onClose,
}) {
  // Черновик привязан к дисциплине: при открытии другой (и при закрытии) поле пустое.
  // Сброс через эффект означал бы лишний каскадный рендер, поэтому сверяем при чтении.
  const [draft, setDraft] = useState({ discipline: null, text: '', files: EMPTY_FILES });
  const fileInputRef = useRef(null);
  // Куда добавить выбранные файлы: null — к новому заданию, иначе id задания.
  // Значение нужно только в обработчике выбора, поэтому держим его в ref.
  const attachTargetRef = useRef(null);
  // Просмотр фото — отдельный слой: системный «назад» закрывает сначала его.
  const [viewedImage, openImage, closeImage] = useBackScreen();

  const draftMatches = draft.discipline === discipline;
  const text = draftMatches ? draft.text : '';
  const pendingFiles = draftMatches ? draft.files : EMPTY_FILES;

  const setText = (value) =>
    setDraft((prev) => ({
      discipline,
      text: value,
      files: prev.discipline === discipline ? prev.files : EMPTY_FILES,
    }));

  const setPendingFiles = (update) =>
    setDraft((prev) => ({
      discipline,
      text: prev.discipline === discipline ? prev.text : '',
      files: update(prev.discipline === discipline ? prev.files : EMPTY_FILES),
    }));

  const addPendingFiles = (picked) => setPendingFiles((files) => [...files, ...picked]);
  const removePendingFile = (index) => setPendingFiles((files) => files.filter((_, i) => i !== index));

  const trimmed = text.trim();
  const add = () => {
    if (!trimmed) return;
    onAdd(trimmed, pendingFiles);
    setDraft({ discipline, text: '', files: EMPTY_FILES });
  };
  const submit = (event) => {
    event.preventDefault();
    add();
  };

  const openFilePicker = (itemId = null) => {
    attachTargetRef.current = itemId;
    const input = fileInputRef.current;
    if (!input) return;
    input.value = '';
    input.click();
  };

  const handleFileInput = (event) => {
    const picked = Array.from(event.currentTarget.files || []);
    const target = attachTargetRef.current;
    attachTargetRef.current = null;
    event.currentTarget.value = '';
    if (!picked.length) return;
    if (target) onAttach(target, picked);
    else addPendingFiles(picked);
  };

  const downloadAttachment = async (attachment) => {
    const record = await loadHomeworkFile(attachment.id);
    if (!record?.blob) return;
    const url = URL.createObjectURL(record.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = attachment.name;
    link.click();
    // Отзываем не сразу: Safari начинает скачивание асинхронно, уже после клика.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Modal
      opened={discipline !== null}
      onClose={onClose}
      fullScreen
      withCloseButton={false}
      // Экран въезжает справа и так же уезжает при закрытии — как нативная навигация.
      transitionProps={{ transition: 'slide-left', duration: 250 }}
      title={
        <Group gap="xs" wrap="nowrap">
          <ActionIcon
            variant="subtle"
            color="gray"
            size={36}
            onClick={onClose}
            aria-label="Назад"
          >
            <IconArrowLeft size={22} />
          </ActionIcon>
          <Title order={3}>Домашнее задание</Title>
        </Group>
      }
      classNames={{
        content: 'homeworkScreenContent',
        header: 'homeworkScreenHeader',
        body: 'homeworkScreenBody',
      }}
    >
      {discipline && (
        <>
          <Text fw={600} mb="sm">
            {discipline}
          </Text>
          <form onSubmit={submit}>
            <Group gap="xs" wrap="nowrap" align="flex-end">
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
            <div className="homeworkPending">
              <button type="button" className="homeworkAttachBtn" onClick={() => openFilePicker()}>
                <IconPaperclip size={14} />
                <span>Прикрепить файл</span>
              </button>
              {pendingFiles.map((file, index) => (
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
                    onClick={() => removePendingFile(index)}
                  >
                    <IconX size={12} />
                  </button>
                </span>
              ))}
            </div>
          </form>
          <input ref={fileInputRef} type="file" multiple hidden onChange={handleFileInput} />
          {/* Список без внешнего контейнера: каждая задача — своя карточка, скроллится весь экран */}
          {items.length ? (
            <div className="homeworkList">
              {items.map((item) => (
                <HomeworkItem
                  key={item.id}
                  item={item}
                  onToggle={onToggle}
                  onRemove={onRemove}
                  onAttach={openFilePicker}
                  onOpenImage={openImage}
                  onDownloadAttachment={downloadAttachment}
                  onRemoveAttachment={(attachmentId) => onRemoveAttachment(item.id, attachmentId)}
                />
              ))}
            </div>
          ) : (
            <Text size="sm" c="dimmed" ta="center" py="md">
              Пока заданий нет
            </Text>
          )}
          <HomeworkImageViewer attachment={viewedImage} onClose={closeImage} />
        </>
      )}
    </Modal>
  );
}
