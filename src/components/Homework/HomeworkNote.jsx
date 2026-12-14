import { useEffect, useRef, useState } from 'react';
import { Group, Checkbox, Text, ActionIcon, Button } from '@mantine/core';
import {
  IconArchive,
  IconArrowBackUp,
  IconCalendarEvent,
  IconGripVertical,
  IconPaperclip,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { attachmentsOf, formatFileSize } from '@/pkg/homework.js';
import HomeworkImage from './HomeworkImage.jsx';

// Выполнение переносим в архив не мгновенно: три секунды видна полоска, и решение
// можно отменить — на случай случайного тапа по чекбоксу.
const ARCHIVE_DELAY_MS = 3000;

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
  dueOnNextPair = false,
  onDragHandleDown,
  onDragHandleMove,
  onDragHandleUp,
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

  const title = item.title || '';
  const text = item.text || '';
  const attachments = attachmentsOf(item);
  const images = attachments.filter((attachment) => attachment.type.startsWith('image/'));
  const files = attachments.filter((attachment) => !attachment.type.startsWith('image/'));

  useEffect(() => () => clearTimeout(timerRef.current), []);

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

  // Свёрнутая карточка показывает превью тела (одна строка под заголовком или две
  // строки без него), поэтому раскрывать есть что только когда превью обрезано.
  const expandable = excerptOverflows || attachments.length > 0;
  let bodyClass = 'homeworkText';
  if (!expanded) bodyClass += title ? ' homeworkPreview' : ' homeworkExcerpt';

  let itemClass = 'homeworkItem';
  if (archiving) itemClass += ' homeworkItemArchiving';
  if (dragging) itemClass += ' homeworkItemDragging';

  return (
    <div className={itemClass} data-note-id={item.id}>
      <Group wrap="nowrap" align="flex-start" gap="sm">
        {archived ? (
          <IconArchive size={16} className="homeworkArchivedIcon" />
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
              mt={2}
              className="homeworkDragHandle"
              aria-label="Перетащить задание"
              onPointerDown={onDragHandleDown}
              onPointerMove={onDragHandleMove}
              onPointerUp={onDragHandleUp}
              onPointerCancel={onDragHandleUp}
            >
              <IconGripVertical size={16} />
            </ActionIcon>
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
      {(archived || expandable) && (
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
      {expanded && images.length > 0 && (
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
      {expanded && files.length > 0 && (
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
