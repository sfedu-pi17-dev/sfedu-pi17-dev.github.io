import { useEffect, useState } from 'react';
import { loadHomeworkFile } from '@/pkg/storage.js';

// Превью фото в списке заданий: blob читается из IndexedDB, object URL отзывается
// при удалении вложения или закрытии модалки. id в состоянии — чтобы при смене
// вложения не показать на кадр картинку от предыдущего.
export default function HomeworkImage({ attachment, onOpen, inline = false }) {
  const [loaded, setLoaded] = useState({ id: null, url: null });

  useEffect(() => {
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
  }, [attachment.id]);

  const url = loaded.id === attachment.id ? loaded.url : null;
  if (!url) return null;

  return (
    <button
      type="button"
      className={inline ? 'homeworkImage homeworkImageInline' : 'homeworkImage'}
      onClick={() => onOpen(attachment)}
      aria-label={`Открыть фото ${attachment.name}`}
    >
      <img src={url} alt={attachment.name} loading="lazy" />
    </button>
  );
}
