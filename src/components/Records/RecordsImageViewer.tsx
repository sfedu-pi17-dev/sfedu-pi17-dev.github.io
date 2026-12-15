import { Modal } from '@mantine/core';
import { IconChevronLeft, IconChevronRight, IconX } from '@tabler/icons-react';
import { useEffect, useState } from 'react';

import { loadRecordFile } from '@/pkg/storage';
import type { Attachment } from '@/pkg/types';

import RecordsViewerImage from './RecordsViewerImage.jsx';

// У ещё не сохранённого фото из редактора есть готовый object URL.
type ViewerPhoto = Attachment & { previewUrl?: string };

type RecordsImageViewerProps = {
  attachment?: ViewerPhoto | null;
  photos?: ViewerPhoto[];
  onClose: () => void;
};

type Navigated = { from: string | null; id: string };

// Фото на весь экран. Собственный object URL не переиспользуем: миниатюра в списке
// живёт со своим и отзывается при размонтировании, а тут blob читается заново.
// Стрелки листают остальные фото этого задания, поэтому просмотр получает их
// список и помнит, какое открыто сейчас.
export default function RecordsImageViewer({
  attachment,
  photos = [],
  onClose,
}: RecordsImageViewerProps) {
  const [loaded, setLoaded] = useState<{ id: string | null; url: string | null }>({
    id: null,
    url: null,
  });
  // Куда ушёл пользователь стрелками — вместе с тем снимком, с которого начал.
  // Открытие другого фото приходит новым attachment, и выбор сбрасывается сам,
  // без синхронизирующего эффекта.
  const [navigated, setNavigated] = useState<Navigated | null>(null);
  const attachmentId = attachment?.id ?? null;
  const currentId = navigated?.from === attachmentId ? navigated.id : attachmentId;

  const list = photos.length ? photos : attachment ? [attachment] : [];
  const index = list.findIndex((photo) => photo.id === currentId);
  const current = index >= 0 ? list[index] : attachment;
  // Фото только что добавлено в редакторе и ещё не сохранено — у него есть
  // готовый object URL, но нет blob'а в IndexedDB.
  const previewUrl = current?.previewUrl || null;

  useEffect(() => {
    if (!current || previewUrl) return undefined;
    let cancelled = false;
    let objectUrl: string | null = null;
    void loadRecordFile(current.id).then((record) => {
      if (cancelled || !record?.blob) return;
      objectUrl = URL.createObjectURL(record.blob);
      setLoaded({ id: current.id, url: objectUrl });
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [current, previewUrl]);

  const url = previewUrl || (current && loaded.id === current.id ? loaded.url : null);
  const previous = index > 0 ? list[index - 1] : null;
  const next = index >= 0 && index < list.length - 1 ? list[index + 1] : null;

  // Стрелки клавиатуры делают то же, что кнопки на экране. preventDefault
  // нужен, чтобы стрелка не двигала курсор в редакторе под просмотрщиком.
  useEffect(() => {
    if (!attachment) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const photo = event.key === 'ArrowLeft' ? previous : next;
      if (!photo) return;
      event.preventDefault();
      setNavigated({ from: attachmentId, id: photo.id });
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [attachment, attachmentId, previous, next]);

  return (
    <Modal
      opened={!!attachment}
      onClose={onClose}
      fullScreen
      withCloseButton={false}
      padding={0}
      // Все модалки Mantine по умолчанию на 200, а редактор записи смонтирован в DOM
      // позже и перекрыл бы просмотр, открытый поверх него.
      zIndex={400}
      classNames={{ content: 'recordsViewerContent', body: 'recordsViewerBody' }}
    >
      <div className="recordsViewer">
        <button type="button" className="recordsViewerClose" aria-label="Закрыть" onClick={onClose}>
          <IconX size={22} />
        </button>
        {url && <RecordsViewerImage key={current?.id} url={url} alt={current?.name} />}
        {previous && (
          <button
            type="button"
            className="recordsViewerNav recordsViewerPrev"
            aria-label="Предыдущее фото"
            onClick={() => setNavigated({ from: attachmentId, id: previous.id })}
          >
            <IconChevronLeft size={26} />
          </button>
        )}
        {next && (
          <button
            type="button"
            className="recordsViewerNav recordsViewerNext"
            aria-label="Следующее фото"
            onClick={() => setNavigated({ from: attachmentId, id: next.id })}
          >
            <IconChevronRight size={26} />
          </button>
        )}
      </div>
    </Modal>
  );
}
