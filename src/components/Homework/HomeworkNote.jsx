import { useEffect, useRef, useState } from 'react';
import { Group, Checkbox, Text, ActionIcon, Button } from '@mantine/core';
import {
  IconArchive,
  IconArrowBackUp,
  IconCalendarEvent,
  IconCheck,
  IconPaperclip,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { attachmentsOf, formatFileSize } from '@/pkg/homework.js';
import HomeworkImage from './HomeworkImage.jsx';

// Выполнение переносим в архив не мгновенно: три секунды видна полоска, и решение
// можно отменить — на случай случайного тапа по чекбоксу.
const ARCHIVE_DELAY_MS = 3000;

// Долгое нажатие включает сортировку активных карточек и режим выделения в
// архиве; сдвиг пальца дальше допуска значит, что это скролл, и режим не
// запускаем.
const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_PX = 8;

const itemDateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

// Дедлайн хранится как «yyyy-mm-dd» (без времени и часового пояса). Год
// показываем только если он не текущий — иначе дата раздувается без пользы.
function formatDeadline(value) {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return '';
  const options = { day: 'numeric', month: 'long' };
  if (year !== new Date().getFullYear()) options.year = 'numeric';
  return new Intl.DateTimeFormat('ru-RU', options).format(new Date(year, month - 1, day));
}

// Карточка задания. В свёрнутом виде заголовок крупным шрифтом и одна строка-превью
// тела (без заголовка тело занимает две строки); полное тело и вложения раскрываются
// кнопкой. В архиве карточка та же, но без чекбокса и действий.
export default function HomeworkNote({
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
  onRestore,
  onRemove,
  onAttach,
  onOpenImage,
  onDownloadAttachment,
  onRemoveAttachment,
}) {
  const [expanded, setExpanded] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [excerptOverflows, setExcerptOverflows] = useState(false);
  const textRef = useRef(null);
  const timerRef = useRef(null);
  // Долгое нажатие: таймер, стартовая точка и флаг «после долгого нажатия
  // браузер пришлёт click, его нужно проглотить, иначе выделение сразу снимется».
  // holdRef живёт от нажатия до отпускания: у активной карточки после срабатывания
  // таймера он переводит жест в режим сортировки.
  const cardRef = useRef(null);
  const pressTimerRef = useRef(null);
  const pressStartRef = useRef(null);
  const holdRef = useRef(null);
  const skipClickRef = useRef(false);
  const skipClickTimerRef = useRef(null);

  const title = item.title || '';
  const text = item.text || '';
  const attachments = attachmentsOf(item);
  const images = attachments.filter((attachment) => attachment.type.startsWith('image/'));
  const files = attachments.filter((attachment) => !attachment.type.startsWith('image/'));

  useEffect(
    () => () => {
      clearTimeout(timerRef.current);
      clearTimeout(pressTimerRef.current);
      clearTimeout(skipClickTimerRef.current);
    },
    [],
  );

  // React навешивает touchmove пассивно, поэтому preventDefault там не сработает.
  // Свой непассивный слушатель гасит прокрутку списка только после того, как
  // долгое нажатие превратило жест в сортировку; до этого список скроллится.
  useEffect(() => {
    const element = cardRef.current;
    if (!element) return undefined;
    const handleTouchMove = (event) => {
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
    // вместе с анимацией слоя; такое измерение не должно включать «Развернуть».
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
    clearTimeout(timerRef.current);
    timerRef.current = null;
    setArchiving(false);
  };

  const cancelPress = () => {
    clearTimeout(pressTimerRef.current);
    pressTimerRef.current = null;
    pressStartRef.current = null;
  };

  const skipNextClick = () => {
    skipClickRef.current = true;
    clearTimeout(skipClickTimerRef.current);
    skipClickTimerRef.current = setTimeout(() => {
      skipClickRef.current = false;
    }, 800);
  };

  const handleCardPointerDown = (event) => {
    if (!onLongPress && !onSortStart) return;
    // Кнопки внутри карточки («Вернуть», «Развернуть», файлы) работают как обычно
    // и не должны запускать сортировку или выделение.
    if (event.target.closest('button, a, input, textarea')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pressStartRef.current = { x: event.clientX, y: event.clientY };
    holdRef.current = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
      active: false,
    };
    clearTimeout(pressTimerRef.current);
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
      onLongPress(item.id);
    }, LONG_PRESS_MS);
  };

  const handleCardPointerMove = (event) => {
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

  const handleCardPointerUp = (event) => {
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
    onSortEnd?.(
      event.type === 'pointercancel' ? null : { x: event.clientX, y: event.clientY },
    );
  };

  const handleCardClick = () => {
    if (skipClickRef.current) {
      skipClickRef.current = false;
      return;
    }
    if (selectionMode) onSelectToggle?.(item.id);
  };

  // Свёрнутая карточка показывает превью тела (одна строка под заголовком или две
  // строки без него), поэтому раскрывать есть что только когда превью обрезано.
  const expandable = excerptOverflows || attachments.length > 0;
  let bodyClass = 'homeworkText';
  if (!expanded) bodyClass += title ? ' homeworkPreview' : ' homeworkExcerpt';

  let itemClass = 'homeworkItem';
  if (archiving) itemClass += ' homeworkItemArchiving';
  if (dragging) itemClass += ' homeworkItemDragging';
  if (selectionMode && selected) itemClass += ' homeworkItemSelected';
  if (onLongPress || onSortStart) itemClass += ' homeworkItemSelectable';

  // Свободные карточки разъезжаются относительным top: он анимируется отдельно
  // от анимации покачивания, которая живёт в transform.
  const cardStyle = {};
  if (sortShift) cardStyle.top = sortShift;
  if (dragging && sortOffset) {
    cardStyle.transform = `translate(${sortOffset.dx}px, ${sortOffset.dy}px) scale(1.02)`;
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
              className={
                selected ? 'homeworkSelectMark homeworkSelectMarkOn' : 'homeworkSelectMark'
              }
              aria-hidden="true"
            >
              {selected && <IconCheck size={12} />}
            </span>
          ) : (
            <IconArchive size={16} className="homeworkArchivedIcon" />
          )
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
        <div className="homeworkNoteContent">
          {title && (
            <Text fw={700} className="homeworkTitle" title={title}>
              {title}
            </Text>
          )}
          {text && (
            <Text
              ref={textRef}
              size="sm"
              c={!expanded && title ? 'dimmed' : undefined}
              className={bodyClass}
            >
              {text}
            </Text>
          )}
        </div>
        {!archived && (
          <>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              onClick={() => onAttach?.(item.id)}
              disabled={archiving}
              aria-label="Прикрепить файл"
              mt={2}
            >
              <IconPaperclip size={16} />
            </ActionIcon>
            <ActionIcon
              variant="subtle"
              color="red"
              size="sm"
              onClick={() => onRemove?.(item.id)}
              disabled={archiving}
              aria-label="Удалить задание"
              mt={2}
            >
              <IconTrash size={16} />
            </ActionIcon>
          </>
        )}
        {/* Удаление из архива — сразу, без полоски ожидания и без подтверждения.
            Иконка нейтральная: корзина и так однозначна, красный тут перегружал. */}
        {archived && !selectionMode && (
          <ActionIcon
            variant="subtle"
            color="gray"
            size="sm"
            onClick={() => onRemove?.(item.id)}
            aria-label="Удалить задание"
            mt={2}
          >
            <IconTrash size={16} />
          </ActionIcon>
        )}
      </Group>
      {item.deadline && (
        <span
          className={
            dueOnNextPair
              ? 'homeworkDeadline homeworkDeadlineUrgent'
              : 'homeworkDeadline'
          }
        >
          <IconCalendarEvent size={13} />
          Дедлайн: {formatDeadline(item.deadline)}
          {dueOnNextPair ? ' · следующая пара' : ''}
        </span>
      )}
      {archiving && (
        <div className="homeworkArchiveRow">
          <span className="homeworkArchiveBar" />
          <Button variant="subtle" color="gray" size="compact-xs" onClick={cancelArchive}>
            Отменить
          </Button>
        </div>
      )}
      {/* В режиме выделения вся карточка — одна цель тапа, поэтому внутренние
          действия и вложения прячем */}
      {!selectionMode && (archived || expandable) && (
        <div className="homeworkNoteActions">
          {archived && (
            <Button
              variant="subtle"
              color="gray"
              size="compact-xs"
              leftSection={<IconArrowBackUp size={14} />}
              onClick={() => onRestore?.(item.id)}
            >
              Вернуть
            </Button>
          )}
          {expandable && (
            <Button
              variant="subtle"
              color="gray"
              size="compact-xs"
              className="homeworkExpand"
              disabled={archiving}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? 'Свернуть' : 'Развернуть'}
            </Button>
          )}
        </div>
      )}
      {!selectionMode && expanded && images.length > 0 && (
        <div className="homeworkImages">
          {images.map((image) => (
            <span key={image.id} className="homeworkImageWrap">
              <HomeworkImage attachment={image} onOpen={onOpenImage} />
              {!archived && (
                <button
                  type="button"
                  className="homeworkImageRemove"
                  aria-label="Удалить фото"
                  onClick={() => onRemoveAttachment?.(image.id)}
                >
                  <IconX size={14} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {!selectionMode && expanded && files.length > 0 && (
        <div className="homeworkFiles">
          {files.map((attachment) => (
            <span key={attachment.id} className="homeworkFile">
              <button
                type="button"
                className="homeworkFileLink"
                title={attachment.name}
                onClick={() => onDownloadAttachment?.(attachment)}
              >
                <IconPaperclip size={12} />
                <span className="homeworkFileName">{attachment.name}</span>
                {attachment.size > 0 && (
                  <span className="homeworkFileSize">{formatFileSize(attachment.size)}</span>
                )}
              </button>
              {!archived && (
                <button
                  type="button"
                  className="homeworkFileRemove"
                  aria-label="Удалить файл"
                  onClick={() => onRemoveAttachment?.(attachment.id)}
                >
                  <IconX size={12} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {expanded && item.createdAt > 0 && (
        <Text size="xs" c="dimmed" className="homeworkCreatedDate">
          Создано {itemDateFormatter.format(new Date(item.createdAt))}
        </Text>
      )}
      {archived && item.archivedAt > 0 && (
        <Text size="xs" c="dimmed" className="homeworkArchivedDate">
          Выполнено {itemDateFormatter.format(new Date(item.archivedAt))}
        </Text>
      )}
    </div>
  );
}
