import HomeworkImage from './HomeworkImage.jsx';

// Карусель фото в карточке: идущие подряд снимки листаются свайпом в одном ряду,
// вместо того чтобы занимать по строке каждый.
export default function HomeworkPhotoStrip({ attachments, onOpenImage }) {
  return (
    <span className="homeworkPhotoStrip">
      {attachments.map((attachment) => (
        <HomeworkImage key={attachment.id} attachment={attachment} onOpen={onOpenImage} inline />
      ))}
    </span>
  );
}
