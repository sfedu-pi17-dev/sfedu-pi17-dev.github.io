import { IconPaperclip } from '@tabler/icons-react';
import { Fragment, type ReactNode, useMemo } from 'react';

import type { Attachment } from '@/pkg/types';

import { normalizeStoredHtml } from './legacyMarkup';
import RecordsPhotoStrip from './RecordsPhotoStrip.jsx';

const BOLD_TAGS = new Set(['B', 'STRONG']);
const ITALIC_TAGS = new Set(['I', 'EM']);
// Невидимые символы, которыми редактор держит курсор между вложениями.
const CARET_PAD = '\u200B';

// Разметку хранит только редактор, поэтому из html берём ровно то, что он умеет
// показать: жирный, курсив, заголовок-строку, чекбокс чеклиста и вложения.
// Всё остальное разворачивается в свои дочерние узлы или отбрасывается.
// Идущие подряд фото собираются в одну карусель.
function renderNodes(
  nodes: ArrayLike<ChildNode>,
  byId: Map<string, Attachment>,
  onOpenImage?: (attachment: Attachment, photos: Attachment[]) => void,
  onDownloadAttachment?: (attachment: Attachment) => void,
): ReactNode[] {
  const output: ReactNode[] = [];
  let photos: Attachment[] = [];
  const flushPhotos = () => {
    if (!photos.length) return;
    output.push(
      <RecordsPhotoStrip
        key={`photos-${output.length}`}
        attachments={photos}
        onOpenImage={onOpenImage}
      />,
    );
    photos = [];
  };

  Array.from(nodes).forEach((node, index) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.nodeValue ?? '';
      if (!value.replaceAll(CARET_PAD, '')) return;
      flushPhotos();
      output.push(value);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as HTMLElement;
    const attachment = element.dataset?.attachmentId
      ? byId.get(element.dataset.attachmentId)
      : null;
    if (element.dataset?.attachmentId) {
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
          className="recordsInlineFile"
          title={attachment.name}
          onClick={() => onDownloadAttachment?.(attachment)}
        >
          <IconPaperclip size={12} />
          <span className="recordsFileName">{attachment.name}</span>
        </button>,
      );
      return;
    }
    flushPhotos();
    const children = renderNodes(element.childNodes, byId, onOpenImage, onDownloadAttachment);
    if (element.tagName === 'BR') {
      output.push(<br key={index} />);
      return;
    }
    if (element.classList?.contains('recordsEditorCheck')) {
      const checked = element.dataset.checked === 'true';
      output.push(
        <span
          key={index}
          className={checked ? 'recordsCardCheck recordsCardCheckOn' : 'recordsCardCheck'}
          aria-hidden="true"
        />,
      );
      return;
    }
    if (element.classList?.contains('recordsEditorHeading')) {
      output.push(
        <span key={index} className="recordsCardHeading">
          {children}
        </span>,
      );
      return;
    }
    if (BOLD_TAGS.has(element.tagName)) {
      output.push(<b key={index}>{children}</b>);
      return;
    }
    if (ITALIC_TAGS.has(element.tagName)) {
      output.push(<i key={index}>{children}</i>);
      return;
    }
    output.push(<Fragment key={index}>{children}</Fragment>);
  });
  flushPhotos();
  return output;
}

type RecordsRichTextProps = {
  html?: string;
  attachments?: Attachment[];
  onOpenImage?: (attachment: Attachment, photos: Attachment[]) => void;
  onDownloadAttachment?: (attachment: Attachment) => void;
};

export default function RecordsRichText({
  html,
  attachments = [],
  onOpenImage,
  onDownloadAttachment,
}: RecordsRichTextProps) {
  const content = useMemo(() => {
    if (!html) return null;
    const doc = new DOMParser().parseFromString(normalizeStoredHtml(html), 'text/html');
    const byId = new Map(attachments.map((attachment) => [attachment.id, attachment]));
    return renderNodes(doc.body.childNodes, byId, onOpenImage, onDownloadAttachment);
  }, [html, attachments, onOpenImage, onDownloadAttachment]);

  return content;
}
