import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionIcon, Group, Modal } from '@mantine/core';
import {
  IconArrowLeft,
  IconCalendarEvent,
  IconCheck,
  IconPaperclip,
  IconPhoto,
} from '@tabler/icons-react';
import { loadHomeworkFile } from '@/pkg/storage.js';
import { attachmentsOf, noteSegments } from '@/pkg/homework.js';

// Невидимый символ после чипа: без него в конце пустого блока некуда поставить
// курсор, чтобы продолжить печатать после вложения. При сохранении он вырезается.
const CARET_PAD = '\u200B';

// На телефоне движение пальца по чипу — это прокрутка, поэтому перенос
// начинается с удержания; на десктопе достаточно сдвинуть мышь.
const DRAG_HOLD_MS = 320;
const DRAG_MOVE_PX = 8;

const ICON_ATTRS =
  'xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const PAPERCLIP_ICON = `<svg ${ICON_ATTRS}><path d="M15 7l-6.5 6.5a1.5 1.5 0 0 0 3 3l6.5 -6.5a3 3 0 0 0 -6 -6l-6.5 6.5a4.5 4.5 0 0 0 6 6l6.5 -6.5" /></svg>`;
const CROSS_ICON = `<svg ${ICON_ATTRS}><path d="M18 6l-12 12" /><path d="M6 6l12 12" /></svg>`;

function makeId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isImageAttachment(attachment) {
  return typeof attachment?.type === 'string' && attachment.type.startsWith('image/');
}

// «дд.мм.гг» — как в плейсхолдере; год из yyyy-mm-dd просто укорачиваем.
function formatDeadlineShort(value) {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day) return '';
  return `${day}.${month}.${year.slice(-2)}`;
}

function revokeUrls(urls) {
  for (const url of urls) URL.revokeObjectURL(url);
  urls.clear();
}

function createRemoveButton(className, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.dataset.attachmentRemove = '';
  button.setAttribute('aria-label', label);
  button.innerHTML = CROSS_ICON;
  return button;
}

// Чип вложения — неделимая (contenteditable=false) часть текста: его можно
// поставить в любое место потока, но нельзя случайно отредактировать по буквам.
function createAttachmentElement(record) {
  const { metadata, url } = record;
  const image = isImageAttachment(metadata);
  const element = document.createElement('span');
  element.dataset.attachmentId = metadata.id;
  element.contentEditable = 'false';
  element.className = image
    ? 'homeworkEditorChip homeworkEditorPhoto'
    : 'homeworkEditorChip homeworkEditorFile';
  if (image) {
    const img = document.createElement('img');
    img.alt = metadata.name;
    img.draggable = false;
    if (url) img.src = url;
    element.appendChild(img);
    element.appendChild(
      createRemoveButton('homeworkEditorPhotoRemove', `Удалить фото ${metadata.name}`),
    );
    return element;
  }
  const icon = document.createElement('span');
  icon.className = 'homeworkEditorFileIcon';
  icon.innerHTML = PAPERCLIP_ICON;
  element.appendChild(icon);
  const name = document.createElement('span');
  name.className = 'homeworkEditorChipName';
  name.textContent = metadata.name;
  element.appendChild(name);
  element.appendChild(
    createRemoveButton('homeworkEditorChipRemove', `Удалить файл ${metadata.name}`),
  );
  return element;
}

function syncBodyState(body) {
  if (!body) return false;
  const hasText = Boolean(body.textContent.replaceAll(CARET_PAD, '').trim());
  const hasAttachments = Boolean(body.querySelector('[data-attachment-id]'));
  body.classList.toggle('homeworkEditorBodyEmpty', !hasText && !hasAttachments);
  return hasText;
}

function fillBody(body, item, store) {
  body.innerHTML = '';
  for (const segment of noteSegments(item)) {
    if (segment.type === 'text') {
      body.appendChild(document.createTextNode(segment.text));
      continue;
    }
    const attachment = segment.attachment;
    const record = { metadata: attachment, url: null, blob: null, isNew: false };
    store.set(attachment.id, record);
    body.appendChild(createAttachmentElement(record));
    body.appendChild(document.createTextNode(CARET_PAD));
  }
}

function loadAttachmentImages(body, store, urls) {
  for (const [id, record] of store) {
    if (!isImageAttachment(record.metadata)) continue;
    loadHomeworkFile(id).then((file) => {
      if (!file?.blob || store.get(id) !== record || !body.isConnected) return;
      const url = URL.createObjectURL(file.blob);
      record.url = url;
      urls.add(url);
      const element = [...body.querySelectorAll('[data-attachment-id]')].find(
        (node) => node.dataset.attachmentId === id,
      );
      const img = element?.querySelector('img');
      if (img) img.src = url;
    });
  }
}

// Разные браузеры вставляют перевод строки по-разному: Chrome/Safari — <div>
// или <br>, поэтому блоки тоже считаются границей строки, иначе на телефоне
// «первая↵вторая» сохранилось бы слитно.
const BLOCK_TAGS = new Set(['DIV', 'P', 'LI', 'BLOCKQUOTE']);

// Текст и вложения читаются в том порядке, в котором стоят в DOM: offset вложения
// — длина уже пройденного текста без служебных символов.
function readBody(body, store) {
  let text = '';
  const found = [];
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.nodeValue.replaceAll(CARET_PAD, '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const attachmentId = node.dataset?.attachmentId;
    if (attachmentId) {
      const record = store.get(attachmentId);
      if (record) found.push({ ...record.metadata, offset: text.length });
      return;
    }
    if (node.tagName === 'BR') {
      text += '\n';
      return;
    }
    if (BLOCK_TAGS.has(node.tagName)) {
      if (text && !text.endsWith('\n')) text += '\n';
      for (const child of node.childNodes) walk(child);
      if (!text.endsWith('\n')) text += '\n';
      return;
    }
    for (const child of node.childNodes) walk(child);
  };
  walk(body);
  const leading = text.length - text.trimStart().length;
  const trimmed = text.trim();
  const attachments = found.map((attachment) => ({
    ...attachment,
    offset: Math.max(0, Math.min(trimmed.length, attachment.offset - leading)),
  }));
  return { text: trimmed, attachments };
}

// Точка вставки под пальцем или курсором. Внутри чипа курсор не нужен: вложение —
// неделимый блок, поэтому точка заменяется на позицию перед ним или после него.
function pointRange(x, y) {
  if (typeof document.caretRangeFromPoint === 'function') {
    return document.caretRangeFromPoint(x, y);
  }
  if (typeof document.caretPositionFromPoint === 'function') {
    const position = document.caretPositionFromPoint(x, y);
    if (!position) return null;
    const range = document.createRange();
    range.setStart(position.offsetNode, position.offset);
    range.collapse(true);
    return range;
  }
  return null;
}

function dropRangeAt(body, x, y) {
  const bodyRect = body.getBoundingClientRect();
  const edge = document.createRange();
  if (y < bodyRect.top) {
    edge.setStart(body, 0);
    edge.collapse(true);
    return edge;
  }
  if (y > bodyRect.bottom) {
    edge.selectNodeContents(body);
    edge.collapse(false);
    return edge;
  }
  const range = pointRange(x, y);
  if (!range || !body.contains(range.startContainer)) return null;
  const element =
    range.startContainer.nodeType === Node.ELEMENT_NODE
      ? range.startContainer
      : range.startContainer.parentElement;
  const chip = element?.closest('[data-attachment-id]');
  if (chip) {
    const chipRect = chip.getBoundingClientRect();
    if (y < chipRect.top + chipRect.height / 2) range.setStartBefore(chip);
    else range.setStartAfter(chip);
    range.collapse(true);
    return range;
  }
  const node = range.startContainer;
  if (node.nodeType === Node.TEXT_NODE) {
    // Вложение — блок, поэтому точку внутри абзаца притягиваем к его границе:
    // иначе чип разрывал бы слово на две строки. Верхняя половина строки —
    // перед абзацем, нижняя — после.
    const { rect } = rangeLine(range, body);
    const value = node.nodeValue;
    let offset;
    if (y < rect.top + rect.height / 2) {
      const prev = value.lastIndexOf('\n', range.startOffset - 1);
      offset = prev === -1 ? 0 : prev + 1;
    } else {
      const next = value.indexOf('\n', range.startOffset);
      offset = next === -1 ? value.length : next;
    }
    range.setStart(node, offset);
  }
  range.collapse(true);
  return range;
}

function nodeRect(node) {
  if (node?.nodeType === Node.ELEMENT_NODE) {
    const rect = node.getBoundingClientRect();
    return rect.height ? rect : null;
  }
  if (node?.nodeType === Node.TEXT_NODE) {
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (rect.height) return rect;
    }
  }
  return null;
}

// У пустого range в конце строки getBoundingClientRect может быть нулевым,
// поэтому линия-указатель ищет подходящий прямоугольник с запасом. side говорит,
// рисовать линию над целью (перед) или под ней (после).
function rangeLine(range, body) {
  for (const rect of range.getClientRects()) {
    if (rect.height) return { rect, side: 'before' };
  }
  const node = range.startContainer;
  // Range между детьми тела (например, перед чипом) не имеет своего
  // прямоугольника — берём прямоугольник соседнего видимого узла.
  if (node.nodeType === Node.ELEMENT_NODE) {
    const after = nodeRect(node.childNodes[range.startOffset]);
    if (after) return { rect: after, side: 'before' };
    const before = nodeRect(node.childNodes[range.startOffset - 1]);
    if (before) return { rect: before, side: 'after' };
  }
  const rect = nodeRect(node);
  if (rect) return { rect, side: 'before' };
  const bodyRect = body.getBoundingClientRect();
  return { rect: { top: bodyRect.top, bottom: bodyRect.top, height: 20 }, side: 'before' };
}

// Редактор задания — страница как в заметках: крупный заголовок, мета-строка
// дедлайна и тело прямо на фоне, без карточки и подписей-полей.
export default function HomeworkNoteEditor({ opened, item, onSave, onClose }) {
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [deadlineFocused, setDeadlineFocused] = useState(false);
  const [bodyHasText, setBodyHasText] = useState(false);
  const [bodyReady, setBodyReady] = useState(false);

  const bodyRef = useRef(null);
  // Mantine монтирует содержимое модалки не в тот же коммит, в котором opened
  // становится true, поэтому заполнять тело можно только после появления ref.
  const attachBody = useCallback((node) => {
    bodyRef.current = node;
    setBodyReady(Boolean(node));
  }, []);
  const photoInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const savedRangeRef = useRef(null);
  const dragRef = useRef(null);
  const storeRef = useRef(new Map());
  const urlsRef = useRef(new Set());
  const initializedRef = useRef(null);

  useEffect(() => {
    if (!opened) {
      initializedRef.current = null;
      return;
    }
    if (!bodyReady) return;
    const key = item?.id || 'new';
    if (initializedRef.current === key) return;
    const body = bodyRef.current;
    if (!body) return;
    initializedRef.current = key;
    revokeUrls(urlsRef.current);
    storeRef.current.clear();
    savedRangeRef.current = null;
    setTitle(item?.title || '');
    setDeadline(item?.deadline || '');
    setDeadlineFocused(false);
    fillBody(body, item, storeRef.current);
    loadAttachmentImages(body, storeRef.current, urlsRef.current);
    setBodyHasText(syncBodyState(body));
  }, [opened, item, bodyReady]);

  // Позиция курсора запоминается на каждое изменение выделения: нажатие на
  // кнопку «Фото»/«Файл» уводит фокус из тела, но вставка должна попасть туда,
  // где пользователь печатал.
  useEffect(() => {
    if (!opened) return undefined;
    const remember = () => {
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (bodyRef.current?.contains(range.startContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    };
    document.addEventListener('selectionchange', remember);
    return () => document.removeEventListener('selectionchange', remember);
  }, [opened]);

  useEffect(
    () => () => {
      revokeUrls(urlsRef.current);
    },
    [],
  );

  const refreshBody = () => setBodyHasText(syncBodyState(bodyRef.current));

  const stopDrag = () => {
    const drag = dragRef.current;
    if (!drag) return;
    clearTimeout(drag.timer);
    drag.clone?.remove();
    drag.line?.remove();
    drag.chip?.classList.remove('homeworkEditorChipGhost');
    bodyRef.current?.classList.remove('homeworkEditorDragging');
    dragRef.current = null;
  };

  const moveDrag = (drag, x, y) => {
    drag.lastX = x;
    drag.lastY = y;
    if (drag.clone) {
      drag.clone.style.left = `${x - drag.offsetX}px`;
      drag.clone.style.top = `${y - drag.offsetY}px`;
    }
    const body = bodyRef.current;
    if (!body) return;
    // Копия висит ровно под пальцем; прячем её на время поиска точки вставки,
    // чтобы caretRangeFromPoint не попал в неё вместо текста.
    if (drag.clone) drag.clone.style.visibility = 'hidden';
    const range = dropRangeAt(body, x, y);
    if (drag.clone) drag.clone.style.visibility = '';
    drag.range = range;
    const line = drag.line;
    if (!line) return;
    if (!range) {
      line.style.display = 'none';
      return;
    }
    const { rect, side } = rangeLine(range, body);
    const bodyRect = body.getBoundingClientRect();
    line.style.display = 'block';
    line.style.left = `${bodyRect.left}px`;
    line.style.top = `${(side === 'after' ? rect.bottom : rect.top) - 1}px`;
    line.style.width = `${bodyRect.width}px`;
  };

  const beginDrag = (drag, x, y) => {
    const body = bodyRef.current;
    const chip = drag.chip;
    if (!body || !chip) return;
    clearTimeout(drag.timer);
    drag.timer = null;
    const rect = chip.getBoundingClientRect();
    drag.started = true;
    drag.offsetX = rect.width / 2;
    drag.offsetY = rect.height / 2;
    const clone = chip.cloneNode(true);
    clone.classList.add('homeworkEditorChipClone');
    clone.setAttribute('aria-hidden', 'true');
    for (const button of clone.querySelectorAll('[data-attachment-remove]')) button.remove();
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    document.body.appendChild(clone);
    drag.clone = clone;
    chip.classList.add('homeworkEditorChipGhost');
    const line = document.createElement('div');
    line.className = 'homeworkEditorDropLine';
    document.body.appendChild(line);
    drag.line = line;
    body.classList.add('homeworkEditorDragging');
    try {
      body.setPointerCapture(drag.pointerId);
    } catch {
      // Без захвата перенос просто закончится, когда палец покинет тело.
    }
    moveDrag(drag, x, y);
  };

  const finishDrag = (drag, x, y) => {
    const body = bodyRef.current;
    const chip = drag.chip;
    moveDrag(drag, x, y);
    const range = drag.range;
    stopDrag();
    if (!body || !chip || !range) return;
    range.deleteContents();
    range.insertNode(chip);
    body.focus({ preventScroll: true });
    const caret = document.createRange();
    caret.setStartAfter(chip);
    caret.collapse(true);
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(caret);
    }
    savedRangeRef.current = caret.cloneRange();
    refreshBody();
  };

  const handleBodyPointerDown = (event) => {
    const chip = event.target.closest?.('[data-attachment-id]');
    if (!chip || !bodyRef.current?.contains(chip)) return;
    // Крестик удаления — обычная кнопка, а не ручка переноса.
    if (event.target.closest('[data-attachment-remove]')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    stopDrag();
    const drag = {
      chip,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      started: false,
      timer: null,
      clone: null,
      line: null,
      range: null,
    };
    dragRef.current = drag;
    if (event.pointerType === 'mouse') {
      // Иначе браузер начнёт выделять текст прямо из чипа.
      event.preventDefault();
      return;
    }
    drag.timer = setTimeout(() => {
      drag.timer = null;
      if (dragRef.current === drag && !drag.started) {
        beginDrag(drag, drag.lastX, drag.lastY);
      }
    }, DRAG_HOLD_MS);
  };

  const handleBodyPointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    if (!drag.started) {
      const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (moved <= DRAG_MOVE_PX) return;
      if (drag.timer || event.pointerType !== 'mouse') {
        // Палец пошёл раньше, чем сработало удержание: это прокрутка.
        clearTimeout(drag.timer);
        dragRef.current = null;
        return;
      }
      beginDrag(drag, event.clientX, event.clientY);
      return;
    }
    event.preventDefault();
    moveDrag(drag, event.clientX, event.clientY);
  };

  const handleBodyPointerUp = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    clearTimeout(drag.timer);
    if (!drag.started) {
      dragRef.current = null;
      return;
    }
    event.preventDefault();
    finishDrag(drag, event.clientX, event.clientY);
  };

  const handleBodyPointerCancel = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    stopDrag();
  };

  // React навешивает touchmove пассивно, поэтому preventDefault там не сработает.
  // Свой непассивный слушатель гасит прокрутку только после начала переноса:
  // до удержания тело должно скроллиться как обычно.
  useEffect(() => {
    if (!bodyReady) return undefined;
    const body = bodyRef.current;
    if (!body) return undefined;
    const handleTouchMove = (event) => {
      if (dragRef.current?.started) event.preventDefault();
    };
    body.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => body.removeEventListener('touchmove', handleTouchMove);
  }, [bodyReady]);

  useEffect(
    () => () => {
      const drag = dragRef.current;
      if (!drag) return;
      clearTimeout(drag.timer);
      drag.clone?.remove();
      drag.line?.remove();
      drag.chip?.classList.remove('homeworkEditorChipGhost');
      bodyRef.current?.classList.remove('homeworkEditorDragging');
      dragRef.current = null;
    },
    [],
  );

  const insertNodes = (nodes) => {
    const body = bodyRef.current;
    if (!body) return;
    const selection = window.getSelection();
    // Живое выделение актуальнее запомненного, когда фокус ещё в теле (Enter,
    // вставка из буфера); после клика по кнопке «Фото»/«Файл» оно уже снаружи.
    // Снимаем его до focus(): focus мог бы переставить курсор в начало тела.
    let range = null;
    if (selection?.rangeCount) {
      const current = selection.getRangeAt(0);
      if (body.contains(current.startContainer)) range = current;
    }
    if (!range) range = savedRangeRef.current;
    if (range && !body.contains(range.startContainer)) range = null;
    body.focus({ preventScroll: true });
    // Вставка внутри чипа разорвала бы его; в таком случае дописываем в конец.
    const anchor = range?.startContainer;
    const anchorElement =
      anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement;
    if (anchorElement?.closest('[data-attachment-id]')) range = null;
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(body);
      range.collapse(false);
    }
    range.deleteContents();
    const fragment = document.createDocumentFragment();
    const last = nodes[nodes.length - 1];
    for (const node of nodes) fragment.appendChild(node);
    range.insertNode(fragment);
    if (last) {
      // Курсор внутри текстового узла стабильнее, чем «после узла»: Chrome может
      // нормализовать его обратно за <br>, и следующий символ окажется выше.
      if (last.nodeType === Node.TEXT_NODE) {
        range.setStart(last, last.nodeValue.length);
      } else {
        range.setStartAfter(last);
      }
      range.collapse(true);
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      savedRangeRef.current = range.cloneRange();
    }
    refreshBody();
  };

  // Текстовый узел с «\n» браузер схлопывает и при наборе возвращает курсор
  // перед ним, поэтому строки разделяем настоящими <br>.
  const makeTextNodes = (value) => {
    const nodes = [];
    value.split('\n').forEach((line, index) => {
      if (index > 0) nodes.push(document.createElement('br'));
      if (line) nodes.push(document.createTextNode(line));
    });
    return nodes;
  };

  const insertText = (value) => {
    const nodes = makeTextNodes(value);
    if (nodes.length) insertNodes(nodes);
  };

  const insertFiles = (files) => {
    const nodes = [];
    for (const file of files) {
      const metadata = {
        id: makeId(),
        name: file.name,
        type: file.type || '',
        size: file.size || 0,
      };
      const record = { metadata, blob: file, isNew: true, url: null };
      if (isImageAttachment(metadata)) {
        record.url = URL.createObjectURL(file);
        urlsRef.current.add(record.url);
      }
      storeRef.current.set(metadata.id, record);
      nodes.push(createAttachmentElement(record), document.createTextNode(CARET_PAD));
    }
    insertNodes(nodes);
  };

  const handleFilesPicked = (event) => {
    const picked = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (picked.length) insertFiles(picked);
  };

  const pickFiles = (input) => {
    if (!input) return;
    input.value = '';
    input.click();
  };

  const handleBodyInput = () => refreshBody();

  const handleBodyKeyDown = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    // Невидимый символ после <br> — точка опоры для курсора на новой строке.
    insertNodes([document.createElement('br'), document.createTextNode(CARET_PAD)]);
  };

  const handleBodyPaste = (event) => {
    event.preventDefault();
    const pasted = event.clipboardData?.getData('text/plain') || '';
    if (pasted) insertText(pasted);
  };

  // Долгое нажатие на фото на телефоне иначе открыло бы системное меню
  // «сохранить изображение» прямо во время переноса.
  const handleBodyContextMenu = (event) => {
    if (event.target.closest?.('[data-attachment-id]')) event.preventDefault();
  };

  const handleBodyClick = (event) => {
    const removeButton = event.target.closest?.('[data-attachment-remove]');
    if (!removeButton) return;
    event.preventDefault();
    event.stopPropagation();
    const chip = removeButton.closest('[data-attachment-id]');
    if (!chip) return;
    storeRef.current.delete(chip.dataset.attachmentId);
    chip.remove();
    refreshBody();
  };

  const handleSave = () => {
    const body = bodyRef.current;
    if (!body) return;
    const { text, attachments } = readBody(body, storeRef.current);
    const trimmedTitle = title.trim();
    if (!trimmedTitle && !text) return;
    const kept = new Set(attachments.map((attachment) => attachment.id));
    const removedFileIds = attachmentsOf(item)
      .map((attachment) => attachment.id)
      .filter((id) => !kept.has(id));
    const newFiles = attachments
      .map((attachment) => {
        const record = storeRef.current.get(attachment.id);
        return record?.isNew && record.blob ? { ...attachment, blob: record.blob } : null;
      })
      .filter(Boolean);
    onSave({ title: trimmedTitle, text, deadline, attachments }, newFiles, removedFileIds);
  };

  const canSave = bodyHasText || Boolean(title.trim());

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      fullScreen
      withCloseButton={false}
      // Отдельная страница с нативной навигацией: тот же въезд справа, что у
      // экрана ДЗ и архива.
      transitionProps={{ transition: 'slide-left', duration: 250 }}
      title={
        <Group justify="space-between" wrap="nowrap" w="100%">
          <ActionIcon
            variant="subtle"
            color="gray"
            size={36}
            onClick={onClose}
            aria-label="Назад"
          >
            <IconArrowLeft size={22} />
          </ActionIcon>
          {/* Сохранение — галочкой в шапке, как в заметках: большой кнопке внизу
              не хватает места, когда открыта клавиатура. */}
          <ActionIcon
            variant="subtle"
            color="blue"
            size={36}
            onClick={handleSave}
            disabled={!canSave}
            aria-label="Сохранить"
          >
            <IconCheck size={24} />
          </ActionIcon>
        </Group>
      }
      classNames={{
        content: 'homeworkScreenContent homeworkPinnedContent homeworkEditorScreenContent',
        header: 'homeworkScreenHeader',
        body: 'homeworkScreenBody homeworkPinnedBody',
      }}
    >
      <div className="homeworkPinnedLayout">
        {/* Mantine фокусит первый элемент модалки. Якорь с tabIndex=-1 принимает
            этот автофокус вместо поля: клавиатура не всплывает сама, а «Enter»
            не срабатывает на кнопке «Назад». */}
        <div className="homeworkEditorFocusAnchor" data-autofocus tabIndex={-1} />
        <div className="homeworkPinnedScroll">
          <div className="homeworkEditor">
            <input
              className="homeworkEditorTitle"
              placeholder="Заголовок"
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
              aria-label="Заголовок"
            />
            <div
              className={
                deadline || deadlineFocused
                  ? 'homeworkEditorDeadlineWrap homeworkEditorDeadlineActive'
                  : 'homeworkEditorDeadlineWrap'
              }
            >
              {/* Место под иконку зарезервировано всегда: при появлении календаря
                  строка не дёргается и не смещается. */}
              <span className="homeworkEditorDeadline">
                <span>
                  {deadline ? `Дедлайн: ${formatDeadlineShort(deadline)}` : 'Дедлайн: дд.мм.гг'}
                </span>
                <span className="homeworkEditorDeadlineIcon" aria-hidden="true">
                  <IconCalendarEvent size={14} />
                </span>
              </span>
              {/* Прозрачный нативный date-инпут поверх строки: на телефоне сам
                  открывает системный календарь, своего пикера не держим. */}
              <input
                type="date"
                className="homeworkEditorDateInput"
                value={deadline}
                onChange={(event) => setDeadline(event.currentTarget.value)}
                onFocus={() => setDeadlineFocused(true)}
                onBlur={() => setDeadlineFocused(false)}
                aria-label="Дедлайн"
              />
            </div>
            <div
              ref={attachBody}
              className="homeworkEditorBody"
              contentEditable
              suppressContentEditableWarning
              role="textbox"
              aria-multiline="true"
              aria-label="Текст задания"
              data-placeholder="Текст задания…"
              onInput={handleBodyInput}
              onKeyDown={handleBodyKeyDown}
              onPaste={handleBodyPaste}
              onPointerDown={handleBodyPointerDown}
              onPointerMove={handleBodyPointerMove}
              onPointerUp={handleBodyPointerUp}
              onPointerCancel={handleBodyPointerCancel}
              onClick={handleBodyClick}
              onContextMenu={handleBodyContextMenu}
            />
          </div>
        </div>
        {/* Панель вложений плавает над клавиатурой: страница привязана к
            visualViewport, поэтому панель остаётся видимой при вводе. */}
        <div className="homeworkEditorToolbar">
          <button
            type="button"
            className="homeworkEditorTool"
            onClick={() => pickFiles(photoInputRef.current)}
          >
            <IconPhoto size={20} />
            Фото
          </button>
          <button
            type="button"
            className="homeworkEditorTool"
            onClick={() => pickFiles(fileInputRef.current)}
          >
            <IconPaperclip size={20} />
            Файл
          </button>
        </div>
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={handleFilesPicked}
        />
        <input ref={fileInputRef} type="file" multiple hidden onChange={handleFilesPicked} />
      </div>
    </Modal>
  );
}
