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

  // Режим сортировки: долгое нажатие на карточке включает его, карточка едет за
  // пальцем, соседние разъезжаются, отпускание фиксирует порядок. sortRef нужен
  // обработчикам, которые работают вне рендера (move/up), state — для отрисовки.
  const listRef = useRef(null);
  const sortRef = useRef(null);
  const [sort, setSort] = useState(null);

  const applySort = (next) => {
    sortRef.current = next;
    setSort(next);
  };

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

  const startSort = (id, pointer) => {
    if (sortRef.current) return;
    const list = listRef.current;
    const fromIndex = active.findIndex((item) => item.id === id);
    if (!list || fromIndex === -1) return;
    const card = [...list.querySelectorAll('[data-note-id]')].find(
      (element) => element.dataset.noteId === id,
    );
    // Соседние карточки сдвигаются ровно на высоту освободившегося слота:
    // высота перетаскиваемой карточки плюс промежуток между карточками.
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    applySort({
      id,
      fromIndex,
      targetIndex: fromIndex,
      pressX: pointer.x,
      pressY: pointer.y,
      dx: 0,
      dy: 0,
      step: (card?.offsetHeight || 0) + gap,
    });
  };

  const moveSort = (id, x, y) => {
    const current = sortRef.current;
    const list = listRef.current;
    if (!current || current.id !== id || !list) return;
    // Индекс вставки — число чужих карточек, чья видимая середина выше пальца;
    // так он сразу совпадает с позицией в массиве активных заданий (0..n-1).
    let targetIndex = 0;
    for (const element of list.querySelectorAll('[data-note-id]')) {
      if (element.dataset.noteId === id) continue;
      const rect = element.getBoundingClientRect();
      if (y > rect.top + rect.height / 2) targetIndex += 1;
    }
    const dx = x - current.pressX;
    const dy = y - current.pressY;
    if (targetIndex === current.targetIndex && dx === current.dx && dy === current.dy) return;
    applySort({ ...current, targetIndex, dx, dy });
  };

  const endSort = (id) => {
    const current = sortRef.current;
    if (!current || (id && current.id !== id)) return;
    applySort(null);
    if (current.targetIndex !== current.fromIndex) onReorder(current.id, current.targetIndex);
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

  // На сколько освободить место каждой карточке: при движении вниз карточки
  // между старым и новым местом уезжают вверх, при движении вверх — вниз.
  const sortShiftFor = (index) => {
    if (!sort || sort.targetIndex === sort.fromIndex) return 0;
    if (sort.targetIndex > sort.fromIndex) {
      return index > sort.fromIndex && index <= sort.targetIndex ? -sort.step : 0;
    }
    return index >= sort.targetIndex && index < sort.fromIndex ? sort.step : 0;
  };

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
              <div
                className={sort ? 'homeworkList homeworkListSorting' : 'homeworkList'}
                ref={listRef}
              >
                {active.map((item, index) => (
                  <HomeworkNote
                    key={item.id}
                    item={item}
                    dragging={sort?.id === item.id}
                    sortOffset={sort?.id === item.id ? { dx: sort.dx, dy: sort.dy } : null}
                    sortShift={sortShiftFor(index)}
                    dueOnNextPair={Boolean(item.deadline && item.deadline === nextPairKey)}
                    onSortStart={(pointer) => startSort(item.id, pointer)}
                    onSortMove={(x, y) => moveSort(item.id, x, y)}
                    onSortEnd={() => endSort(item.id)}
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
