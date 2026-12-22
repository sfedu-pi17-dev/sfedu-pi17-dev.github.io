import './Blocks.css';

import { ActionIcon, Menu } from '@mantine/core';
import { IconAward, IconCalendarCheck, IconNotes, IconPlus, IconUser } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import AttendanceScreen from '@/components/Blocks/Attendance/AttendanceScreen';
import BlockRow from '@/components/Blocks/BlockRow';
import TextBlockScreen from '@/components/Blocks/TextBlockScreen';
import RecordEditor, { type EditorOrigin } from '@/components/Records/RecordEditor';
import RecordsImageViewer from '@/components/Records/RecordsImageViewer';
import SectionTitle from '@/components/SectionTitle/SectionTitle';
import { useBackScreen } from '@/hooks/useBackScreen';
import { useBlocks } from '@/hooks/useBlocks';
import {
  attendanceScore,
  attendanceScoreLabel,
  createNoteBlock,
  isTeacherBlock,
  makeBlockId,
  NOTE_BLOCK_TITLE,
  TEXT_BLOCK_TITLES,
} from '@/pkg/blocks';
import { ITEM_KIND_NOTE } from '@/pkg/records';
import type {
  Attachment,
  Block,
  Item,
  ItemNote,
  NoteBlock,
  RecordFile,
  TextBlockVariant,
} from '@/pkg/types';

type BlockDraft = { kind: 'attendance' } | { kind: 'note' } | { kind: TextBlockVariant };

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

type ViewerPhoto = Attachment & { previewUrl?: string };
type PhotoView = { attachment: ViewerPhoto; photos: ViewerPhoto[] };

function blockTitleElement(id: string): HTMLElement | null {
  const row = document.querySelector<HTMLElement>(`[data-block-id="${id}"]`);
  return row?.querySelector<HTMLElement>('.blockRowTitle') ?? null;
}

function editorOriginFrom(titleElement: HTMLElement | null): EditorOrigin | null {
  const rect = titleElement?.getBoundingClientRect();
  const style = titleElement ? getComputedStyle(titleElement) : null;
  if (!rect?.width || !style) return null;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    fontSize: parseFloat(style.fontSize) || 15,
    fontWeight: style.fontWeight || '600',
    lineHeight: style.lineHeight,
    text: titleElement?.textContent?.trim() ?? '',
  };
}

// Индекс вставки — число чужих строк, чья видимая середина выше пальца; так он
// сразу совпадает с позицией в массиве блоков (0..n-1).
function findSortTarget(list: HTMLElement, id: string, y: number): number {
  let targetIndex = 0;
  for (const element of list.querySelectorAll<HTMLElement>('[data-block-id]')) {
    if (element.dataset.blockId === id) continue;
    const rect = element.getBoundingClientRect();
    if (y > rect.top + rect.height / 2) targetIndex += 1;
  }
  return targetIndex;
}

const PRESETS = [
  {
    kind: 'note',
    title: NOTE_BLOCK_TITLE,
    description: 'Текст, фото и файлы',
    icon: IconNotes,
  },
  {
    kind: 'attendance',
    title: 'Посещаемость',
    description: 'Счётчик пар и календарь отметок',
    icon: IconCalendarCheck,
  },
  {
    kind: 'score',
    title: TEXT_BLOCK_TITLES.score,
    description: 'Текущий балл по дисциплине',
    icon: IconAward,
  },
  {
    kind: 'teacher',
    title: TEXT_BLOCK_TITLES.teacher,
    description: 'Кто ведёт дисциплину',
    icon: IconUser,
  },
] as const;

type BlocksSectionProps = {
  discipline: string;
  // Преподаватель этой дисциплины из расписания; пустая строка — данных нет.
  teacher?: string;
};

export default function BlocksSection({ discipline, teacher = '' }: BlocksSectionProps) {
  const { blocks, addBlock, updateBlock, removeBlock, moveBlock, saveNoteFiles } =
    useBlocks(discipline);
  // Блок «Мой балл» берёт баллы из трекеров посещаемости сам: вручную их никто
  // не вводит. Если ни у одного трекера нет баллов за пару, остаётся текст блока.
  const score = attendanceScore(blocks);
  const scoreLabel = score ? attendanceScoreLabel(score) : '';
  const teacherCount = blocks.filter(isTeacherBlock).length;
  const summaryFallback = (block: Block) => {
    if (block.type !== 'text') return undefined;
    return block.variant === 'teacher' ? teacher : scoreLabel;
  };
  const [openedId, openBlock, closeBlock] = useBackScreen<string>({ slide: true });
  const [draft, setDraft] = useState<BlockDraft | null>(null);
  const [viewedPhoto, openPhoto, closePhoto] = useBackScreen<PhotoView>();
  const editorExitRef = useRef<(() => unknown) | null>(null);
  const [editorOrigin, setEditorOrigin] = useState<EditorOrigin | null>(null);
  const skipNoteSaveRef = useRef(false);

  const openedBlock = openedId ? (blocks.find((block) => block.id === openedId) ?? null) : null;
  const noteBlock = openedBlock?.type === 'note' ? openedBlock : null;
  const textBlock = openedBlock?.type === 'text' ? openedBlock : null;
  const attendanceBlock = openedBlock?.type === 'attendance' ? openedBlock : null;
  const draftKind = !openedBlock && draft ? draft.kind : null;
  const draftTextVariant =
    draftKind && draftKind !== 'attendance' && draftKind !== 'note' ? draftKind : null;
  const noteDraft = draftKind === 'note';
  const noteOpen = Boolean(noteBlock || noteDraft);
  // Сортировка нужна, только когда строк больше одной; у единственного блока
  // долгое нажатие не должно задерживать обычный тап.
  const canSort = blocks.length > 1;

  const noteItem = useMemo<Item | null>(() => {
    if (!noteBlock) return null;
    return {
      id: noteBlock.id,
      kind: ITEM_KIND_NOTE,
      title: noteBlock.title,
      text: noteBlock.text,
      html: noteBlock.html,
      attachments: noteBlock.attachments,
    };
  }, [noteBlock]);

  // Порядок блоков меняется так же, как порядок заметок: долгое нажатие на
  // строке включает перенос, соседние разъезжаются, отпускание фиксирует
  // порядок. sortRef нужен обработчикам вне рендера, state — для отрисовки.
  const listRef = useRef<HTMLDivElement | null>(null);
  const sortRef = useRef<SortState | null>(null);
  const [sort, setSort] = useState<SortState | null>(null);

  const applySort = (next: SortState | null) => {
    sortRef.current = next;
    setSort(next);
  };

  // Колбэк перестановки пересоздаётся на каждом рендере и замыкает текущую
  // дисциплину, поэтому обработчику на window нужен именно последний.
  const moveBlockRef = useRef(moveBlock);
  useEffect(() => {
    moveBlockRef.current = moveBlock;
  }, [moveBlock]);

  // Страховка на случай, если pointerup не дойдёт до строки: перенос всё равно
  // должен завершиться и зафиксировать порядок, а не «залипнуть».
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
      if (targetIndex !== current.fromIndex) moveBlockRef.current(current.id, targetIndex);
    };
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    return () => {
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  }, []);

  const startSort = (id: string, pointer: SortPoint) => {
    if (sortRef.current) return;
    const list = listRef.current;
    const fromIndex = blocks.findIndex((block) => block.id === id);
    if (!list || fromIndex === -1) return;
    const row = [...list.querySelectorAll<HTMLElement>('[data-block-id]')].find(
      (element) => element.dataset.blockId === id,
    );
    applySort({
      id,
      fromIndex,
      targetIndex: fromIndex,
      pressX: pointer.x,
      pressY: pointer.y,
      dx: 0,
      dy: 0,
      // Строки прижаты друг к другу без промежутка, поэтому шаг — их высота.
      step: row?.offsetHeight ?? 0,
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
    // схлопнуть его и отдать финальную координату только в pointerup.
    const list = listRef.current;
    const releasedTarget =
      list && pointer && Number.isFinite(pointer.y)
        ? findSortTarget(list, current.id, pointer.y)
        : null;
    const targetIndex = releasedTarget ?? current.targetIndex;
    applySort(null);
    if (targetIndex !== current.fromIndex) moveBlock(current.id, targetIndex);
  };

  // На сколько освободить место каждой строке: при движении вниз строки между
  // старым и новым местом уезжают вверх, при движении вверх — вниз.
  const sortShiftFor = (index: number) => {
    if (!sort || sort.targetIndex === sort.fromIndex) return 0;
    if (sort.targetIndex > sort.fromIndex) {
      return index > sort.fromIndex && index <= sort.targetIndex ? -sort.step : 0;
    }
    return index >= sort.targetIndex && index < sort.fromIndex ? sort.step : 0;
  };

  const closeNoteLayer = () => {
    if (skipNoteSaveRef.current) {
      skipNoteSaveRef.current = false;
      return undefined;
    }
    return editorExitRef.current?.();
  };

  const openExisting = (block: Block) => {
    setDraft(null);
    skipNoteSaveRef.current = false;
    if (block.type === 'note') {
      setEditorOrigin(editorOriginFrom(blockTitleElement(block.id)));
      openBlock(block.id, closeNoteLayer, { slide: false });
    } else {
      setEditorOrigin(null);
      openBlock(block.id);
    }
  };

  const startBlock = (next: BlockDraft) => {
    setDraft(next);
    const id = makeBlockId();
    skipNoteSaveRef.current = false;
    setEditorOrigin(null);
    if (next.kind === 'note') openBlock(id, closeNoteLayer, { slide: false });
    else openBlock(id);
  };

  const close = () => {
    setDraft(null);
    closeBlock();
  };

  const handleSave = (block: Block) => {
    if (blocks.some((item) => item.id === block.id)) updateBlock(block);
    else addBlock(block);
    setDraft(null);
  };

  const handleDelete = () => {
    if (openedBlock?.type === 'note') {
      skipNoteSaveRef.current = true;
      saveNoteFiles(
        [],
        (openedBlock.attachments ?? []).map((attachment) => attachment.id),
      );
    }
    if (openedId) removeBlock(openedId);
    setDraft(null);
    closeBlock();
  };

  const handleSaveNote = (note: ItemNote, files: RecordFile[], removedFileIds: string[]) => {
    saveNoteFiles(files, removedFileIds);
    setDraft(null);
    if (!openedId) return;
    const existing = blocks.find(
      (block): block is NoteBlock => block.id === openedId && block.type === 'note',
    );
    const text = note.text?.trim() ?? '';
    const html = note.html?.trim() || undefined;
    const attachments = note.attachments ?? [];
    if (!text && !html && !attachments.length) {
      if (existing) removeBlock(openedId);
      return;
    }
    const block = createNoteBlock(
      openedId,
      { title: note.title, text, html, attachments },
      existing?.createdAt,
    );
    if (existing) updateBlock(block);
    else addBlock(block);
  };

  const openImage = (attachment: ViewerPhoto, photos: ViewerPhoto[]) =>
    openPhoto({ attachment, photos });

  const closeNoteEditor = () => {
    close();
  };

  return (
    <>
      <SectionTitle
        action={
          <Menu width={280} position="bottom-end" classNames={{ dropdown: 'blocksMenu' }}>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" size={28} aria-label="Добавить блок">
                <IconPlus size={20} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>Тип блока</Menu.Label>
              {PRESETS.map((preset) => {
                const Icon = preset.icon;
                return (
                  <Menu.Item
                    key={preset.kind}
                    leftSection={<Icon size={20} />}
                    onClick={() => startBlock({ kind: preset.kind })}
                  >
                    <span className="blocksMenuItem">
                      <span className="blocksMenuItemTitle">{preset.title}</span>
                      <span className="blocksMenuItemDescription">{preset.description}</span>
                    </span>
                  </Menu.Item>
                );
              })}
            </Menu.Dropdown>
          </Menu>
        }
      >
        Информация
      </SectionTitle>
      <div ref={listRef} className={sort ? 'blocksSection blocksSectionSorting' : 'blocksSection'}>
        {blocks.map((block, index) => {
          const isDragging = Boolean(sort && sort.id === block.id);
          return (
            <BlockRow
              key={block.id}
              block={block}
              summaryFallback={summaryFallback(block)}
              dragging={isDragging}
              sortOffset={isDragging && sort ? { dx: sort.dx, dy: sort.dy } : null}
              sortShift={sortShiftFor(index)}
              onClick={() => openExisting(block)}
              onSortStart={canSort ? (point) => startSort(block.id, point) : undefined}
              onSortMove={canSort ? (x, y) => moveSort(block.id, x, y) : undefined}
              onSortEnd={canSort ? (point) => endSort(block.id, point) : undefined}
            />
          );
        })}

        {textBlock || draftTextVariant ? (
          <TextBlockScreen
            block={textBlock}
            blockId={openedId ?? ''}
            variant={textBlock?.variant ?? draftTextVariant ?? 'score'}
            defaultTitle={textBlock?.title ?? TEXT_BLOCK_TITLES[draftTextVariant ?? 'score']}
            autoTeacher={teacher}
            autoScore={score}
            onSave={handleSave}
            onDelete={handleDelete}
            onClose={close}
            canDelete={!textBlock || !isTeacherBlock(textBlock) || teacherCount > 1}
          />
        ) : openedId && (attendanceBlock || draftKind === 'attendance') ? (
          <AttendanceScreen
            block={attendanceBlock}
            blockId={openedId}
            onSave={handleSave}
            onDelete={handleDelete}
            onClose={close}
          />
        ) : null}

        <RecordEditor
          opened={noteOpen}
          item={noteItem}
          origin={editorOrigin}
          exitRef={editorExitRef}
          variant="block"
          onSave={handleSaveNote}
          onOpenImage={openImage}
          onDelete={noteBlock ? handleDelete : undefined}
          onClose={closeNoteEditor}
        />

        <RecordsImageViewer
          attachment={viewedPhoto?.attachment}
          photos={viewedPhoto?.photos}
          onClose={closePhoto}
        />
      </div>
    </>
  );
}
