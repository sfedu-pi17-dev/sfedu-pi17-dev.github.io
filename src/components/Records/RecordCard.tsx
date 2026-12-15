import { ActionIcon, Button, Checkbox, Group, Text } from '@mantine/core';
import {
  IconArchive,
  IconCalendarEvent,
  IconCheck,
  IconChevronUp,
  IconNote,
  IconPaperclip,
  IconShare,
  IconTrash,
} from '@tabler/icons-react';
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { attachmentsOf, isNote, noteSegments } from '@/pkg/records';
import type { Attachment, Item, NoteSegment } from '@/pkg/types';

import RecordsPhotoStrip from './RecordsPhotoStrip';
import RecordsRichText from './RecordsRichText';

// Выполнение переносим в архив не мгновенно: три секунды видна полоска, и решение
// можно отменить — на случай случайного тапа по чекбоксу.
const ARCHIVE_DELAY_MS = 3000;

// Долгое нажатие включает сортировку активных карточек и режим выделения в
// архиве; сдвиг пальца дальше допуска значит, что это скролл, и режим не
// запускаем.
const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_PX = 8;

// Тапы по этим элементам — это действия, а не открытие редактора.
const INTERACTIVE_SELECTOR = 'button, a, input, textarea, label';

const itemDateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

// Дедлайн хранится как «yyyy-mm-dd» (без времени и часового пояса). Год
// показываем только если он не текущий — иначе дата раздувается без пользы.
function formatDeadline(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return '';
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
  if (year !== new Date().getFullYear()) options.year = 'numeric';
  return new Intl.DateTimeFormat('ru-RU', options).format(new Date(year, month - 1, day));
}

// Старые задания без html: тело раскладывается на текст и вложения, а идущие
// подряд фото собираются в карусель так же, как в RecordsRichText.
function renderSegments(
  segments: NoteSegment[],
  onOpenImage?: (attachment: Attachment, photos: Attachment[]) => void,
  onDownloadAttachment?: (attachment: Attachment) => void,
): ReactNode[] {
  const output: ReactNode[] = [];
  let photos: Attachment[] = [];
  const flushPhotos = () => {
    if (!photos.length) return;
    output.push(
      <RecordsPhotoStrip
        key={`photos-${output.length}`}
        attachments={photos}
        onOpenImage={onOpenImage}
      />,
    );
    photos = [];
  };
  segments.forEach((segment, index) => {
    if (segment.type === 'text') {
      if (!segment.text) return;
      flushPhotos();
      output.push(<span key={`text-${index}`}>{segment.text}</span>);
      return;
    }
    const { attachment } = segment;
    if (attachment.type.startsWith('image/')) {
      photos.push(attachment);
      return;
    }
    flushPhotos();
    output.push(
      <button
        key={attachment.id}
        type="button"
        className="recordsInlineFile"
        title={attachment.name}
        onClick={() => onDownloadAttachment?.(attachment)}
      >
        <IconPaperclip size={12} />
        <span className="recordsFileName">{attachment.name}</span>
      </button>,
    );
  });
  flushPhotos();
  return output;
}

// Фото задания в том порядке, в котором они видны в теле: для новых записей —
// по html, для старых — по порядку вложений. Просмотрщик листает этот список
// стрелками.
function photoAttachments(item: Item, attachments: Attachment[]): Attachment[] {
  if (item.html) {
    const doc = new DOMParser().parseFromString(item.html, 'text/html');
    const byId = new Map(attachments.map((attachment) => [attachment.id, attachment]));
    const photos: Attachment[] = [];
    for (const node of doc.querySelectorAll('[data-attachment-id]')) {
      const id = (node as HTMLElement).dataset.attachmentId;
      if (!id) continue;
      const attachment = byId.get(id);
      if (attachment?.type?.startsWith('image/')) photos.push(attachment);
    }
    if (photos.length) return photos;
  }
  return attachments.filter((attachment) => attachment.type?.startsWith('image/'));
}

// Карточка записи: задания или заметки. В свёрнутом виде заголовок крупным шрифтом
// и одна строка-превью тела (без заголовка тело занимает две строки); полное тело
// с вложениями раскрывается стрелкой. Тап по карточке открывает редактор; в архиве
// вместо этого карточка либо ничего не делает, либо переключает выделение.
type SortPoint = { x: number; y: number };

type RecordCardProps = {
  item: Item;
  archived?: boolean;
  dragging?: boolean;
  sortOffset?: { dx: number; dy: number } | null;
  sortShift?: number;
  dueOnNextPair?: boolean;
  selectionMode?: boolean;
  selected?: boolean;
  onLongPress?: (id: string) => void;
  onSortStart?: (point: SortPoint) => void;
  onSortMove?: (x: number, y: number) => void;
  onSortEnd?: (point: SortPoint | null) => void;
  onSelectToggle?: (id: string) => void;
  onArchive?: (id: string) => void;
  onRemove?: (id: string) => void;
  onShare?: (id: string) => void;
  onEdit?: (id: string) => void;
  onOpenImage?: (attachment: Attachment, photos: Attachment[]) => void;
  onDownloadAttachment?: (attachment: Attachment) => void;
};

export default function RecordCard({
  item,
  archived = false,
  dragging = false,
  sortOffset = null,
  sortShift = 0,
  dueOnNextPair = false,
  selectionMode = false,
  selected = false,
  onLongPress,
  onSortStart,
  onSortMove,
  onSortEnd,
  onSelectToggle,
  onArchive,
  onRemove,
  onShare,
  onEdit,
  onOpenImage,
  onDownloadAttachment,
}: RecordCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [excerptOverflows, setExcerptOverflows] = useState(false);
  const textRef = useRef<HTMLParagraphElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Долгое нажатие: таймер, стартовая точка и флаг «после долгого нажатия
  // браузер пришлёт click, его нужно проглотить, иначе выделение сразу снимется».
  // holdRef живёт от нажатия до отпускания: у активной карточки после срабатывания
  // таймера он переводит жест в режим сортировки.
  const cardRef = useRef<HTMLDivElement | null>(null);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStartRef = useRef<SortPoint | null>(null);
  const holdRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
    active: boolean;
  } | null>(null);
  const skipClickRef = useRef(false);
  const skipClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const title = item.title || '';
  const text = item.text || '';
  const attachments = attachmentsOf(item);
  const segments = expanded ? noteSegments(item) : [];
  const photos = useMemo(() => photoAttachments(item, attachments), [item, attachments]);
  const openPhoto = useCallback(
    (attachment: Attachment) => onOpenImage?.(attachment, photos),
    [onOpenImage, photos],
  );

  useEffect(
    () => () => {
      clearTimeout(timerRef.current ?? undefined);
      clearTimeout(pressTimerRef.current ?? undefined);
      clearTimeout(skipClickTimerRef.current ?? undefined);
    },
    [],
  );

  // React навешивает touchmove пассивно, поэтому preventDefault там не сработает.
  // Свой непассивный слушатель гасит прокрутку списка только после того, как
  // долгое нажатие превратило жест в сортировку; до этого список скроллится.
  useEffect(() => {
    const element = cardRef.current;
    if (!element) return undefined;
    const handleTouchMove = (event: TouchEvent) => {
      if (holdRef.current?.active) event.preventDefault();
    };
    element.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => element.removeEventListener('touchmove', handleTouchMove);
  }, []);

  // Замер только свёрнутого вида: в развёрнутом текст не обрезан, и проверка
  // «не помещается в превью» всегда давала бы false. После сворачивания пересчёт.
  useEffect(() => {
    if (expanded) return undefined;
    const element = textRef.current;
    if (!element) return undefined;
    // clientHeight 0 бывает в момент, когда карточка скрыта или переезжает
    // вместе с анимацией слоя; такое измерение не должно включать стрелку.
    const check = () => {
      if (!element.clientHeight) return;
      setExcerptOverflows(element.scrollHeight > element.clientHeight + 1);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, title, text]);

  const startArchive = () => {
    if (archiving) return;
    setArchiving(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setArchiving(false);
      onArchive?.(item.id);
    }, ARCHIVE_DELAY_MS);
  };

  const cancelArchive = () => {
    clearTimeout(timerRef.current ?? undefined);
    timerRef.current = null;
    setArchiving(false);
  };

  const cancelPress = () => {
    clearTimeout(pressTimerRef.current ?? undefined);
    pressTimerRef.current = null;
    pressStartRef.current = null;
  };

  const skipNextClick = () => {
    skipClickRef.current = true;
    clearTimeout(skipClickTimerRef.current ?? undefined);
    skipClickTimerRef.current = setTimeout(() => {
      skipClickRef.current = false;
    }, 800);
  };

  const handleCardPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!onLongPress && !onSortStart) return;
    // Кнопки внутри карточки (стрелка, чекбокс, файлы) работают как обычно и не
    // должны запускать сортировку или выделение.
    if ((event.target as Element).closest(INTERACTIVE_SELECTOR)) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pressStartRef.current = { x: event.clientX, y: event.clientY };
    holdRef.current = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
      active: false,
    };
    clearTimeout(pressTimerRef.current ?? undefined);
    pressTimerRef.current = setTimeout(() => {
      pressTimerRef.current = null;
      pressStartRef.current = null;
      // Отпускание после долгого нажатия браузер обычно отмечает ещё и click —
      // без этого флага он сразу снял бы только что поставленное выделение.
      // Таймер на случай, если click так и не придёт (меню долгого нажатия).
      skipNextClick();
      const hold = holdRef.current;
      if (!hold) return;
      if (onSortStart) {
        hold.active = true;
        // Захват держит pointermove на карточке, даже когда палец уходит за её
        // пределы; без него жест обрывался бы на границе карточки.
        try {
          cardRef.current?.setPointerCapture(hold.pointerId);
        } catch {
          // Без захвата сортировка просто закончится, когда палец покинет карточку.
        }
        onSortStart({ x: hold.lastX, y: hold.lastY });
        return;
      }
      onLongPress?.(item.id);
    }, LONG_PRESS_MS);
  };

  const handleCardPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const hold = holdRef.current;
    if (hold?.active) {
      hold.lastX = event.clientX;
      hold.lastY = event.clientY;
      onSortMove?.(event.clientX, event.clientY);
      return;
    }
    const start = pressStartRef.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > LONG_PRESS_MOVE_PX) {
      cancelPress();
    }
  };

  const handleCardPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const hold = holdRef.current;
    if (!hold) return;
    if (event.pointerId !== hold.pointerId) return;
    holdRef.current = null;
    if (!hold.active) {
      cancelPress();
      return;
    }
    skipNextClick();
    // У pointercancel координаты могут быть нулевыми — тогда доверяем
    // последней позиции из pointermove, а не пересчитываем по точке (0, 0).
    onSortEnd?.(event.type === 'pointercancel' ? null : { x: event.clientX, y: event.clientY });
  };

  const handleCardClick = (event: MouseEvent<HTMLDivElement>) => {
    if (skipClickRef.current) {
      skipClickRef.current = false;
      return;
    }
    if (selectionMode) {
      onSelectToggle?.(item.id);
      return;
    }
    if (!onEdit || archiving) return;
    if ((event.target as Element).closest(INTERACTIVE_SELECTOR)) return;
    onEdit(item.id);
  };

  // Свёрнутая карточка показывает превью тела (одна строка под заголовком или две
  // строки без него). Активную карточку можно раскрыть всегда, архивную — когда
  // есть что показать сверх превью.
  const expandable = excerptOverflows || attachments.length > 0 || !archived;
  let bodyClass = 'recordsText';
  if (!expanded) bodyClass += title ? ' recordsPreview' : ' recordsExcerpt';

  let itemClass = 'recordsItem';
  if (archiving) itemClass += ' recordsItemArchiving';
  if (dragging) itemClass += ' recordsItemDragging';
  if (selectionMode && selected) itemClass += ' recordsItemSelected';
  if (onLongPress || onSortStart) itemClass += ' recordsItemSelectable';

  // Свободные карточки разъезжаются относительным top: он анимируется отдельно
  // от анимации покачивания, которая живёт в transform.
  const cardStyle: CSSProperties = {};
  if (sortShift) cardStyle.top = sortShift;
  // Без масштаба: увеличенная карточка при переносе к краю вылезала за экран.
  if (dragging && sortOffset) {
    cardStyle.transform = `translate(${sortOffset.dx}px, ${sortOffset.dy}px)`;
  }

  return (
    <div
      ref={cardRef}
      className={itemClass}
      style={cardStyle}
      data-note-id={item.id}
      onPointerDown={handleCardPointerDown}
      onPointerMove={handleCardPointerMove}
      onPointerUp={handleCardPointerUp}
      onPointerCancel={handleCardPointerUp}
      onClick={handleCardClick}
    >
      <Group wrap="nowrap" align="flex-start" gap="sm">
        {archived ? (
          selectionMode ? (
            <span
              className={selected ? 'recordsSelectMark recordsSelectMarkOn' : 'recordsSelectMark'}
              aria-hidden="true"
            >
              {selected && <IconCheck size={12} />}
            </span>
          ) : (
            <IconArchive size={16} className="recordsArchivedIcon" />
          )
        ) : isNote(item) ? (
          // У заметки нет выполнения: на месте чекбокса — иконка, чтобы тексты
          // карточек обоих видов начинались с одной вертикали.
          <IconNote size={16} className="recordsNoteIcon" aria-hidden="true" />
        ) : (
          <Checkbox
            checked={archiving}
            onChange={startArchive}
            disabled={archiving}
            radius="xl"
            aria-label="Задание выполнено"
            mt={2}
          />
        )}
        <div className="recordsNoteContent">
          {title && (
            <Text fw={700} className="recordsTitle" title={title}>
              {title}
            </Text>
          )}
          {expanded && item.html ? (
            <Text size="sm" className={bodyClass}>
              <RecordsRichText
                html={item.html}
                attachments={attachments}
                onOpenImage={openPhoto}
                onDownloadAttachment={onDownloadAttachment}
              />
            </Text>
          ) : expanded && segments.length > 0 ? (
            <Text size="sm" className={bodyClass}>
              {renderSegments(segments, openPhoto, onDownloadAttachment)}
            </Text>
          ) : (
            text && (
              <Text
                ref={textRef}
                size="sm"
                c={!expanded && title ? 'dimmed' : undefined}
                className={bodyClass}
              >
                {text}
              </Text>
            )
          )}
        </div>
        {!archived && expanded && (
          <ActionIcon
            variant="subtle"
            color="gray"
            size="sm"
            className="recordsShareBtn"
            onClick={() => onShare?.(item.id)}
            disabled={archiving}
            aria-label="Поделиться заданием"
            mt={2}
          >
            <IconShare size={16} />
          </ActionIcon>
        )}
        {!archived && expanded && (
          <ActionIcon
            variant="subtle"
            color="red"
            size="sm"
            className="recordsDeleteBtn"
            onClick={() => onRemove?.(item.id)}
            disabled={archiving}
            aria-label="Удалить задание"
            mt={2}
          >
            <IconTrash size={16} />
          </ActionIcon>
        )}
        {/* Стрелка раскрытия всегда крайняя справа, корзина — перед ней */}
        {!selectionMode && expandable && (
          <ActionIcon
            variant="subtle"
            color="gray"
            size="sm"
            className="recordsChevron"
            onClick={() => setExpanded((value) => !value)}
            disabled={archiving}
            aria-label={expanded ? 'Свернуть' : 'Развернуть'}
            mt={2}
          >
            <IconChevronUp
              size={20}
              style={expanded ? undefined : { transform: 'rotate(180deg)' }}
            />
          </ActionIcon>
        )}
      </Group>
      {item.deadline && (
        <span
          className={dueOnNextPair ? 'recordsDeadline recordsDeadlineUrgent' : 'recordsDeadline'}
        >
          <IconCalendarEvent size={12} />
          Дедлайн: {formatDeadline(item.deadline)}
          {dueOnNextPair ? ' · следующая пара' : ''}
        </span>
      )}
      {archiving && (
        <div className="recordsArchiveRow">
          <span className="recordsArchiveBar" />
          <Button variant="subtle" color="gray" size="compact-xs" onClick={cancelArchive}>
            Отменить
          </Button>
        </div>
      )}
      {expanded && (item.createdAt ?? 0) > 0 && (
        <Text size="xs" c="dimmed" className="recordsCreatedDate">
          Создано {itemDateFormatter.format(new Date(item.createdAt ?? 0))}
        </Text>
      )}
      {archived && (item.archivedAt ?? 0) > 0 && (
        <Text size="xs" c="dimmed" className="recordsArchivedDate">
          Выполнено {itemDateFormatter.format(new Date(item.archivedAt ?? 0))}
        </Text>
      )}
    </div>
  );
}
