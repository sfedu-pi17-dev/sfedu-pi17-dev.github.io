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
const EMPTY_DRAFT = { title: '', text: '', deadline: '', files: EMPTY_FILES };

// Один экран на всё приложение: открыт, пока выбрана дисциплина.
// Автофокус не ставим — на мобилке это каждый раз вытягивает клавиатуру.
export default function HomeworkScreen({
  discipline,
  items,
  archivedItems,
  nextPairKey,
  onAdd,
  onReorder,
  onArchive,
  onRestore,
  onRemove,
  onRemoveMany,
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
  // Режим выделения архива: включается долгим нажатием, пока открыт, тап по
  // карточке переключает её выбор, а действия на карточках скрыты.
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const fileInputRef = useRef(null);
  // id заметки, к которой прикрепим выбранные файлы; значение нужно только
  // в обработчике выбора, поэтому держим его в ref.
  const attachTargetRef = useRef(null);

  // Перетаскивание заданий за ручку. dragRef — текущий жест и последний
  // применённый индекс: сравнение с ним отсекает лишние сохранения, пока палец
  // ходит внутри одного слота.
  const listRef = useRef(null);
  const dragRef = useRef(null);
  const [draggingId, setDraggingId] = useState(null);

  const openNewNote = () => {
    setDraft(EMPTY_DRAFT);
    openEditor(true);
  };

  const updateDraft = (patch) => setDraft((prev) => ({ ...prev, ...patch }));

  const saveNote = () => {
    const title = draft.title.trim();
    const text = draft.text.trim();
    if (!title && !text) return;
    onAdd(title, text, draft.files, draft.deadline);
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

  const startDrag = (id) => (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // touch-action: none у ручки уже не даёт скроллить, а preventDefault
    // останавливает выделение текста и нативное «перетаскивание» ссылок.
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Без захвата жест просто закончится, если палец уйдёт с ручки.
    }
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      index: active.findIndex((item) => item.id === id),
    };
    setDraggingId(id);
  };

  const moveDrag = (event) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const list = listRef.current;
    if (!list) return;
    // Индекс вставки считаем по карточкам без перетаскиваемой: так он сразу
    // совпадает с позицией в массиве активных заданий (0..n-1).
    const cards = [...list.querySelectorAll('[data-note-id]')].filter(
      (element) => element.dataset.noteId !== drag.id,
    );
    let index = cards.length;
    for (let i = 0; i < cards.length; i += 1) {
      const rect = cards[i].getBoundingClientRect();
      if (event.clientY < rect.top + rect.height / 2) {
        index = i;
        break;
      }
    }
    if (index === drag.index) return;
    drag.index = index;
    onReorder(drag.id, index);
  };

  const endDrag = (event) => {
    const drag = dragRef.current;
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    dragRef.current = null;
    setDraggingId(null);
  };

  const startSelection = (id) => {
    setSelectionMode(true);
    setSelectedIds([id]);
  };

  const toggleSelection = (id) => {
    setSelectedIds((ids) =>
      ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id],
    );
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds([]);
  };

  const deleteSelected = () => {
    if (!selectedIds.length) return;
    onRemoveMany(selectedIds);
    exitSelection();
  };

  // «Удалить все» — весь архив дисциплины, не только выбранное. Действие
  // немедленное, как и удаление одной карточки.
  const deleteAllArchived = () => {
    if (!archivedItems.length) return;
    onRemoveMany(archivedItems.map((item) => item.id));
    exitSelection();
  };

  // Системный «назад» и Esc закрывают архив через closeArchive, поэтому режим
  // выделения сбрасываем здесь же, а не эффектом на смену archiveOpen.
  const closeArchiveScreen = () => {
    exitSelection();
    closeArchive();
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
                onClick={() => {
                  exitSelection();
                  openArchive(true);
                }}
                mb="sm"
              >
                Архив · {archivedItems.length}
              </Button>
            )}
            {/* Список без внешнего контейнера: каждая заметка — своя карточка */}
            {active.length ? (
              <div className="homeworkList" ref={listRef}>
                {active.map((item) => (
                  <HomeworkNote
                    key={item.id}
                    item={item}
                    dragging={draggingId === item.id}
                    dueOnNextPair={Boolean(item.deadline && item.deadline === nextPairKey)}
                    onDragHandleDown={startDrag(item.id)}
                    onDragHandleMove={moveDrag}
                    onDragHandleUp={endDrag}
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
        onClose={closeArchiveScreen}
        fullScreen
        withCloseButton={false}
        transitionProps={{ transition: 'slide-left', duration: 250 }}
        title={
          <Group gap="xs" wrap="nowrap" w="100%">
            <ActionIcon
              variant="subtle"
              color="gray"
              size={36}
              onClick={closeArchiveScreen}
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
        {selectionMode && (
          <div className="homeworkSelectionActions">
            <Button
              color="red"
              fullWidth
              disabled={!selectedIds.length}
              onClick={deleteSelected}
            >
              Удалить выделенные{selectedIds.length ? ` · ${selectedIds.length}` : ''}
            </Button>
            <Group grow gap="xs">
              <Button variant="light" color="red" onClick={deleteAllArchived}>
                Удалить все
              </Button>
              <Button variant="subtle" color="gray" onClick={exitSelection}>
                Отмена
              </Button>
            </Group>
          </div>
        )}
        {archivedItems.length ? (
          <div className="homeworkList">
            {archivedItems.map((item) => (
              <HomeworkNote
                key={item.id}
                item={item}
                archived
                selectionMode={selectionMode}
                selected={selectedIds.includes(item.id)}
                onLongPress={startSelection}
                onSelectToggle={toggleSelection}
                onRestore={onRestore}
                onRemove={onRemove}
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
