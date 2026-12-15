// Переход между карточкой записи и страницей редактора: тайминги фаз, копия
// заголовка и подъём списка над редактором. Вынесено из RecordEditor.jsx, чтобы
// последовательность фаз читалась отдельно от вёрстки и была общей для открытия
// и закрытия.

// Отладка перехода: множитель для всех длительностей и задержек. 1 — обычная
// скорость, больше — замедление во столько же раз, чтобы разобрать движение
// по кадрам.
const ANIMATION_SLOWDOWN = 1;

// Тайминги перехода (мс, до умножения на замедление). Фазы идут строго друг за
// другом, поэтому задержки складываются из длительностей предыдущих шагов.
export const SWAP_MS = 10;
export const LIST_FADE_MS = 160;
export const MOVE_MS = 260;
export const CONTENT_LAG_MS = 130;
export const CONTENT_FADE_MS = 140;

export const FADE_EASING = 'ease-out';
export const FLY_EASING = 'cubic-bezier(0.2, 1, 0.3, 1)';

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

// Новый блок попадает в список после сохранения, но React ещё не успевает его
// отрисовать к моменту запуска анимации. Ждём кадр, чтобы у копии заголовка
// была настоящая карточка-цель.
export function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export function prefersReducedMotion() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function findEditorContent(body) {
  return body?.closest('.recordsEditorScreenContent') || null;
}

export function findListPaper() {
  return document.querySelector('.recordsScreenContent:not(.recordsEditorScreenContent)');
}

export function elementRect(element) {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return rect.width
    ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
    : null;
}

// Карточка задания в списке: по id для существующего, по тексту — для нового,
// у которого на момент закрытия ещё нет id.
export function cardTitleElement(id, text) {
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
  document.body.appendChild(element);
  return element;
}

// Элементы страницы редактора, которые появляются и гаснут вместе. Тело
// передаём отдельно: адресуемся к нему по ref, а не поиском по разметке.
export function editorParts(content, body) {
  return {
    header: content.querySelector('.recordsScreenHeader'),
    kind: content.querySelector('.recordsEditorKind'),
    deadline: content.querySelector('.recordsEditorDeadlineWrap'),
    body,
    toolbar: content.querySelector('.recordsEditorToolbar'),
  };
}

// Набор анимаций одного перехода: их разом отменяют при размонтировании и в
// конце закрытия, а копии заголовка живут столько же, сколько сам переход.
export function createTransition() {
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

  const flyTitle = (from, text, style) => {
    const clone = makeFlyTitle(from, text, style);
    clones.push(clone);
    return clone;
  };

  // Прозрачность копии — одна анимация на весь переход: подмена на старте,
  // ровное свечение до fadeOutAt и подмена в конце. Две отдельные анимации
  // конфликтовали бы при наложении — fill:both у поздней перебивал старт.
  const flyOpacity = (clone, fadeOutAt) => {
    const total = fadeOutAt + SWAP_MS;
    const animation = animate(
      clone,
      [
        { opacity: 0, offset: 0 },
        { opacity: 1, offset: SWAP_MS / total },
        { opacity: 1, offset: fadeOutAt / total },
        { opacity: 0, offset: 1 },
      ],
      { duration: total, easing: 'linear' },
    );
    animation?.finished.then(() => clone.remove()).catch(() => {});
    return animation;
  };

  // Высота, которая нужна тексту копии при заданной ширине и вёрстке (кегль и
  // межстрочный интервал). Меряем на самой копии: у неё та же разметка, что и у
  // заголовка.
  const naturalHeightAt = (clone, width, style) => {
    const previous = {
      width: clone.style.width,
      fontSize: clone.style.fontSize,
      lineHeight: clone.style.lineHeight,
    };
    clone.style.width = `${width}px`;
    clone.style.fontSize = `${style.fontSize}px`;
    clone.style.lineHeight = `${style.lineHeight}px`;
    const height = clone.getBoundingClientRect().height;
    clone.style.width = previous.width;
    clone.style.fontSize = previous.fontSize;
    clone.style.lineHeight = previous.lineHeight;
    return height;
  };

  // Копия едет углом в угол. Ширину, кегль и межстрочный интервал анимируем, а
  // не масштабируем через scale: при масштабе переносы строк оставались бы
  // прежними, и многострочный заголовок в полёте выглядел бы однострочным.
  // Интервал тоже едет к значению цели — иначе в последнем кадре строки стоят
  // на несколько пикселей иначе, чем у настоящего заголовка, и при подмене текст
  // прыгает. clampHeight подрезает копию по высоте, как карточка: 'natural' —
  // раскрыться до полной высоты текста, 'box' — сжаться до высоты видимого
  // заголовка карточки.
  const flyTo = (
    clone,
    from,
    to,
    fromStyle,
    toStyle,
    delay,
    { clampHeight = null } = {},
  ) => {
    const endHeight =
      clampHeight === 'natural'
        ? naturalHeightAt(clone, to.width, toStyle)
        : clampHeight === 'box'
          ? to.height
          : null;
    return animate(
      clone,
      [
        {
          transform: 'translate(0, 0)',
          width: `${from.width}px`,
          fontSize: `${fromStyle.fontSize}px`,
          lineHeight: `${fromStyle.lineHeight}px`,
          ...(endHeight === null ? {} : { height: `${from.height}px` }),
        },
        {
          transform: `translate(${to.left - from.left}px, ${to.top - from.top}px)`,
          width: `${to.width}px`,
          fontSize: `${toStyle.fontSize}px`,
          lineHeight: `${toStyle.lineHeight}px`,
          ...(endHeight === null ? {} : { height: `${endHeight}px` }),
        },
      ],
      { duration: MOVE_MS, delay, easing: FLY_EASING },
    );
  };

  const settled = () =>
    Promise.all(animations.map((animation) => animation.finished.catch(() => {})));

  const finish = () => {
    clones.forEach((clone) => clone.remove());
    animations.forEach((animation) => animation.cancel());
  };

  return { animate, flyTitle, flyOpacity, flyTo, settled, finish };
}

// Список дисциплины живёт в отдельной модалке под страницей редактора. На время
// появления списка поднимаем его внутренний слой над редактором и скрываем
// затемнение: иначе прозрачность списка осталась бы невидимой, а на месте белой
// страницы проступила бы тёмная подложка. restore возвращает всё как было.
export function stackListAboveEditor(content) {
  const listPaper = findListPaper();
  const listHeader = listPaper?.querySelector('.recordsScreenHeader');
  const listBody = listPaper?.querySelector('.recordsScreenBody');
  // Эффекты открытия снимаем: список должен появиться в своём цвете и с полным
  // контентом, а не с полупрозрачной шапкой посреди анимации.
  for (const element of [listPaper, listHeader, listBody]) {
    element?.getAnimations().forEach((animation) => animation.cancel());
  }

  // z-index модалки держит не root (он static), а внутренний слой.
  const listInner = listPaper?.closest('.mantine-Modal-inner');
  const editorInner = content.closest('.mantine-Modal-inner');
  const overlay = listPaper
    ?.closest('.mantine-Modal-root')
    ?.querySelector('.mantine-Modal-overlay');
  const saved = {
    zIndex: listInner?.style.zIndex ?? '',
    pointerEvents: listInner?.style.pointerEvents ?? '',
    overlayVisibility: overlay?.style.visibility ?? '',
  };

  if (listPaper) listPaper.style.opacity = '0';
  if (listInner && editorInner) {
    const editorZ = parseInt(getComputedStyle(editorInner).zIndex, 10);
    listInner.style.zIndex = String((Number.isFinite(editorZ) ? editorZ : 200) + 1);
    listInner.style.pointerEvents = 'none';
  }
  if (overlay) overlay.style.visibility = 'hidden';

  const restore = () => {
    if (listInner) {
      listInner.style.zIndex = saved.zIndex;
      listInner.style.pointerEvents = saved.pointerEvents;
    }
    if (overlay) overlay.style.visibility = saved.overlayVisibility;
  };

  return { listPaper, listHeader, listBody, restore };
}
