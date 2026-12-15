import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActionIcon, Group, Modal, SegmentedControl } from '@mantine/core';
import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconArrowLeft,
  IconBold,
  IconCalendarEvent,
  IconChecklist,
  IconH1,
  IconItalic,
  IconPaperclip,
  IconPhoto,
} from '@tabler/icons-react';
import { loadRecordFile } from '@/pkg/storage.js';
import {
  ITEM_KIND_NOTE,
  ITEM_KIND_TASK,
  attachmentsOf,
  itemKind,
  noteSegments,
} from '@/pkg/records.js';
import { normalizeStoredHtml } from './legacyMarkup.js';

// Невидимый символ после чипа: без него в конце пустого блока некуда поставить
// курсор, чтобы продолжить печатать после вложения. При сохранении он вырезается.
const CARET_PAD = '\u200B';

// Классы разметки, которую понимает и редактор, и карточка (RecordsRichText).
const HEADING_CLASS = 'recordsEditorHeading';
const CHECK_CLASS = 'recordsEditorCheck';

// На телефоне движение пальца по чипу — это прокрутка, поэтому перенос
// начинается с удержания; на десктопе достаточно сдвинуть мышь.
const DRAG_HOLD_MS = 320;
const DRAG_MOVE_PX = 8;

// История правок живёт только пока открыт редактор: выход из него очищает и
// стек, и сами снимки. Соседние нажатия в одном поле склеиваются в одно действие.
const HISTORY_LIMIT = 30;
const HISTORY_COALESCE_MS = 700;

// Отладка перехода: множитель для всех длительностей и задержек. 1 — обычная
// скорость, 10 — замедление в 10 раз, чтобы разобрать движение по кадрам.
const ANIMATION_SLOWDOWN = 1;

// Тайминги перехода (мс, до умножения на замедление). Фазы идут строго друг за
// другом, поэтому задержки складываются из длительностей предыдущих шагов.
const SWAP_MS = 10;
const LIST_FADE_MS = 160;
const MOVE_MS = 260;
const CONTENT_LAG_MS = 130;
const CONTENT_FADE_MS = 140;

// Умножает время, сохраняя порядок шагов: задержки и длительности замедляются
// вместе, иначе последовательность фаз перехода разъедется.
function slowTiming(options) {
  if (ANIMATION_SLOWDOWN === 1) return options;
  return {
    ...options,
    duration: options.duration * ANIMATION_SLOWDOWN,
    ...(options.delay ? { delay: options.delay * ANIMATION_SLOWDOWN } : {}),
  };
}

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

function prefersReducedMotion() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function findEditorContent(body) {
  return body?.closest('.recordsEditorScreenContent') || null;
}

function elementRect(element) {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return rect.width ? { left: rect.left, top: rect.top, width: rect.width } : null;
}

// Карточка задания в списке: по id для существующего, по тексту — для нового,
// у которого на момент закрытия ещё нет id.
function cardTitleElement(id, text) {
  if (id) {
    const card = document.querySelector(`[data-note-id="${id}"]`);
    const element = card?.querySelector('.recordsTitle, .recordsText');
    if (element) return element;
  }
  if (!text) return null;
  for (const card of document.querySelectorAll('[data-note-id]')) {
    const element = card.querySelector('.recordsTitle, .recordsText');
    if (element && element.textContent.trim() === text) return element;
  }
  return null;
}

// Копия заголовка, которая летит между карточкой и страницей редактора. Живёт
// в body поверх модалки: фон страницы проявляется отдельно и не гасит её.
function makeFlyTitle(rect, text, style) {
  const element = document.createElement('div');
  element.className = 'recordsEditorFlyTitle';
  element.textContent = text;
  element.style.left = `${rect.left}px`;
  element.style.top = `${rect.top}px`;
  element.style.width = `${rect.width}px`;
  element.style.fontSize = `${style.fontSize}px`;
  element.style.fontWeight = style.fontWeight;
  element.style.lineHeight = style.lineHeight || '';
  // Масштаб считаем от левого верхнего угла: тогда left/top цели задают место,
  // куда приезжает угол копии, и совпадение с заголовком остаётся точным.
  element.style.transformOrigin = '0 0';
  document.body.appendChild(element);
  return element;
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
    ? 'recordsEditorChip recordsEditorPhoto'
    : 'recordsEditorChip recordsEditorFile';
  if (image) {
    const img = document.createElement('img');
    img.alt = metadata.name;
    img.draggable = false;
    if (url) img.src = url;
    element.appendChild(img);
    element.appendChild(
      createRemoveButton('recordsEditorPhotoRemove', `Удалить фото ${metadata.name}`),
    );
    return element;
  }
  const icon = document.createElement('span');
  icon.className = 'recordsEditorFileIcon';
  icon.innerHTML = PAPERCLIP_ICON;
  element.appendChild(icon);
  const name = document.createElement('span');
  name.className = 'recordsEditorChipName';
  name.textContent = metadata.name;
  element.appendChild(name);
  element.appendChild(
    createRemoveButton('recordsEditorChipRemove', `Удалить файл ${metadata.name}`),
  );
  return element;
}

function syncBodyState(body) {
  if (!body) return false;
  const hasText = Boolean(body.textContent.replaceAll(CARET_PAD, '').trim());
  const hasAttachments = Boolean(body.querySelector('[data-attachment-id]'));
  const hasChecks = Boolean(body.querySelector(`.${CHECK_CLASS}`));
  body.classList.toggle('recordsEditorBodyEmpty', !hasText && !hasAttachments && !hasChecks);
  return hasText;
}

// Форматирование хранится в разметке тела (html), а не в плоском text: text
// остаётся для превью и поиска, html — для редактора и карточки. Вложения в
// html лежат пустыми заглушками с id, настоящие чипы (с картинкой и крестиком)
// собираются при открытии — blob-URL в хранилище всё равно не переживут.
const ALLOWED_BODY_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'BR', 'SPAN']);

function serializeBody(body) {
  if (!body) return '';
  const clone = body.cloneNode(true);
  for (const chip of clone.querySelectorAll('[data-attachment-id]')) {
    const placeholder = document.createElement('span');
    placeholder.dataset.attachmentId = chip.dataset.attachmentId;
    chip.replaceWith(placeholder);
  }
  return clone.innerHTML;
}

// Хранится только наша разметка, но лишнее (например, случайно попавший при
// вставке элемент) вырезаем: неизвестные теги разворачиваем, атрибуты чистим.
function sanitizeStoredBody(body) {
  for (const element of [...body.querySelectorAll('*')]) {
    if (!element.isConnected) continue;
    if (!ALLOWED_BODY_TAGS.has(element.tagName)) {
      element.replaceWith(...element.childNodes);
      continue;
    }
    for (const attribute of [...element.attributes]) {
      if (
        attribute.name === 'class' ||
        attribute.name === 'contenteditable' ||
        attribute.name === 'data-checked' ||
        attribute.name === 'data-attachment-id'
      ) {
        continue;
      }
      element.removeAttribute(attribute.name);
    }
  }
}

// Переносы строк в плоском тексте — символы '\n', а строка-заголовок и чеклист
// определяются границами строк. Разбиваем текстовые узлы на <br>, чтобы каждая
// строка стала цепочкой соседних узлов между переносами.
function normalizeLineBreaks(body) {
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const node of texts) {
    if (!node.nodeValue.includes('\n')) continue;
    const fragment = document.createDocumentFragment();
    node.nodeValue.split('\n').forEach((line, index) => {
      if (index > 0) fragment.appendChild(document.createElement('br'));
      if (line) fragment.appendChild(document.createTextNode(line));
    });
    node.replaceWith(fragment);
  }
}

function checkElement(checked) {
  const element = document.createElement('span');
  element.className = CHECK_CLASS;
  element.contentEditable = 'false';
  element.dataset.checked = checked ? 'true' : 'false';
  element.setAttribute('role', 'checkbox');
  element.setAttribute('aria-checked', checked ? 'true' : 'false');
  return element;
}

function applyStoredBody(body, html, attachments, store) {
  body.innerHTML = normalizeStoredHtml(html);
  sanitizeStoredBody(body);
  const byId = new Map((attachments || []).map((attachment) => [attachment.id, attachment]));
  for (const placeholder of [...body.querySelectorAll('[data-attachment-id]')]) {
    const id = placeholder.dataset.attachmentId;
    const attachment = byId.get(id) || store.get(id)?.metadata;
    if (!attachment) {
      placeholder.remove();
      continue;
    }
    const record = store.get(id) || {
      metadata: attachment,
      url: null,
      blob: null,
      isNew: false,
    };
    record.metadata = attachment;
    store.set(id, record);
    placeholder.replaceWith(createAttachmentElement(record));
  }
  for (const check of body.querySelectorAll(`.${CHECK_CLASS}`)) {
    check.contentEditable = 'false';
    check.setAttribute('role', 'checkbox');
    check.setAttribute('aria-checked', check.dataset.checked === 'true' ? 'true' : 'false');
  }
  normalizeLineBreaks(body);
}

function fillBody(body, item, store) {
  if (typeof item?.html === 'string' && item.html) {
    applyStoredBody(body, item.html, attachmentsOf(item), store);
    return;
  }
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
  normalizeLineBreaks(body);
}

// Перерисовка тела из снимка истории. В отличие от fillBody не пересоздаёт
// записи в store: у только что добавленного файла там лежит blob, и без него
// отменённое добавление нельзя было бы ни показать, ни сохранить повторно.
function renderBody(body, snapshot, store) {
  if (typeof snapshot?.html === 'string' && snapshot.html) {
    applyStoredBody(body, snapshot.html, snapshot.attachments, store);
    return;
  }
  body.innerHTML = '';
  for (const segment of noteSegments(snapshot)) {
    if (segment.type === 'text') {
      body.appendChild(document.createTextNode(segment.text));
      continue;
    }
    const attachment = segment.attachment;
    const record = store.get(attachment.id) || {
      metadata: attachment,
      url: null,
      blob: null,
      isNew: false,
    };
    record.metadata = attachment;
    store.set(attachment.id, record);
    body.appendChild(createAttachmentElement(record));
    body.appendChild(document.createTextNode(CARET_PAD));
  }
  normalizeLineBreaks(body);
}

// Границы строки вокруг узла: соседние узлы между двумя <br>. Возвращает null,
// если строка пустая (курсор стоит прямо между переносами).
function lineNodes(body, node) {
  let top = node;
  while (top && top.parentNode && top.parentNode !== body) top = top.parentNode;
  if (!top || top.parentNode !== body) return null;
  let first = top;
  let last = top;
  while (first.previousSibling && first.previousSibling.nodeName !== 'BR') {
    first = first.previousSibling;
  }
  while (last.nextSibling && last.nextSibling.nodeName !== 'BR') {
    last = last.nextSibling;
  }
  return { first, last };
}

function closestInBody(node, selector, body) {
  const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
  const found = element?.closest(selector);
  return found && body.contains(found) ? found : null;
}

// Есть ли до курсора содержимое в текущей строке. Если есть, группе фото нужен
// перенос: вложение начинается с новой строки, но следующие фото встают в ряд.
function lineHasContentBefore(body, range) {
  let start;
  const line = lineNodes(body, range.startContainer);
  if (line) {
    start = document.createRange();
    start.setStartBefore(line.first);
  } else if (range.startContainer === body) {
    if (range.startOffset === 0) return false;
    let index = range.startOffset;
    while (index > 0 && body.childNodes[index - 1].nodeName !== 'BR') index -= 1;
    start = document.createRange();
    start.setStart(body, index);
  } else {
    start = document.createRange();
    start.setStart(range.startContainer, 0);
  }
  start.setEnd(range.startContainer, range.startOffset);
  if (start.collapsed) return false;
  const fragment = start.cloneContents();
  if (fragment.querySelector?.('[data-attachment-id]')) return true;
  return fragment.textContent.replaceAll(CARET_PAD, '').trim() !== '';
}

// Ближайший видимый лист от узла в направлении direction: буква или вложение.
// Невидимые символы, пустые обёртки и переносы строк удаление проходит
// насквозь (на переносе браузер заодно съедает первое вложение следующей
// строки), поэтому их пропускаем и смотрим дальше.
function edgeLeaf(node, direction) {
  let current = node;
  while (current) {
    if (current.nodeType === Node.TEXT_NODE && current.nodeValue.replaceAll(CARET_PAD, '')) {
      return current;
    }
    if (current.nodeType === Node.ELEMENT_NODE && current.nodeName !== 'BR') {
      if (current.hasAttribute('data-attachment-id')) return current;
      const inner = edgeLeaf(direction === 'backward' ? current.lastChild : current.firstChild, direction);
      if (inner) return inner;
    }
    current = direction === 'backward' ? current.previousSibling : current.nextSibling;
  }
  return null;
}

// Стирание клавиатурой не должно уносить вложения: Backspace у чипа удаляет его
// целиком, а вернуть файл можно только отменой. Поэтому спрашиваем, что именно
// удалится, и такое удаление отменяем — вложения убираются крестиком.
function deletionHitsAttachment(body, range, direction) {
  if (!body || !range) return false;
  if (!range.collapsed) {
    return Boolean(range.cloneContents().querySelector?.('[data-attachment-id]'));
  }
  const isAttachment = (leaf) =>
    leaf?.nodeType === Node.ELEMENT_NODE && leaf.hasAttribute('data-attachment-id');
  let node = range.startContainer;
  let offset = range.startOffset;
  while (node) {
    let leaf;
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.nodeValue;
      if (value.replaceAll(CARET_PAD, '')) {
        const atEdge = direction === 'backward' ? offset === 0 : offset === value.length;
        // Курсор внутри слова удаляет букву, до вложения дело не дойдёт.
        if (!atEdge) return false;
      }
      leaf = edgeLeaf(direction === 'backward' ? node.previousSibling : node.nextSibling, direction);
    } else {
      const index = direction === 'backward' ? offset - 1 : offset;
      leaf = edgeLeaf(node.childNodes[index], direction);
    }
    if (leaf) return isAttachment(leaf);
    if (node === body) return false;
    offset = Array.prototype.indexOf.call(node.parentNode.childNodes, node) + (direction === 'backward' ? 0 : 1);
    node = node.parentNode;
  }
  return false;
}

const EMPTY_FORMATS = { bold: false, italic: false, heading: false, check: false };

function sameFormats(a, b) {
  return a.bold === b.bold && a.italic === b.italic && a.heading === b.heading && a.check === b.check;
}

// Состояние панели форматирования определяем по разметке вокруг начала
// выделения: queryCommandState на границе форматированных блоков врёт и
// подсвечивал жирный там, где его нет.
function formatsAt(body, range) {
  const bold = Boolean(closestInBody(range.startContainer, 'b, strong', body));
  const italic = Boolean(closestInBody(range.startContainer, 'i, em', body));
  const heading = Boolean(closestInBody(range.startContainer, `.${HEADING_CLASS}`, body));
  let check = false;
  const line = lineNodes(body, range.startContainer);
  if (line) {
    let node = line.first;
    while (node) {
      // Строка может быть обёрнута заголовком, и чекбокс тогда лежит внутри.
      if (node.classList?.contains(CHECK_CLASS) || node.querySelector?.(`.${CHECK_CLASS}`)) {
        check = true;
        break;
      }
      if (node === line.last) break;
      node = node.nextSibling;
    }
  }
  return { bold, italic, heading, check };
}

function loadAttachmentImages(body, store, urls) {
  for (const [id, record] of store) {
    if (!isImageAttachment(record.metadata)) continue;
    loadRecordFile(id).then((file) => {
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
    // Чекбокс чеклиста — элемент без текста, но в плоском превью ему нужно
    // место: «☐ » / «☑ » сохраняются в text, а из html при открытии
    // разворачивается обратно в элемент.
    if (node.classList?.contains(CHECK_CLASS)) {
      text += node.dataset.checked === 'true' ? '☑ ' : '☐ ';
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
export default function RecordEditor({
  opened,
  item,
  defaultKind = ITEM_KIND_TASK,
  origin,
  exitRef,
  onSave,
  onOpenImage,
  onClose,
}) {
  const [kind, setKind] = useState(ITEM_KIND_TASK);
  const [title, setTitle] = useState('');
  const [deadline, setDeadline] = useState('');
  const [deadlineFocused, setDeadlineFocused] = useState(false);
  const [bodyReady, setBodyReady] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [formats, setFormats] = useState(EMPTY_FORMATS);

  const bodyRef = useRef(null);
  const titleInputRef = useRef(null);
  const openedKeyRef = useRef(null);
  const photoInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const savedRangeRef = useRef(null);
  const dragRef = useRef(null);
  const storeRef = useRef(new Map());
  const urlsRef = useRef(new Set());
  const initializedRef = useRef(null);
  // Снимки для отмены/повтора: currentRef — состояние после последней правки,
  // undo/redo — стеки. Живут только в пределах открытого редактора.
  const currentRef = useRef(null);
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const lastActionRef = useRef({ kind: '', at: 0 });
  // Закрытие могло запроситься дважды (стрелка и системный жест подряд):
  // сохраняем только один раз за сеанс.
  const savedRef = useRef(false);

  // Mantine монтирует содержимое модалки не в тот же коммит, в котором opened
  // становится true, поэтому заполнять тело можно только после появления ref.
  // Новое тело — это и новый сеанс: история предыдущего не переживает выход.
  const attachBody = useCallback((node) => {
    bodyRef.current = node;
    setBodyReady(Boolean(node));
    if (!node) return;
    currentRef.current = null;
    undoRef.current = [];
    redoRef.current = [];
    lastActionRef.current = { kind: '', at: 0 };
    savedRef.current = false;
    setCanUndo(false);
    setCanRedo(false);
    setFormats(EMPTY_FORMATS);
  }, []);

  useEffect(() => {
    if (!opened) {
      initializedRef.current = null;
      // Память о правках не переживает выход из редактора.
      currentRef.current = null;
      undoRef.current = [];
      redoRef.current = [];
      lastActionRef.current = { kind: '', at: 0 };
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
    const initialKind = item ? itemKind(item) : defaultKind;
    setKind(initialKind);
    setTitle(item?.title || '');
    setDeadline(item?.deadline || '');
    setDeadlineFocused(false);
    fillBody(body, item, storeRef.current);
    loadAttachmentImages(body, storeRef.current, urlsRef.current);
    syncBodyState(body);
    currentRef.current = {
      kind: initialKind,
      title: item?.title || '',
      deadline: item?.deadline || '',
      ...readBody(body, storeRef.current),
      html: serializeBody(body),
    };
    undoRef.current = [];
    redoRef.current = [];
    lastActionRef.current = { kind: '', at: 0 };
  }, [opened, item, defaultKind, bodyReady]);

  // Правка начинается со снимка текущего состояния — именно к нему вернёт
  // отмена. Снимок берётся до изменения: у поля ввода React ещё хранит прежнее
  // значение, а у тела DOM читается до мутации. Непрерывный набор в одном поле
  // не плодит по снимку на символ, а склеивается в одно действие.
  const beginAction = (kind) => {
    const base = currentRef.current;
    if (!base) return;
    const now = performance.now();
    const last = lastActionRef.current;
    // Форматирование и вложения — отдельные шаги: два нажатия «жирного» подряд
    // должны отменяться по одному.
    const coalesce =
      (kind === 'body' || kind === 'title' || kind === 'deadline') &&
      last.kind === kind &&
      now - last.at < HISTORY_COALESCE_MS;
    lastActionRef.current = { kind, at: now };
    if (coalesce) return;
    const undo = undoRef.current;
    undo.push({
      ...base,
      attachments: base.attachments.map((attachment) => ({ ...attachment })),
    });
    if (undo.length > HISTORY_LIMIT) undo.shift();
    redoRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
  };

  const restoreSnapshot = (snapshot) => {
    const body = bodyRef.current;
    if (!body) return;
    setKind(snapshot.kind || ITEM_KIND_TASK);
    setTitle(snapshot.title);
    setDeadline(snapshot.deadline);
    renderBody(body, snapshot, storeRef.current);
    syncBodyState(body);
    currentRef.current = {
      kind: snapshot.kind || ITEM_KIND_TASK,
      title: snapshot.title,
      deadline: snapshot.deadline,
      text: snapshot.text,
      attachments: snapshot.attachments.map((attachment) => ({ ...attachment })),
      html: serializeBody(body),
    };
  };

  const handleUndo = () => {
    const undo = undoRef.current;
    if (!undo.length) return;
    const previous = undo.pop();
    if (currentRef.current) redoRef.current.push(currentRef.current);
    lastActionRef.current = { kind: '', at: 0 };
    restoreSnapshot(previous);
    setCanUndo(undo.length > 0);
    setCanRedo(true);
  };

  const handleRedo = () => {
    const redo = redoRef.current;
    if (!redo.length) return;
    const next = redo.pop();
    if (currentRef.current) {
      undoRef.current.push(currentRef.current);
      if (undoRef.current.length > HISTORY_LIMIT) undoRef.current.shift();
    }
    lastActionRef.current = { kind: '', at: 0 };
    restoreSnapshot(next);
    setCanUndo(true);
    setCanRedo(redo.length > 0);
  };

  // Открытие идёт тремя последовательными фазами, каждая заканчивается до
  // начала следующей: копия заголовка выходит наверх без движения, затем список
  // тает и обнажает страницу редактора, и только потом копия летит к заголовку
  // редактора, а вместе с ней проявляется контент.
  useLayoutEffect(() => {
    if (!opened) {
      openedKeyRef.current = null;
      return undefined;
    }
    const key = item?.id || 'new';
    if (openedKeyRef.current === key) return undefined;
    openedKeyRef.current = key;
    if (prefersReducedMotion()) return undefined;

    const content = findEditorContent(bodyRef.current);
    const titleElement = titleInputRef.current;
    if (!content) return undefined;

    // Цель меряем до анимации заголовка: у него ещё нет transform, и top — это
    // его финальное место на странице.
    const titleTarget = elementRect(titleElement);

    const animations = [];
    const clones = [];
    const animate = (element, keyframes, options) => {
      if (!element) return null;
      const animation = element.animate(keyframes, {
        fill: 'both',
        ...slowTiming(options),
      });
      animations.push(animation);
      return animation;
    };

    // Фаза 1: подмена заголовка без движения. Настоящий заголовок и копия
    // синхронно меняют прозрачность за короткий шаг — в кадре всегда ровно один
    // текст, а движение начинается только после подмены.
    const cardTitle = cardTitleElement(item?.id, origin?.text || item?.title || '');
    const cardTitleFade = animate(cardTitle, [{ opacity: 1 }, { opacity: 0 }], {
      duration: SWAP_MS,
      easing: 'linear',
    });

    // Фаза 2: содержимое списка тает, а его подложка перекрашивается в цвет
    // страницы редактора. Подложка остаётся непрозрачной — иначе в середине
    // перехода сквозь два полупрозрачных слоя проступало бы расписание под
    // экраном дисциплины. Фаза стартует после подмены заголовков.
    const listPaper = document.querySelector(
      '.recordsScreenContent:not(.recordsEditorScreenContent)',
    );
    const surfaceBg = getComputedStyle(content).backgroundColor;
    const listBg = listPaper ? getComputedStyle(listPaper).backgroundColor : surfaceBg;
    if (listPaper) {
      animate(listPaper, [{ backgroundColor: listBg }, { backgroundColor: surfaceBg }], {
        duration: LIST_FADE_MS,
        delay: SWAP_MS,
        easing: 'ease-out',
      });
      animate(listPaper.querySelector('.recordsScreenHeader'), [{ opacity: 1 }, { opacity: 0 }], {
        duration: LIST_FADE_MS,
        delay: SWAP_MS,
        easing: 'ease-out',
      });
      animate(listPaper.querySelector('.recordsScreenBody'), [{ opacity: 1 }, { opacity: 0 }], {
        duration: LIST_FADE_MS,
        delay: SWAP_MS,
        easing: 'ease-out',
      });
    }
    animate(content, [{ opacity: 0 }, { opacity: 1 }], {
      duration: LIST_FADE_MS,
      delay: SWAP_MS,
      easing: 'ease-out',
    });

    // Фаза 3: копия летит и растёт к заголовку редактора. Контент появляется
    // параллельно, но с небольшой задержкой — взгляд успевает поймать копию
    // раньше, чем раскроется остальное.
    const flyStart = SWAP_MS + LIST_FADE_MS;
    const flyEnd = flyStart + MOVE_MS;
    if (origin && titleTarget) {
      const clone = makeFlyTitle(origin, origin.text || item?.title || '', origin);
      clones.push(clone);
      const titleFontSize = parseFloat(getComputedStyle(titleElement).fontSize);
      const scale = titleFontSize && origin.fontSize ? titleFontSize / origin.fontSize : 1;
      animate(
        clone,
        [
          { transform: 'translate(0, 0) scale(1)' },
          {
            transform: `translate(${titleTarget.left - origin.left}px, ${
              titleTarget.top - origin.top
            }px) scale(${scale})`,
          },
        ],
        {
          duration: MOVE_MS,
          delay: flyStart,
          easing: 'cubic-bezier(0.2, 1, 0.3, 1)',
        },
      );
      // Прозрачность копии — одна анимация на весь переход: подмена на старте,
      // ровное свечение в полёте и подмена в конце. Две отдельные анимации
      // конфликтовали бы при наложении — fill:both у поздней перебивал старт.
      const total = flyEnd + SWAP_MS;
      const fade = animate(
        clone,
        [
          { opacity: 0, offset: 0 },
          { opacity: 1, offset: SWAP_MS / total },
          { opacity: 1, offset: flyEnd / total },
          { opacity: 0, offset: 1 },
        ],
        { duration: total, easing: 'linear' },
      );
      fade?.finished.then(() => clone.remove()).catch(() => {});
    }
    const titleReveal = animate(titleElement, [{ opacity: 0 }, { opacity: 1 }], {
      duration: SWAP_MS,
      delay: flyEnd,
      easing: 'linear',
    });
    // Копия уже стоит на месте заголовка, а страница редактора перекрывает
    // список — можно вернуть заголовку карточки его прозрачность.
    titleReveal?.finished.then(() => cardTitleFade?.cancel()).catch(() => {});

    const contentDelay = flyStart + CONTENT_LAG_MS;
    animate(content.querySelector('.recordsScreenHeader'), [{ opacity: 0 }, { opacity: 1 }], {
      duration: 160,
      delay: contentDelay,
      easing: 'ease-out',
    });
    animate(content.querySelector('.recordsEditorKind'), [{ opacity: 0 }, { opacity: 1 }], {
      duration: 160,
      delay: contentDelay,
      easing: 'ease-out',
    });
    // Контент только проявляется, без сдвигов: страница под заголовком пустая,
    // и любое движение отвлекало бы от летящей копии.
    animate(
      content.querySelector('.recordsEditorDeadlineWrap'),
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 200, delay: contentDelay + 20, easing: 'ease-out' },
    );
    animate(bodyRef.current, [{ opacity: 0 }, { opacity: 1 }], {
      duration: 180,
      delay: contentDelay + 40,
      easing: 'ease-out',
    });
    animate(
      content.querySelector('.recordsEditorToolbar'),
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 200, delay: contentDelay + 20, easing: 'ease-out' },
    );

    return () => {
      clones.forEach((clone) => clone.remove());
      animations.forEach((animation) => animation.cancel());
    };
  }, [opened, item, origin]);

  // Отдельной кнопки сохранения нет: запись уходит при любом выходе из
  // редактора — по стрелке, Esc и системному «назад». Пустое новое задание не
  // сохраняем, иначе в списке появлялись бы карточки без текста.
  const saveNote = useCallback(() => {
    if (savedRef.current) return;
    const body = bodyRef.current;
    if (!body) return;
    savedRef.current = true;
    const { text, attachments } = readBody(body, storeRef.current);
    const html = serializeBody(body);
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
    onSave({ kind, title: trimmedTitle, text, deadline, attachments, html }, newFiles, removedFileIds);
  }, [deadline, item, kind, onSave, title]);

  // Закрытие идёт в обратном порядке шаг за шагом: сначала гаснет контент
  // страницы, затем копия заголовка летит к карточке, после этого проявляется
  // список, и в конце заголовки меняются местами. useBackScreen ждёт этот
  // promise, поэтому слой не пропадёт раньше времени (работает и при системном
  // «назад»).
  const playClose = useCallback(() => {
    // Любой выход — это сохранение: отдельной галочки в шапке больше нет.
    saveNote();
    if (prefersReducedMotion()) return undefined;
    const content = findEditorContent(bodyRef.current);
    const titleElement = titleInputRef.current;
    if (!content) return undefined;

    const animations = [];
    const clones = [];
    const animate = (element, keyframes, options) => {
      if (!element) return null;
      const animation = element.animate(keyframes, {
        fill: 'both',
        ...slowTiming(options),
      });
      animations.push(animation);
      return animation;
    };

    const titleRect = titleElement?.getBoundingClientRect();
    const text = titleElement?.value.trim() || origin?.text || '';
    const titleStyle = titleElement ? getComputedStyle(titleElement) : null;
    const cardTitle = cardTitleElement(item?.id, text);
    const target = elementRect(cardTitle) || origin;

    // Фаза 1: заголовок редактора меняется местами с копией без движения —
    // обе прозрачности идут навстречу коротким шагом. Затем контент страницы
    // гаснет, остаются фон редактора и копия заголовка, и только после этого
    // копия начинает путь к карточке.
    let clone = null;
    if (titleRect && titleStyle && text) {
      clone = makeFlyTitle(titleRect, text, {
        fontSize: parseFloat(titleStyle.fontSize) || 24,
        fontWeight: titleStyle.fontWeight || '700',
        lineHeight: titleStyle.lineHeight,
      });
      clones.push(clone);
      animate(titleElement, [{ opacity: 1 }, { opacity: 0 }], {
        duration: SWAP_MS,
        easing: 'linear',
      });
    } else if (titleElement) {
      titleElement.style.visibility = 'hidden';
    }

    const fadeContent = (element) =>
      animate(element, [{ opacity: 1 }, { opacity: 0 }], {
        duration: CONTENT_FADE_MS,
        delay: SWAP_MS,
        easing: 'ease-out',
      });
    fadeContent(content.querySelector('.recordsScreenHeader'));
    fadeContent(content.querySelector('.recordsEditorKind'));
    fadeContent(content.querySelector('.recordsEditorDeadlineWrap'));
    fadeContent(bodyRef.current);
    fadeContent(content.querySelector('.recordsEditorToolbar'));

    // Копия трогается с места только после того, как контент погас: сначала
    // страница пустеет, и лишь затем заголовок отправляется в карточку.
    const flyStart = SWAP_MS + CONTENT_FADE_MS;
    const flyEnd = flyStart + MOVE_MS;
    if (clone && titleRect && titleStyle) {
      const dx = target ? target.left - titleRect.left : 0;
      const dy = target ? target.top - titleRect.top : 60;
      const cardFontSize = cardTitle ? parseFloat(getComputedStyle(cardTitle).fontSize) : 0;
      const titleFontSize = parseFloat(titleStyle.fontSize) || 24;
      animate(
        clone,
        [
          { transform: 'translate(0, 0) scale(1)' },
          {
            transform: `translate(${dx}px, ${dy}px) scale(${
              cardFontSize ? cardFontSize / titleFontSize : 1
            })`,
          },
        ],
        {
          duration: MOVE_MS,
          delay: flyStart,
          easing: 'cubic-bezier(0.2, 1, 0.3, 1)',
        },
      );
    }

    // Фаза 2: список появляется уже после того, как копия встала на своё место.
    // Редактор — модалка выше списка, поэтому на время фазы поднимаем список
    // над ней, иначе его прозрачность осталась бы невидимой. Эффекты открытия
    // снимаем: список должен проявиться в своём цвете и с полным контентом.
    const listPaper = document.querySelector(
      '.recordsScreenContent:not(.recordsEditorScreenContent)',
    );
    const listHeader = listPaper?.querySelector('.recordsScreenHeader');
    const listBody = listPaper?.querySelector('.recordsScreenBody');
    for (const element of [listPaper, listHeader, listBody]) {
      element?.getAnimations().forEach((animation) => animation.cancel());
    }
    // z-index модалки держит не root (он static), а внутренний слой — поднимаем
    // именно его, иначе список останется под страницей редактора.
    const listInner = listPaper?.closest('.mantine-Modal-inner');
    const editorInner = content.closest('.mantine-Modal-inner');
    const overlay = listPaper?.closest('.mantine-Modal-root')?.querySelector('.mantine-Modal-overlay');
    const listInnerZ = listInner?.style.zIndex ?? '';
    const listInnerPointer = listInner?.style.pointerEvents ?? '';
    const overlayVisibility = overlay?.style.visibility ?? '';
    const restoreList = () => {
      if (listInner) {
        listInner.style.zIndex = listInnerZ;
        listInner.style.pointerEvents = listInnerPointer;
      }
      if (overlay) overlay.style.visibility = overlayVisibility;
    };
    if (listPaper) listPaper.style.opacity = '0';
    if (listInner && editorInner) {
      const editorZ = parseInt(getComputedStyle(editorInner).zIndex, 10);
      listInner.style.zIndex = String((Number.isFinite(editorZ) ? editorZ : 200) + 1);
      listInner.style.pointerEvents = 'none';
    }
    if (overlay) overlay.style.visibility = 'hidden';
    animate(listPaper, [{ opacity: 0 }, { opacity: 1 }], {
      duration: LIST_FADE_MS,
      delay: flyEnd,
      easing: 'ease-out',
    });

    // Фаза 3: список на месте, и заголовки снова меняются местами — копия тает,
    // настоящий заголовок карточки проявляется.
    const swapAt = flyEnd + LIST_FADE_MS;
    if (clone && titleRect && titleStyle) {
      // Прозрачность копии — одна анимация на весь переход: подмена на старте,
      // ровное свечение до посадки и подмена в конце.
      const total = swapAt + SWAP_MS;
      animate(
        clone,
        [
          { opacity: 0, offset: 0 },
          { opacity: 1, offset: SWAP_MS / total },
          { opacity: 1, offset: swapAt / total },
          { opacity: 0, offset: 1 },
        ],
        { duration: total, easing: 'linear' },
      );
    }
    if (cardTitle) {
      // Заголовок карточки спрятан с первого кадра и проявляется только после
      // того, как список появился: в кадре всегда один текст.
      const total = swapAt + SWAP_MS;
      animate(
        cardTitle,
        [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: swapAt / total },
          { opacity: 1, offset: 1 },
        ],
        { duration: total, easing: 'linear' },
      );
    }

    return Promise.all(
      animations.map((animation) => animation.finished.catch(() => {})),
    ).then(() => {
      if (titleElement) titleElement.style.visibility = '';
      // Отмена анимаций возвращает контенту полную непрозрачность, а модалка
      // редактора снимается следующим кадром — без этой маски успевал мелькнуть
      // кадр с самим редактором поверх уже проявленного списка.
      content.style.visibility = 'hidden';
      // Inline-ноль снимаем до отмены анимации появления списка: иначе после
      // отмены список стал бы прозрачным и на кадр проступило бы расписание.
      if (listPaper) listPaper.style.opacity = '';
      for (const element of [cardTitle, listPaper, listHeader, listBody]) {
        element?.getAnimations().forEach((animation) => animation.cancel());
      }
      clones.forEach((clone) => clone.remove());
      animations.forEach((animation) => animation.cancel());
      // Слой списка опускаем только после того, как редактор точно снят.
      requestAnimationFrame(() => requestAnimationFrame(restoreList));
    });
  }, [item, origin, saveNote]);

  useEffect(() => {
    if (!exitRef) return undefined;
    exitRef.current = playClose;
    return () => {
      if (exitRef.current === playClose) exitRef.current = null;
    };
  }, [exitRef, playClose]);

  useEffect(
    () => () => {
      document.querySelectorAll('.recordsEditorFlyTitle').forEach((node) => node.remove());
    },
    [],
  );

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

  // После любой правки тела обновляем и видимость плейсхолдера, и снимок
  // текущего состояния — следующий beginAction возьмёт уже его.
  const refreshBody = () => {
    const body = bodyRef.current;
    if (!body) return;
    syncBodyState(body);
    const { text, attachments } = readBody(body, storeRef.current);
    // html снимается после каждой правки: снимок истории должен уметь вернуть
    // и разметку, а не только плоский текст.
    currentRef.current = { kind, title, deadline, text, attachments, html: serializeBody(body) };
    const range = currentRange();
    const next = range ? formatsAt(body, range) : EMPTY_FORMATS;
    setFormats((prev) => (sameFormats(prev, next) ? prev : next));
  };

  // Живое выделение внутри тела запоминаем, чтобы кнопка форматирования в
  // панели работала и после того, как тап по ней увёл фокус. Заодно обновляем
  // подсветку кнопок: пользователь должен видеть, что выделенное уже жирное.
  useEffect(() => {
    if (!bodyReady) return undefined;
    const body = bodyRef.current;
    if (!body) return undefined;
    const track = () => {
      const selection = window.getSelection();
      if (!selection?.rangeCount) {
        setFormats(EMPTY_FORMATS);
        return;
      }
      const range = selection.getRangeAt(0);
      if (!body.contains(range.startContainer)) {
        setFormats(EMPTY_FORMATS);
        return;
      }
      savedRangeRef.current = range.cloneRange();
      const next = formatsAt(body, range);
      setFormats((prev) => (sameFormats(prev, next) ? prev : next));
    };
    document.addEventListener('selectionchange', track);
    return () => document.removeEventListener('selectionchange', track);
  }, [bodyReady]);

  const currentRange = () => {
    const body = bodyRef.current;
    if (!body) return null;
    const saved = savedRangeRef.current;
    const savedOk = saved && body.contains(saved.startContainer);
    const selection = window.getSelection();
    if (selection?.rangeCount) {
      const live = selection.getRangeAt(0);
      if (body.contains(live.startContainer)) {
        // Тап по панели на телефоне может свернуть выделение внутри тела ещё до
        // клика. В таком случае для форматирования берём последнее выделение.
        if (live.collapsed && savedOk && !saved.collapsed) return saved;
        return live;
      }
    }
    return savedOk ? saved : null;
  };

  const selectRange = (range) => {
    const selection = window.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const applyInlineFormat = (command) => {
    const body = bodyRef.current;
    if (!body) return;
    const range = currentRange();
    if (!range) return;
    body.focus({ preventScroll: true });
    selectRange(range);
    // onInput от execCommand сам положит снимок в историю.
    document.execCommand(command);
    refreshBody();
  };

  // Заголовок — строка целиком: первая кнопка нажатия оборачивает её в span,
  // повторная — снимает обёртку. Строку определяем по <br>, на которые
  // разбиваются переносы при загрузке.
  const toggleHeading = () => {
    const body = bodyRef.current;
    if (!body) return;
    const range = currentRange();
    if (!range) return;
    beginAction('format');
    const heading = closestInBody(range.startContainer, `.${HEADING_CLASS}`, body);
    if (heading) {
      heading.replaceWith(...heading.childNodes);
      refreshBody();
      return;
    }
    const line = lineNodes(body, range.startContainer);
    const span = document.createElement('span');
    span.className = HEADING_CLASS;
    if (!line) {
      span.appendChild(document.createTextNode(CARET_PAD));
      range.insertNode(span);
    } else {
      const lineRange = document.createRange();
      lineRange.setStartBefore(line.first);
      lineRange.setEndAfter(line.last);
      span.appendChild(lineRange.extractContents());
      if (!span.textContent && !span.querySelector('[data-attachment-id]')) {
        span.appendChild(document.createTextNode(CARET_PAD));
      }
      lineRange.insertNode(span);
    }
    const caret = document.createRange();
    caret.selectNodeContents(span);
    caret.collapse(false);
    selectRange(caret);
    savedRangeRef.current = caret.cloneRange();
    body.focus({ preventScroll: true });
    refreshBody();
  };

  // Чеклист — чекбокс в начале текущей строки. Повторное нажатие убирает его;
  // отметка ставится тапом по самому чекбоксу.
  const toggleChecklist = () => {
    const body = bodyRef.current;
    if (!body) return;
    const range = currentRange();
    if (!range) return;
    beginAction('format');
    const line = lineNodes(body, range.startContainer);
    let existing = null;
    if (line) {
      let node = line.first;
      while (node && node !== line.last.nextSibling) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.classList?.contains(CHECK_CLASS)) {
            existing = node;
            break;
          }
          // Строка-заголовок прячет чекбокс внутри своей обёртки.
          const nested = node.querySelector?.(`.${CHECK_CLASS}`);
          if (nested) {
            existing = nested;
            break;
          }
          if (node.nodeName !== 'BR') break;
        } else if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim()) {
          break;
        }
        node = node.nextSibling;
      }
    }
    if (existing) {
      const after = existing.nextSibling;
      existing.remove();
      if (after?.nodeType === Node.TEXT_NODE && after.nodeValue.startsWith(' ')) {
        if (after.nodeValue.length > 1) after.nodeValue = after.nodeValue.slice(1);
        else after.remove();
      }
      refreshBody();
      return;
    }
    const check = checkElement(false);
    const space = document.createTextNode(' ');
    const at = document.createRange();
    if (line) at.setStartBefore(line.first);
    else at.setStart(range.startContainer, range.startOffset);
    at.collapse(true);
    at.insertNode(space);
    at.insertNode(check);
    const caret = document.createRange();
    caret.setStart(space, 1);
    caret.collapse(true);
    selectRange(caret);
    savedRangeRef.current = caret.cloneRange();
    body.focus({ preventScroll: true });
    refreshBody();
  };

  const stopDrag = () => {
    const drag = dragRef.current;
    if (!drag) return;
    clearTimeout(drag.timer);
    drag.clone?.remove();
    drag.line?.remove();
    drag.chip?.classList.remove('recordsEditorChipGhost');
    bodyRef.current?.classList.remove('recordsEditorDragging');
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
    clone.classList.add('recordsEditorChipClone');
    clone.setAttribute('aria-hidden', 'true');
    for (const button of clone.querySelectorAll('[data-attachment-remove]')) button.remove();
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    document.body.appendChild(clone);
    drag.clone = clone;
    chip.classList.add('recordsEditorChipGhost');
    const line = document.createElement('div');
    line.className = 'recordsEditorDropLine';
    document.body.appendChild(line);
    drag.line = line;
    body.classList.add('recordsEditorDragging');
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
    beginAction('attachment');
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

  // Фото задания в порядке чипов в теле — просмотрщик листает их стрелками.
  const photosInBody = () => {
    const body = bodyRef.current;
    const store = storeRef.current;
    if (!body) return [];
    const photos = [];
    for (const chip of body.querySelectorAll('[data-attachment-id]')) {
      const record = store.get(chip.dataset.attachmentId);
      if (!record || !isImageAttachment(record.metadata)) continue;
      photos.push({ ...record.metadata, previewUrl: record.url || undefined });
    }
    return photos;
  };

  // Тап/клик по фото (без переноса) открывает его на весь экран. Пока задание не
  // сохранено, blob живёт только в памяти — отдаём уже созданный object URL.
  const openChipPhoto = (chip) => {
    if (!onOpenImage || !chip) return;
    const record = storeRef.current.get(chip.dataset.attachmentId);
    if (!record || !isImageAttachment(record.metadata)) return;
    const photos = photosInBody();
    if (!photos.length) return;
    onOpenImage({ ...record.metadata, previewUrl: record.url || undefined }, photos);
  };

  const handleBodyPointerUp = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    clearTimeout(drag.timer);
    if (!drag.started) {
      dragRef.current = null;
      openChipPhoto(drag.chip);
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

  // React не транслирует нативный beforeinput (его onBeforeInput собирается из
  // других событий и про удаление не сообщает), поэтому слушаем событие сами:
  // так удаление вложения можно отменить до того, как оно произойдёт.
  useEffect(() => {
    if (!bodyReady) return undefined;
    const body = bodyRef.current;
    if (!body) return undefined;
    const handleBeforeInput = (event) => {
      const type = event.inputType;
      if (!type?.startsWith('delete')) return;
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (!body.contains(range.startContainer)) return;
      const direction = type.includes('Forward') ? 'forward' : 'backward';
      if (deletionHitsAttachment(body, range, direction)) event.preventDefault();
    };
    body.addEventListener('beforeinput', handleBeforeInput);
    return () => body.removeEventListener('beforeinput', handleBeforeInput);
  }, [bodyReady]);

  useEffect(
    () => () => {
      const drag = dragRef.current;
      if (!drag) return;
      clearTimeout(drag.timer);
      drag.clone?.remove();
      drag.line?.remove();
      drag.chip?.classList.remove('recordsEditorChipGhost');
      bodyRef.current?.classList.remove('recordsEditorDragging');
      dragRef.current = null;
    },
    [],
  );

  const insertNodes = (nodes, { blockStart = false } = {}) => {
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
    if (blockStart && lineHasContentBefore(body, range)) {
      nodes = [document.createElement('br'), ...nodes];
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
    if (!files.length) return;
    beginAction('attachment');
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
    insertNodes(nodes, { blockStart: isImageAttachment({ type: files[0].type }) });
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

  const handleKindChange = (value) => {
    if (value !== ITEM_KIND_NOTE && value !== ITEM_KIND_TASK) return;
    beginAction('kind');
    setKind(value);
    if (currentRef.current) currentRef.current = { ...currentRef.current, kind: value };
  };

  const handleTitleChange = (event) => {
    const value = event.currentTarget.value;
    beginAction('title');
    setTitle(value);
    if (currentRef.current) currentRef.current = { ...currentRef.current, title: value };
  };

  const handleDeadlineChange = (event) => {
    const value = event.currentTarget.value;
    beginAction('deadline');
    setDeadline(value);
    if (currentRef.current) currentRef.current = { ...currentRef.current, deadline: value };
  };

  const handleBodyInput = () => {
    beginAction('body');
    refreshBody();
  };


  const handleBodyKeyDown = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    beginAction('body');
    // Enter внутри заголовка даёт обычную строку: перенос ставим за пределами
    // span, иначе следующая строка тоже окажется крупной.
    const body = bodyRef.current;
    const heading = body && closestInBody(currentRange()?.startContainer, `.${HEADING_CLASS}`, body);
    if (heading) {
      const after = document.createRange();
      after.setStartAfter(heading);
      after.collapse(true);
      selectRange(after);
    }
    // Невидимый символ после <br> — точка опоры для курсора на новой строке.
    insertNodes([document.createElement('br'), document.createTextNode(CARET_PAD)]);
  };

  const handleBodyPaste = (event) => {
    event.preventDefault();
    const pasted = event.clipboardData?.getData('text/plain') || '';
    if (pasted) {
      beginAction('body');
      insertText(pasted);
    }
  };

  // Долгое нажатие на фото на телефоне иначе открыло бы системное меню
  // «сохранить изображение» прямо во время переноса.
  const handleBodyContextMenu = (event) => {
    if (event.target.closest?.('[data-attachment-id]')) event.preventDefault();
  };

  const handleBodyClick = (event) => {
    const check = event.target.closest?.(`.${CHECK_CLASS}`);
    if (check && bodyRef.current?.contains(check)) {
      event.preventDefault();
      event.stopPropagation();
      beginAction('format');
      const next = check.dataset.checked !== 'true';
      check.dataset.checked = next ? 'true' : 'false';
      check.setAttribute('aria-checked', String(next));
      refreshBody();
      return;
    }
    const removeButton = event.target.closest?.('[data-attachment-remove]');
    if (!removeButton) return;
    event.preventDefault();
    event.stopPropagation();
    const chip = removeButton.closest('[data-attachment-id]');
    if (!chip) return;
    beginAction('attachment');
    // Запись в store не трогаем: по ней отмена вернёт вложение, а у нового
    // файла там же лежит blob — без него повторное добавление не сохранить.
    chip.remove();
    refreshBody();
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      fullScreen
      withCloseButton={false}
      // Переход рисуем сами (Web Animations API): встроенный slide-left не знает
      // про место карточки и не даёт растворить заголовок в фоне.
      transitionProps={{ duration: 0 }}
      overlayProps={{ backgroundOpacity: 0 }}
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
          <Group gap={2} wrap="nowrap">
            <ActionIcon
              variant="transparent"
              color="gray"
              size={36}
              className="recordsHistoryBtn"
              onClick={handleUndo}
              disabled={!canUndo}
              aria-label="Отменить"
            >
              <IconArrowBackUp size={22} />
            </ActionIcon>
            <ActionIcon
              variant="transparent"
              color="gray"
              size={36}
              className="recordsHistoryBtn"
              onClick={handleRedo}
              disabled={!canRedo}
              aria-label="Повторить"
            >
              <IconArrowForwardUp size={22} />
            </ActionIcon>
          </Group>
        </Group>
      }
      classNames={{
        content: 'recordsScreenContent recordsPinnedContent recordsEditorScreenContent',
        header: 'recordsScreenHeader',
        body: 'recordsScreenBody recordsPinnedBody',
      }}
    >
      <div className="recordsPinnedLayout">
        {/* Mantine фокусит первый элемент модалки. Якорь с tabIndex=-1 принимает
            этот автофокус вместо поля: клавиатура не всплывает сама, а «Enter»
            не срабатывает на кнопке «Назад». */}
        <div className="recordsEditorFocusAnchor" data-autofocus tabIndex={-1} />
        <div className="recordsPinnedScroll">
          <div className="recordsEditor">
            <SegmentedControl
              className="recordsEditorKind"
              withItemsBorders={false}
              size="xs"
              radius="xl"
              value={kind}
              onChange={handleKindChange}
              data={[
                { value: ITEM_KIND_TASK, label: 'Задание' },
                { value: ITEM_KIND_NOTE, label: 'Заметка' },
              ]}
              aria-label="Вид записи"
            />
            <input
              ref={titleInputRef}
              className="recordsEditorTitle"
              placeholder="Заголовок"
              value={title}
              onChange={handleTitleChange}
              aria-label="Заголовок"
            />
            {/* У заметки нет выполнения, поэтому дедлайн ей ни к чему и в
                расписании она не подсвечивается. */}
            {kind === ITEM_KIND_TASK && (
              <div
                className={
                  deadline || deadlineFocused
                    ? 'recordsEditorDeadlineWrap recordsEditorDeadlineActive'
                    : 'recordsEditorDeadlineWrap'
                }
              >
                {/* Место под иконку зарезервировано всегда: при появлении календаря
                    строка не дёргается и не смещается. */}
                <span className="recordsEditorDeadline">
                  <span>
                    {deadline ? `Дедлайн: ${formatDeadlineShort(deadline)}` : 'Дедлайн: дд.мм.гг'}
                  </span>
                  <span className="recordsEditorDeadlineIcon" aria-hidden="true">
                    <IconCalendarEvent size={14} />
                  </span>
                </span>
                {/* Прозрачный нативный date-инпут поверх строки: на телефоне сам
                    открывает системный календарь, своего пикера не держим. */}
                <input
                  type="date"
                  className="recordsEditorDateInput"
                  value={deadline}
                  onChange={handleDeadlineChange}
                  onFocus={() => setDeadlineFocused(true)}
                  onBlur={() => setDeadlineFocused(false)}
                  aria-label="Дедлайн"
                />
              </div>
            )}
            <div
              ref={attachBody}
              className="recordsEditorBody"
              contentEditable
              suppressContentEditableWarning
              role="textbox"
              aria-multiline="true"
              aria-label={kind === ITEM_KIND_NOTE ? 'Текст заметки' : 'Текст задания'}
              data-placeholder={kind === ITEM_KIND_NOTE ? 'Текст заметки…' : 'Текст задания…'}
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
        {/* Панель плавает над клавиатурой: страница привязана к visualViewport,
            поэтому панель остаётся видимой при вводе. Все кнопки — иконки
            одинакового размера: с подписями шесть кнопок не помещаются по ширине.
            preventDefault на mousedown не даёт кнопке отобрать выделение у тела. */}
        <div className="recordsEditorToolbar">
          <button
            type="button"
            className={
              formats.bold
                ? 'recordsEditorTool recordsEditorToolIcon recordsEditorToolOn'
                : 'recordsEditorTool recordsEditorToolIcon'
            }
            aria-pressed={formats.bold}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => applyInlineFormat('bold')}
            aria-label="Жирный"
            title="Жирный"
          >
            <IconBold size={20} />
          </button>
          <button
            type="button"
            className={
              formats.italic
                ? 'recordsEditorTool recordsEditorToolIcon recordsEditorToolOn'
                : 'recordsEditorTool recordsEditorToolIcon'
            }
            aria-pressed={formats.italic}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => applyInlineFormat('italic')}
            aria-label="Курсив"
            title="Курсив"
          >
            <IconItalic size={20} />
          </button>
          <button
            type="button"
            className={
              formats.heading
                ? 'recordsEditorTool recordsEditorToolIcon recordsEditorToolOn'
                : 'recordsEditorTool recordsEditorToolIcon'
            }
            aria-pressed={formats.heading}
            onMouseDown={(event) => event.preventDefault()}
            onClick={toggleHeading}
            aria-label="Заголовок"
            title="Заголовок"
          >
            <IconH1 size={20} />
          </button>
          <button
            type="button"
            className={
              formats.check
                ? 'recordsEditorTool recordsEditorToolIcon recordsEditorToolOn'
                : 'recordsEditorTool recordsEditorToolIcon'
            }
            aria-pressed={formats.check}
            onMouseDown={(event) => event.preventDefault()}
            onClick={toggleChecklist}
            aria-label="Чеклист"
            title="Чеклист"
          >
            <IconChecklist size={20} />
          </button>
          <span className="recordsEditorToolbarDivider" aria-hidden="true" />
          <button
            type="button"
            className="recordsEditorTool recordsEditorToolIcon"
            onClick={() => pickFiles(photoInputRef.current)}
            aria-label="Добавить фото"
            title="Добавить фото"
          >
            <IconPhoto size={20} />
          </button>
          <button
            type="button"
            className="recordsEditorTool recordsEditorToolIcon"
            onClick={() => pickFiles(fileInputRef.current)}
            aria-label="Добавить файл"
            title="Добавить файл"
          >
            <IconPaperclip size={20} />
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
