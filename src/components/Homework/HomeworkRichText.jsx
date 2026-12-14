import { Fragment, useMemo } from 'react';
import { IconPaperclip } from '@tabler/icons-react';
import HomeworkImage from './HomeworkImage.jsx';

const BOLD_TAGS = new Set(['B', 'STRONG']);
const ITALIC_TAGS = new Set(['I', 'EM']);

// Разметку хранит только редактор, поэтому из html берём ровно то, что он умеет
// показать: жирный, курсив, заголовок-строку, чекбокс чеклиста и вложения.
// Всё остальное разворачивается в свои дочерние узлы или отбрасывается.
function renderNodes(nodes, byId, onOpenImage, onDownloadAttachment) {
  return Array.from(nodes).map((node, index) => {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue;
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const children = renderNodes(node.childNodes, byId, onOpenImage, onDownloadAttachment);
    if (node.tagName === 'BR') return <br key={index} />;
    const attachment = node.dataset?.attachmentId ? byId.get(node.dataset.attachmentId) : null;
    if (node.dataset?.attachmentId) {
      if (!attachment) return null;
      if (attachment.type?.startsWith('image/')) {
        return (
          <HomeworkImage
            key={index}
            attachment={attachment}
            onOpen={onOpenImage}
            inline
          />
        );
      }
      return (
        <button
          key={index}
          type="button"
          className="homeworkInlineFile"
          title={attachment.name}
          onClick={() => onDownloadAttachment?.(attachment)}
        >
          <IconPaperclip size={12} />
          <span className="homeworkFileName">{attachment.name}</span>
        </button>
      );
    }
    if (node.classList?.contains('homeworkEditorCheck')) {
      const checked = node.dataset.checked === 'true';
      return (
        <span
          key={index}
          className={checked ? 'homeworkCardCheck homeworkCardCheckOn' : 'homeworkCardCheck'}
          aria-hidden="true"
        />
      );
    }
    if (node.classList?.contains('homeworkEditorHeading')) {
      return (
        <span key={index} className="homeworkCardHeading">
          {children}
        </span>
      );
    }
    if (BOLD_TAGS.has(node.tagName)) return <b key={index}>{children}</b>;
    if (ITALIC_TAGS.has(node.tagName)) return <i key={index}>{children}</i>;
    return <Fragment key={index}>{children}</Fragment>;
  });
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
