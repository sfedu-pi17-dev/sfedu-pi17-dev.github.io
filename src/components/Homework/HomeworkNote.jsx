import { useEffect, useRef, useState } from 'react';
import { Group, Checkbox, Text, ActionIcon, Button } from '@mantine/core';
import { IconArchive, IconPaperclip, IconTrash, IconX } from '@tabler/icons-react';
import { attachmentsOf, formatFileSize } from '@/pkg/homework.js';
import HomeworkImage from './HomeworkImage.jsx';

// Выполнение переносим в архив не мгновенно: три секунды видна полоска, и решение
// можно отменить — на случай случайного тапа по чекбоксу.
const ARCHIVE_DELAY_MS = 3000;

const archivedDateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

// Карточка задания. В свёрнутом виде показываем заголовок (или тело, обрезанное
// двумя строками, если заголовка нет); полное тело и вложения раскрываются кнопкой.
// В архиве карточка та же, но без чекбокса и действий.
export default function HomeworkNote({
  item,
  archived = false,
  onArchive,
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
  // «выходит за две строки» всегда давала бы false. После сворачивания пересчёт.
  useEffect(() => {
    if (expanded || title) return undefined;
    const element = textRef.current;
    if (!element) return undefined;
    const check = () => setExcerptOverflows(element.scrollHeight > element.clientHeight + 1);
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

  // С заголовком тело и вложения по умолчанию скрыты, поэтому раскрыть можно всегда;
  // без заголовка — только когда текст не помещается в две строки или есть вложения.
  const expandable = title
    ? Boolean(text) || attachments.length > 0
    : excerptOverflows || attachments.length > 0;

  return (
    <div className={`homeworkItem${archiving ? ' homeworkItemArchiving' : ''}`}>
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
            <Text fw={600} size="sm" className="homeworkTitle">
              {title}
            </Text>
          )}
          {(!title || expanded) && text && (
            <Text
              ref={textRef}
              size="sm"
              className={!title && !expanded ? 'homeworkText homeworkExcerpt' : 'homeworkText'}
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
      </Group>
      {archiving && (
        <div className="homeworkArchiveRow">
          <span className="homeworkArchiveBar" />
          <Button variant="subtle" color="gray" size="compact-xs" onClick={cancelArchive}>
            Отменить
          </Button>
        </div>
      )}
      {archived && item.archivedAt > 0 && (
        <Text size="xs" c="dimmed" className="homeworkArchivedDate">
          Выполнено {archivedDateFormatter.format(new Date(item.archivedAt))}
        </Text>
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
    </div>
  );
}
