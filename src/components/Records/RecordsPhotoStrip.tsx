import type { Attachment } from '@/pkg/types';

import RecordsImage from './RecordsImage';

type RecordsPhotoStripProps = {
  attachments: Attachment[];
  onOpenImage?: (attachment: Attachment, photos: Attachment[]) => void;
};

// Карусель фото в карточке: идущие подряд снимки листаются свайпом в одном ряду,
// вместо того чтобы занимать по строке каждый. Просмотрщику отдаём снимки этого
// ряда — стрелки в нём листают соседей, которые визуально стоят рядом.
export default function RecordsPhotoStrip({ attachments, onOpenImage }: RecordsPhotoStripProps) {
  return (
    <span className="recordsPhotoStrip">
      {attachments.map((attachment) => (
        <RecordsImage
          key={attachment.id}
          attachment={attachment}
          onOpen={(opened) => onOpenImage?.(opened, attachments)}
          inline
        />
      ))}
    </span>
  );
}
