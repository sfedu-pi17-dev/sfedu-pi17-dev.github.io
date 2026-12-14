import { useRef, useState } from 'react';
import { Modal, Text, ActionIcon, Button, Group, Title } from '@mantine/core';
import { IconArchive, IconArrowLeft, IconPlus } from '@tabler/icons-react';
import { loadHomeworkFile } from '@/pkg/storage.js';
import { activeItems } from '@/pkg/homework.js';
import { useBackScreen } from '@/hooks/useBackScreen.js';
import HomeworkNote from './HomeworkNote.jsx';
import HomeworkNoteEditor from './HomeworkNoteEditor.jsx';
import HomeworkImageViewer from './HomeworkImageViewer.jsx';
import './Homework.css';

const EMPTY_FILES = [];
const EMPTY_DRAFT = { title: '', text: '', files: EMPTY_FILES };

// Один экран на всё приложение: открыт, пока выбрана дисциплина.
// Автофокус не ставим — на мобилке это каждый раз вытягивает клавиатуру.
export default function HomeworkScreen({
  discipline,
  items,
  archivedItems,
  onAdd,
  onArchive,
  onRestore,
  onRemove,
  onAttach,
  onRemoveAttachment,
  onClose,
}) {
  // Черновик новой заметки. Редактор, архив и просмотр фото — отдельные слои,
  // поэтому системный «назад» закрывает верхний, не уходя с экрана.
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [editorOpen, openEditor, closeEditor] = useBackScreen();
  const [archiveOpen, openArchive, closeArchive] = useBackScreen();
  const [viewedImage, openImage, closeImage] = useBackScreen();

  const fileInputRef = useRef(null);
  // id заметки, к которой прикрепим выбранные файлы; значение нужно только
  // в обработчике выбора, поэтому держим его в ref.
  const attachTargetRef = useRef(null);

  const openNewNote = () => {
    setDraft(EMPTY_DRAFT);
    openEditor(true);
  };

  const updateDraft = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

  const saveNote = () => {
    const title = draft.title.trim();
    const text = draft.text.trim();
    if (!title && !text) return;
    onAdd(title, text, draft.files);
    setDraft(EMPTY_DRAFT);
    closeEditor();
  };

  const openFilePicker = (itemId) => {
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
    if (!picked.length || !target) return;
    onAttach(target, picked);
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

  const active = activeItems(items);

  return (
    <>
      <Modal
        opened={discipline !== null}
        onClose={onClose}
        fullScreen
        withCloseButton={false}
        // Экран въезжает справа и так же уезжает при закрытии — как нативная навигация.
        transitionProps={{ transition: 'slide-left', duration: 250 }}
        title={
          <Group gap="xs" wrap="nowrap" w="100%">
            <ActionIcon
              variant="subtle"
              color="gray"
              size={36}
              onClick={onClose}
              aria-label="Назад"
            >
              <IconArrowLeft size={22} />
            </ActionIcon>
            <Title order={3} className="homeworkScreenTitle" title={discipline ? `ДЗ ${discipline}` : ''}>
              {discipline ? `ДЗ ${discipline}` : ''}
            </Title>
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
            <Button
              fullWidth
              radius="lg"
              variant="light"
              leftSection={<IconPlus size={16} />}
              onClick={openNewNote}
              mb="sm"
            >
              Новое задание
            </Button>
            {archivedItems.length > 0 && (
              <Button
                variant="subtle"
                color="gray"
                size="compact-sm"
                leftSection={<IconArchive size={16} />}
                onClick={() => openArchive(true)}
                mb="sm"
              >
                Архив · {archivedItems.length}
              </Button>
            )}
            {/* Список без внешнего контейнера: каждая заметка — своя карточка */}
            {active.length ? (
              <div className="homeworkList">
                {active.map((item) => (
                  <HomeworkNote
                    key={item.id}
                    item={item}
                    onArchive={onArchive}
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
            <input ref={fileInputRef} type="file" multiple hidden onChange={handleFileInput} />
            <HomeworkNoteEditor
              opened={Boolean(editorOpen)}
              draft={draft}
              onChange={updateDraft}
              onSave={saveNote}
              onClose={closeEditor}
            />
          </>
        )}
      </Modal>

      <Modal
        opened={Boolean(archiveOpen)}
        onClose={closeArchive}
        fullScreen
        withCloseButton={false}
        transitionProps={{ transition: 'slide-left', duration: 250 }}
        title={
          <Group gap="xs" wrap="nowrap" w="100%">
            <ActionIcon
              variant="subtle"
              color="gray"
              size={36}
              onClick={closeArchive}
              aria-label="Назад"
            >
              <IconArrowLeft size={22} />
            </ActionIcon>
            <Title order={3} className="homeworkScreenTitle">
              Архив
            </Title>
          </Group>
        }
        classNames={{
          content: 'homeworkScreenContent',
          header: 'homeworkScreenHeader',
          body: 'homeworkScreenBody',
        }}
      >
        {archivedItems.length ? (
          <div className="homeworkList">
            {archivedItems.map((item) => (
              <HomeworkNote
                key={item.id}
                item={item}
                archived
                onRestore={onRestore}
                onOpenImage={openImage}
                onDownloadAttachment={downloadAttachment}
              />
            ))}
          </div>
        ) : (
          <Text size="sm" c="dimmed" ta="center" py="md">
            В архиве пока пусто
          </Text>
        )}
      </Modal>

      <HomeworkImageViewer attachment={viewedImage} onClose={closeImage} />
    </>
  );
}
