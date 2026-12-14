import { Fragment, useMemo } from 'react';
import { IconPaperclip } from '@tabler/icons-react';
import HomeworkPhotoStrip from './HomeworkPhotoStrip.jsx';

const BOLD_TAGS = new Set(['B', 'STRONG']);
const ITALIC_TAGS = new Set(['I', 'EM']);
// Невидимые символы, которыми редактор держит курсор между вложениями.
const CARET_PAD = '\u200B';

// Разметку хранит только редактор, поэтому из html берём ровно то, что он умеет
// показать: жирный, курсив, заголовок-строку, чекбокс чеклиста и вложения.
// Всё остальное разворачивается в свои дочерние узлы или отбрасывается.
// Идущие подряд фото собираются в одну карусель.
function renderNodes(nodes, byId, onOpenImage, onDownloadAttachment) {
  const output = [];
  let photos = [];
  const flushPhotos = () => {
    if (!photos.length) return;
    output.push(
      <HomeworkPhotoStrip
        key={`photos-${output.length}`}
        attachments={photos}
        onOpenImage={onOpenImage}
      />,
    );
    photos = [];
  };

  Array.from(nodes).forEach((node, index) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.nodeValue.replaceAll(CARET_PAD, '')) return;
      flushPhotos();
      output.push(node.nodeValue);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const attachment = node.dataset?.attachmentId ? byId.get(node.dataset.attachmentId) : null;
    if (node.dataset?.attachmentId) {
      if (!attachment) return;
      if (attachment.type?.startsWith('image/')) {
        photos.push(attachment);
        return;
      }
      flushPhotos();
      output.push(
        <button
          key={index}
          type="button"
          className="homeworkInlineFile"
          title={attachment.name}
          onClick={() => onDownloadAttachment?.(attachment)}
        >
          <IconPaperclip size={12} />
          <span className="homeworkFileName">{attachment.name}</span>
        </button>,
      );
      return;
    }
    flushPhotos();
    const children = renderNodes(node.childNodes, byId, onOpenImage, onDownloadAttachment);
    if (node.tagName === 'BR') {
      output.push(<br key={index} />);
      return;
    }
    if (node.classList?.contains('homeworkEditorCheck')) {
      const checked = node.dataset.checked === 'true';
      output.push(
        <span
          key={index}
          className={checked ? 'homeworkCardCheck homeworkCardCheckOn' : 'homeworkCardCheck'}
          aria-hidden="true"
        />,
      );
      return;
    }
    if (node.classList?.contains('homeworkEditorHeading')) {
      output.push(
        <span key={index} className="homeworkCardHeading">
          {children}
        </span>,
      );
      return;
    }
    if (BOLD_TAGS.has(node.tagName)) {
      output.push(<b key={index}>{children}</b>);
      return;
    }
    if (ITALIC_TAGS.has(node.tagName)) {
      output.push(<i key={index}>{children}</i>);
      return;
    }
    output.push(<Fragment key={index}>{children}</Fragment>);
  });
  flushPhotos();
  return output;
}

export default function HomeworkRichText({
  html,
  attachments = [],
  onOpenImage,
  onDownloadAttachment,
}) {
  const content = useMemo(() => {
    if (!html) return null;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const byId = new Map(attachments.map((attachment) => [attachment.id, attachment]));
    return renderNodes(doc.body.childNodes, byId, onOpenImage, onDownloadAttachment);
  }, [html, attachments, onOpenImage, onDownloadAttachment]);

  return content;
}
