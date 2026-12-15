import RecordsImage from './RecordsImage.jsx';

// Карусель фото в карточке: идущие подряд снимки листаются свайпом в одном ряду,
// вместо того чтобы занимать по строке каждый.
export default function RecordsPhotoStrip({ attachments, onOpenImage }) {
  return (
    <span className="recordsPhotoStrip">
      {attachments.map((attachment) => (
        <RecordsImage key={attachment.id} attachment={attachment} onOpen={onOpenImage} inline />
      ))}
    </span>
  );
}
