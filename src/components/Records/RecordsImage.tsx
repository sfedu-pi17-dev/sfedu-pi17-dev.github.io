import { useEffect, useState } from 'react';

import { loadRecordFile } from '@/pkg/storage';
import type { Attachment } from '@/pkg/types';

type RecordsImageProps = {
  attachment: Attachment;
  onOpen: (attachment: Attachment) => void;
  inline?: boolean;
};

// Превью фото в списке заданий: blob читается из IndexedDB, object URL отзывается
// при удалении вложения или закрытии модалки. id в состоянии — чтобы при смене
// вложения не показать на кадр картинку от предыдущего.
export default function RecordsImage({ attachment, onOpen, inline = false }: RecordsImageProps) {
  const [loaded, setLoaded] = useState<{ id: string | null; url: string | null }>({
    id: null,
    url: null,
  });

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    void loadRecordFile(attachment.id).then((record) => {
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
      className={inline ? 'recordsImage recordsImageInline' : 'recordsImage'}
      onClick={() => onOpen(attachment)}
      aria-label={`Открыть фото ${attachment.name}`}
    >
      <img src={url} alt={attachment.name} loading="lazy" />
    </button>
  );
}
