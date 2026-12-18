import './Records.css';

import { ActionIcon, Button, Group, Menu, Modal, Text, Title } from '@mantine/core';
import {
  IconArchive,
  IconArrowLeft,
  IconDotsVertical,
  IconFileImport,
  IconPlus,
  IconX,
} from '@tabler/icons-react';
import { type ChangeEvent, type UIEvent, useEffect, useRef, useState } from 'react';

import BlocksSection from '@/components/Blocks/BlocksSection';
import PullToRefreshSpinner from '@/components/PullToRefresh';
import SectionTitle from '@/components/SectionTitle/SectionTitle';
import { useBackScreen } from '@/hooks/useBackScreen';
import { useItemShare } from '@/hooks/useItemShare';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { activeItems, attachmentsOf, isNote } from '@/pkg/records';
import { ITEM_SHARE_ACCEPT, type SharedItem } from '@/pkg/shareItem';
import { loadRecordFile } from '@/pkg/storage';
import type { ArchiveRetention, Attachment, Item, ItemNote, RecordFile } from '@/pkg/types';

import ArchiveRetentionMenu from './ArchiveRetentionMenu';
import RecordCard from './RecordCard';
import RecordEditor from './RecordEditor';
import RecordsConfirmDialog from './RecordsConfirmDialog';
import RecordsImageViewer from './RecordsImageViewer';
import RecordsImportDialog from './RecordsImportDialog';

type SortPoint = { x: number; y: number };

type SortState = {
  id: string;
  fromIndex: number;
  targetIndex: number;
  pressX: number;
  pressY: number;
  dx: number;
  dy: number;
  step: number;
};

type EditorOrigin = {
  left: number;
  top: number;
  width: number;
  height: number;
  fontSize: number;
  fontWeight: string;
  lineHeight: string;
  text: string;
};

type PhotoView = { attachment: Attachment; photos: Attachment[] };

type DeleteRequest = { ids: string[] };

type RecordsScreenProps = {
  discipline: string | null;
  items: Item[];
  archivedItems: Item[];
  nextPairKey: string | null;
  teacher?: string;
  archiveRetention: ArchiveRetention;
  onChangeArchiveRetention: (value: ArchiveRetention) => void;
  onAdd: (note: ItemNote, files: RecordFile[], id?: string) => void;
  onUpdate: (id: string, note: ItemNote, files: RecordFile[], removedFileIds: string[]) => void;
  onReorder: (id: string, toIndex: number) => void;
  onArchive: (id: string) => void;
  onRestore: (id: string) => void;
  onRemove: (id: string) => void;
  onRemoveMany: (ids: string[]) => void;
  onClose: () => void;
};

// Обновление — та же полная перезагрузка страницы, что и на расписании: она
// заново тянет CSV и статику, а записи после неё читаются из IndexedDB.
const reloadPage = () => {
  setTimeout(() => window.location.reload(), 400);
};

// Индекс вставки — число чужих карточек, чья видимая середина выше пальца;
// так он сразу совпадает с позицией в массиве активных записей (0..n-1).
function findSortTarget(list: HTMLElement, id: string, y: number): number {
  let targetIndex = 0;
  for (const element of list.querySelectorAll<HTMLElement>('[data-note-id]')) {
    if (element.dataset.noteId === id) continue;
    const rect = element.getBoundingClientRect();
    if (y > rect.top + rect.height / 2) targetIndex += 1;
  }
  return targetIndex;
}

// Один экран на всё приложение: открыт, пока выбрана дисциплина.
// Автофокус не ставим — на мобилке это каждый раз вытягивает клавиатуру.
export default function RecordsScreen({
  discipline,
  items,
  archivedItems,
  nextPairKey,
  teacher = '',
  archiveRetention,
  onChangeArchiveRetention,
  onAdd,
  onUpdate,
  onReorder,
  onArchive,
  onRestore,
  onRemove,
  onRemoveMany,
  onClose,
}: RecordsScreenProps) {
  // Заметки теперь живут блоками в «Информации»; старые записи-заметки из
  // IndexedDB в разделе ДЗ не показываем, чтобы не смешивать две сущности.
  const active = activeItems(items).filter((item) => !isNote(item));
  const archived = archivedItems.filter((item) => !isNote(item));
  const existingItems = items.filter((item) => !isNote(item));

  // id редактируемого задания; null — редактор создаёт новое. Редактор, архив и
  // просмотр фото — отдельные слои, поэтому системный «назад» закрывает верхний,
  // не уходя с экрана.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, openEditor, closeEditor] = useBackScreen<boolean>();
  const [archiveOpen, openArchive, closeArchive] = useBackScreen<boolean>();
  const share = useItemShare();
  const importInputRef = useRef<HTMLInputElement>(null);
  const [viewedPhoto, openPhoto, closePhoto] = useBackScreen<PhotoView>();
  // Просмотрщик листает соседние фото, поэтому вместе с открытым снимком
  // передаём весь их список задания в том порядке, в котором они видны.
  const openImage = (attachment: Attachment, photos: Attachment[]) =>
    openPhoto({ attachment, photos });
  // Заголовок карточки, из которого «вырастает» редактор: анимация открытия
  // начинается с его места в списке.
  const [editorOrigin, setEditorOrigin] = useState<EditorOrigin | null>(null);
  const editorExitRef = useRef<(() => unknown) | null>(null);
  // Режим выделения архива: включается долгим нажатием, пока открыт, тап по
  // карточке переключает её выбор, а действия на карточках скрыты.
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // Запрос на удаление живёт отдельным слоем: системный «назад» и Esc закрывают
  // именно подтверждение, а не экран дисциплины.
  const [deleteRequest, openDeleteConfirm, closeDeleteConfirm] = useBackScreen<DeleteRequest>();
  // Импорт записи, которая уже есть в списке: отдельный слой с выбором
  // «создать новую / обновить старую / отмена».
  const [importShared, openImportConfirm, closeImportConfirm] = useBackScreen<SharedItem>();

  // Свайп-обновление есть на обоих экранах со списком. Свои экземпляры хука —
  // чтобы индикатор одного экрана не оставался оттянутым при открытии другого.
  const listPull = usePullToRefresh(reloadPage);
  const archivePull = usePullToRefresh(reloadPage);

  // Режим сортировки: долгое нажатие на карточке включает его, карточка едет за
  // пальцем, соседние разъезжаются, отпускание фиксирует порядок. sortRef нужен
  // обработчикам, которые работают вне рендера (move/up), state — для отрисовки.
  const listRef = useRef<HTMLDivElement | null>(null);
  const sortRef = useRef<SortState | null>(null);
  const [sort, setSort] = useState<SortState | null>(null);

  const applySort = (next: SortState | null) => {
    sortRef.current = next;
    setSort(next);
  };

  // Колбэк перестановки пересоздаётся на каждом рендере и замыкает текущую
  // дисциплину, поэтому обработчику на window нужен именно последний.
  const onReorderRef = useRef(onReorder);
  useEffect(() => {
    onReorderRef.current = onReorder;
  }, [onReorder]);

  // Страховка на случай, если pointerup не дойдёт до карточки: сортировка всё
  // равно должна завершиться и зафиксировать порядок, а не «залипнуть».
  useEffect(() => {
    const finish = (event: globalThis.PointerEvent) => {
      const current = sortRef.current;
      if (!current) return;
      let targetIndex = current.targetIndex;
      const list = listRef.current;
      if (event.type !== 'pointercancel' && Number.isFinite(event.clientY) && list) {
        targetIndex = findSortTarget(list, current.id, event.clientY);
      }
      applySort(null);
      if (targetIndex !== current.fromIndex) onReorderRef.current(current.id, targetIndex);
    };
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    return () => {
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  }, []);

  // Редактор закрывается с анимацией: useBackScreen сначала даёт ему доиграть
  // возврат заголовка к карточке, и только потом снимает слой.
  const openEditorLayer = () => {
    openEditor(true, () => editorExitRef.current?.());
  };

  const openNewRecord = () => {
    setEditingId(null);
    setEditorOrigin(null);
    openEditorLayer();
  };

  const startEdit = (id: string) => {
    const card = document.querySelector<HTMLElement>(`[data-note-id="${id}"]`);
    const titleEl = card?.querySelector<HTMLElement>('.recordsTitle, .recordsText');
    const rect = titleEl?.getBoundingClientRect();
    const style = titleEl ? getComputedStyle(titleEl) : null;
    setEditorOrigin(
      rect?.width && style
        ? {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            fontSize: parseFloat(style.fontSize) || 17,
            fontWeight: style.fontWeight || '700',
            lineHeight: style.lineHeight,
            text: titleEl?.textContent?.trim() ?? '',
          }
        : null,
    );
    setEditingId(id);
    openEditorLayer();
  };

  const closeNoteEditor = () => {
    closeEditor();
  };

  // Редактор сохраняет сам при выходе и не закрывает себя: слой снимает
  // useBackScreen после анимации возврата заголовка к карточке.
  const saveNote = (note: ItemNote, files: RecordFile[], removedFileIds: string[]) => {
    if (editingId) onUpdate(editingId, note, files, removedFileIds);
    else onAdd(note, files);
  };
  // editingId не сбрасываем при закрытии: пока играет анимация возврата,
  // редактор должен оставаться заполненным. Следующее открытие всё равно
  // выставит его заново (задание или null для нового).

  const startSort = (id: string, pointer: SortPoint) => {
    if (sortRef.current) return;
    const list = listRef.current;
    const fromIndex = active.findIndex((item) => item.id === id);
    if (!list || fromIndex === -1) return;
    const card = [...list.querySelectorAll<HTMLElement>('[data-note-id]')].find(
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

  const moveSort = (id: string, x: number, y: number) => {
    const current = sortRef.current;
    const list = listRef.current;
    if (!current || current.id !== id || !list) return;
    const targetIndex = findSortTarget(list, id, y);
    const dx = x - current.pressX;
    const dy = y - current.pressY;
    if (targetIndex === current.targetIndex && dx === current.dx && dy === current.dy) return;
    applySort({ ...current, targetIndex, dx, dy });
  };

  const endSort = (id: string, pointer: SortPoint | null) => {
    const current = sortRef.current;
    if (!current || (id && current.id !== id)) return;
    // Последний pointermove может не дойти до обработчика: браузер вправе
    // схлопнуть его и отдать финальную координату только в pointerup. Считаем
    // позицию ещё раз по точке отпускания, иначе быстрый жест ничего не меняет.
    const list = listRef.current;
    const releasedTarget =
      list && pointer && Number.isFinite(pointer.y)
        ? findSortTarget(list, current.id, pointer.y)
        : null;
    const targetIndex = releasedTarget ?? current.targetIndex;
    applySort(null);
    if (targetIndex !== current.fromIndex) onReorder(current.id, targetIndex);
  };

  const startSelection = (id: string) => {
    setSelectionMode(true);
    setSelectedIds([id]);
  };

  const toggleSelection = (id: string) => {
    if (!selectionMode) {
      startSelection(id);
      return;
    }
    if (selectedIds.includes(id)) {
      const next = selectedIds.filter((value) => value !== id);
      if (next.length) {
        setSelectedIds(next);
      } else {
        exitSelection();
      }
      return;
    }
    setSelectedIds([...selectedIds, id]);
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds([]);
  };

  const requestRemoveSelected = () => {
    if (!selectedIds.length) return;
    openDeleteConfirm({ ids: selectedIds });
  };

  // В архиве удаление необратимо, а режим выделения включается долгим нажатием,
  // поэтому стирание пачки всегда подтверждаем отдельным диалогом.
  const confirmRemove = () => {
    const ids = deleteRequest?.ids;
    closeDeleteConfirm();
    if (!ids?.length) return;
    if (ids.length === 1) onRemove(ids[0]);
    else onRemoveMany(ids);
    if (selectionMode) exitSelection();
  };

  // Возврат пачкой: операции применяются к последнему состоянию (mapRef в
  // useRecords), поэтому последовательные вызовы не затирают друг друга.
  const restoreSelected = () => {
    if (!selectedIds.length) return;
    const ids = selectedIds;
    exitSelection();
    ids.forEach((id) => onRestore(id));
  };

  const allSelected = archived.length > 0 && selectedIds.length === archived.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      exitSelection();
      return;
    }
    setSelectedIds(archived.map((item) => item.id));
  };

  // Системный «назад» и Esc закрывают архив через closeArchive, поэтому режим
  // выделения сбрасываем здесь же, а не эффектом на смену archiveOpen.
  const closeArchiveScreen = () => {
    exitSelection();
    closeArchive();
  };

  // Esc во время выделения выходит из него, как и крестик в шапке, а не
  // закрывает весь архив.
  const closeArchiveLayer = () => {
    if (selectionMode) {
      exitSelection();
      return;
    }
    closeArchiveScreen();
  };

  // Обработчики в карточке ожидают синхронную функцию, поэтому промис загрузки
  // не возвращаем, а гасим здесь же.
  const downloadAttachment = (attachment: Attachment) => {
    loadRecordFile(attachment.id)
      .then((record) => {
        if (!record?.blob) return;
        const url = URL.createObjectURL(record.blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = attachment.name;
        link.click();
        // Отзываем не сразу: Safari начинает скачивание асинхронно, уже после клика.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      })
      .catch((error: unknown) => console.error('Не удалось открыть файл:', error));
  };

  const editingItem = editingId ? items.find((item) => item.id === editingId) || null : null;

  // На сколько освободить место каждой карточке: при движении вниз карточки
  // между старым и новым местом уезжают вверх, при движении вверх — вниз.
  const sortShiftFor = (index: number) => {
    if (!sort || sort.targetIndex === sort.fromIndex) return 0;
    if (sort.targetIndex > sort.fromIndex) {
      return index > sort.fromIndex && index <= sort.targetIndex ? -sort.step : 0;
    }
    return index >= sort.targetIndex && index < sort.fromIndex ? sort.step : 0;
  };

  // Ищем запись с тем же id: файл сохраняет id карточки, поэтому повторный
  // импорт узнаётся, а не превращается в копию.
  const importSharedExisting = existingItems.find((item) => item.id === importShared?.id) ?? null;

  const importShare = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    // Значение сбрасываем, иначе повторный выбор того же файла не вызовет change.
    event.currentTarget.value = '';
    if (!file) return;
    const shared = await share.readItemFile(file);
    if (!shared) return;
    const existing = existingItems.find((item) => item.id === shared.id);
    if (existing) openImportConfirm(shared);
    else onAdd(shared.note, shared.files, shared.id);
  };

  // id уже занят этой записью, поэтому add выдаст карточке новый uuid.
  const createImported = () => {
    const shared = importShared;
    closeImportConfirm();
    if (shared) onAdd(shared.note, shared.files, shared.id);
  };

  const updateImported = () => {
    const shared = importShared;
    closeImportConfirm();
    if (!shared) return;
    const existing = existingItems.find((item) => item.id === shared.id);
    if (!existing) {
      onAdd(shared.note, shared.files);
      return;
    }
    const nextIds = new Set(attachmentsOf(shared.note).map((attachment) => attachment.id));
    const removedFileIds = attachmentsOf(existing)
      .filter((attachment) => !nextIds.has(attachment.id))
      .map((attachment) => attachment.id);
    onUpdate(existing.id, shared.note, shared.files, removedFileIds);
  };

  const archiveButton =
    archived.length > 0 ? (
      <span className="recordsArchiveBtn">
        <ActionIcon
          variant="subtle"
          color="gray"
          size={28}
          onClick={() => {
            exitSelection();
            openArchive(true);
          }}
          aria-label={`Архив: ${archived.length}`}
        >
          <IconArchive size={20} />
        </ActionIcon>
        <span className="recordsBadge" aria-hidden="true">
          {archived.length > 9 ? '9+' : archived.length}
        </span>
      </span>
    ) : null;

  const tasksActions = (
    <Group gap="xs" wrap="nowrap">
      {archiveButton}
      <Menu width={240} position="bottom-end">
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" size={28} aria-label="Действия с заданиями">
            <IconDotsVertical size={20} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item
            leftSection={<IconFileImport size={20} />}
            onClick={() => importInputRef.current?.click()}
          >
            Импортировать задание
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
    </Group>
  );

  const handleListScroll = (event: UIEvent<HTMLDivElement>) => {
    const content = event.currentTarget.closest<HTMLElement>('.recordsDisciplineScreenContent');
    if (!content) return;
    const scrollTop = event.currentTarget.scrollTop;
    const progress = Math.min(scrollTop / 24, 1);
    content.style.setProperty('--records-scroll-progress', String(progress));
    content.classList.toggle('recordsScrolled', scrollTop > 0);
  };

  const renderList = () =>
    active.length ? (
      <div className={sort ? 'recordsList recordsListSorting' : 'recordsList'} ref={listRef}>
        {active.map((item, index) => (
          <RecordCard
            key={item.id}
            item={item}
            dragging={Boolean(sort && sort.id === item.id)}
            sortOffset={sort && sort.id === item.id ? { dx: sort.dx, dy: sort.dy } : null}
            sortShift={sortShiftFor(index)}
            dueOnNextPair={Boolean(item.deadline && item.deadline === nextPairKey)}
            onSortStart={(pointer) => startSort(item.id, pointer)}
            onSortMove={(x, y) => moveSort(item.id, x, y)}
            onSortEnd={(pointer) => endSort(item.id, pointer)}
            onArchive={onArchive}
            onEdit={startEdit}
            onOpenImage={openImage}
            onDownloadAttachment={downloadAttachment}
          />
        ))}
      </div>
    ) : (
      <div className="recordsEmpty">
        <Text size="sm" c="dimmed" ta="center">
          Пока заданий нет
        </Text>
      </div>
    );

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
              className="glassSurface glassSurfaceRound"
              onClick={onClose}
              aria-label="Назад"
            >
              <IconArrowLeft size={24} />
            </ActionIcon>
            <Title order={3} className="recordsScreenTitle" title={discipline || ''}>
              {discipline || ''}
            </Title>
          </Group>
        }
        classNames={{
          content: 'recordsScreenContent recordsPinnedContent recordsDisciplineScreenContent',
          header: 'recordsScreenHeader',
          body: 'recordsScreenBody recordsPinnedBody',
        }}
      >
        {discipline && (
          <>
            <div className="recordsPinnedLayout">
              <PullToRefreshSpinner {...listPull} />
              {/* Во время сортировки жест принадлежит перетаскиваемой карточке:
                  иначе тяга вниз у верхнего края запускала бы обновление. */}
              <div
                className="recordsPinnedScroll"
                onScroll={handleListScroll}
                {...(sort ? {} : listPull.handlers)}
              >
                <BlocksSection discipline={discipline} teacher={teacher} />
                <SectionTitle action={tasksActions}>Задания</SectionTitle>
                {renderList()}
              </div>
              <Button
                variant="default"
                fullWidth
                className="recordsNewTaskBtn glassSurface"
                leftSection={<IconPlus size={16} />}
                onClick={openNewRecord}
              >
                Добавить задание
              </Button>
            </div>
            <RecordEditor
              opened={Boolean(editorOpen)}
              item={editingItem}
              origin={editorOrigin}
              exitRef={editorExitRef}
              onSave={saveNote}
              onShare={(note, files) =>
                void share.shareDraft(
                  note,
                  editingItem?.createdAt ?? Date.now(),
                  files,
                  editingItem?.id,
                )
              }
              onOpenImage={openImage}
              onClose={closeNoteEditor}
            />
          </>
        )}
      </Modal>

      <Modal
        opened={Boolean(archiveOpen)}
        onClose={closeArchiveLayer}
        fullScreen
        withCloseButton={false}
        transitionProps={{ transition: 'slide-left', duration: 250 }}
        title={
          <Group gap="xs" wrap="nowrap" w="100%">
            {selectionMode ? (
              <ActionIcon
                variant="subtle"
                color="gray"
                size={36}
                onClick={exitSelection}
                aria-label="Выйти из выбора"
              >
                <IconX size={24} />
              </ActionIcon>
            ) : (
              <ActionIcon
                variant="subtle"
                color="gray"
                size={36}
                onClick={closeArchiveScreen}
                aria-label="Назад"
              >
                <IconArrowLeft size={24} />
              </ActionIcon>
            )}
            <Title order={3} className="recordsScreenTitle">
              {selectionMode ? `Выбрано: ${selectedIds.length}` : 'Архив'}
            </Title>
            {selectionMode ? (
              <Button
                variant="subtle"
                color="gray"
                size="compact-sm"
                onClick={toggleSelectAll}
                aria-label={allSelected ? 'Снять выделение' : 'Отметить все'}
              >
                {allSelected ? 'Снять' : 'Все'}
              </Button>
            ) : (
              <ArchiveRetentionMenu
                retention={archiveRetention}
                onChangeRetention={onChangeArchiveRetention}
              />
            )}
          </Group>
        }
        classNames={{
          content: 'recordsScreenContent recordsPinnedContent',
          header: 'recordsScreenHeader',
          body: 'recordsScreenBody recordsPinnedBody',
        }}
      >
        <div className="recordsPinnedLayout">
          <PullToRefreshSpinner {...archivePull} />
          {/* В режиме выделения свайп относится к выбору карточек, а не к обновлению. */}
          <div className="recordsPinnedScroll" {...(selectionMode ? {} : archivePull.handlers)}>
            {archived.length ? (
              <div className="recordsList">
                {archived.map((item) => (
                  <RecordCard
                    key={item.id}
                    item={item}
                    archived
                    selectionMode={selectionMode}
                    selected={selectedIds.includes(item.id)}
                    onLongPress={startSelection}
                    onSelectToggle={toggleSelection}
                    onOpenImage={openImage}
                    onDownloadAttachment={downloadAttachment}
                  />
                ))}
              </div>
            ) : (
              <div className="recordsEmpty">
                <Text size="sm" c="dimmed" ta="center">
                  В архиве пока пусто
                </Text>
              </div>
            )}
          </div>
          {selectionMode && selectedIds.length > 0 && (
            <div className="recordsSelectionActions">
              <Group grow gap="sm">
                <Button variant="default" disabled={!selectedIds.length} onClick={restoreSelected}>
                  Восстановить
                </Button>
                <Button
                  variant="default"
                  c="red"
                  className="recordsDeleteSelectedBtn"
                  disabled={!selectedIds.length}
                  onClick={requestRemoveSelected}
                >
                  Удалить
                </Button>
              </Group>
            </div>
          )}
        </div>
      </Modal>

      <RecordsImageViewer
        attachment={viewedPhoto?.attachment}
        photos={viewedPhoto?.photos}
        onClose={closePhoto}
      />

      <input
        ref={importInputRef}
        type="file"
        accept={ITEM_SHARE_ACCEPT}
        hidden
        onChange={(event) => void importShare(event)}
      />

      <RecordsConfirmDialog
        request={deleteRequest}
        onConfirm={confirmRemove}
        onCancel={closeDeleteConfirm}
      />

      <RecordsImportDialog
        shared={importShared}
        existing={importSharedExisting}
        onCreate={createImported}
        onUpdate={updateImported}
        onCancel={closeImportConfirm}
      />

      {share.error && (
        <div className="recordsToast" role="alert" onClick={share.dismissError}>
          {share.error}
        </div>
      )}
    </>
  );
}
