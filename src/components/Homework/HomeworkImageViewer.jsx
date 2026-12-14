import { useEffect, useState } from 'react';
import { Modal } from '@mantine/core';
import { IconX } from '@tabler/icons-react';
import { loadHomeworkFile } from '@/pkg/storage.js';
import HomeworkViewerImage from './HomeworkViewerImage.jsx';

// Фото на весь экран. Собственный object URL не переиспользуем: миниатюра в списке
// живёт со своим и отзывается при размонтировании, а тут blob читается заново.
export default function HomeworkImageViewer({ attachment, onClose }) {
  const [loaded, setLoaded] = useState({ id: null, url: null });

  useEffect(() => {
    if (!attachment) return undefined;
    let cancelled = false;
    let objectUrl = null;
    loadHomeworkFile(attachment.id).then((record) => {
      if (cancelled || !record?.blob) return;
      objectUrl = URL.createObjectURL(record.blob);
      setLoaded({ id: attachment.id, url: objectUrl });
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment]);

  const url = attachment && loaded.id === attachment.id ? loaded.url : null;

  return (
    <Modal
      opened={!!attachment}
      onClose={onClose}
      fullScreen
      withCloseButton={false}
      padding={0}
      classNames={{ content: 'homeworkViewerContent', body: 'homeworkViewerBody' }}
    >
      <div className="homeworkViewer">
        <button type="button" className="homeworkViewerClose" aria-label="Закрыть" onClick={onClose}>
          <IconX size={22} />
        </button>
        {url && (
          <HomeworkViewerImage key={attachment.id} url={url} alt={attachment.name} />
        )}
      </div>
    </Modal>
  );
}
