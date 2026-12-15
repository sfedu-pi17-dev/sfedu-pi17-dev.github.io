import { type MouseEvent, type PointerEvent, type TransitionEvent, useRef, useState } from 'react';

export type SwipeDirection = 'next' | 'prev';

type Gesture = {
  startX: number;
  startY: number;
  axis: 'x' | 'y' | null;
  dir: SwipeDirection | null;
  pointerId: number;
  lastDx: number;
  // Шаг ленты — ширина панели.
  step: number;
};

type UseSwipeTabsOptions = {
  enabled: boolean;
  // Синхронная проверка «жест занят другим взаимодействием» (например, идёт
  // перетаскивание карточки): state успевает обновиться не к первому pointermove.
  isBlocked?: () => boolean;
  canSwipe: (direction: SwipeDirection) => boolean;
  onSwipe: (direction: SwipeDirection) => void;
};

const AXIS_DEAD_ZONE = 8;
// После горизонтального свайпа браузер всё равно может прислать click по карточке —
// гасим его одним перехватом на контейнере, иначе свайп открывал бы редактор.
const CLICK_GUARD_MS = 400;

// Механика свайпа между вкладками списка — как у карусели дней: ось определяется
// по мёртвой зоне, лента едет за пальцем 1:1, по отпусканию докручивается до
// соседней вкладки. onSwipe вызывается после transition, поэтому смена фильтра
// происходит уже на конечной позиции ленты, без рывка.
export function useSwipeTabs({ enabled, isBlocked, canSwipe, onSwipe }: UseSwipeTabsOptions) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const pendingRef = useRef<SwipeDirection | null>(null);
  const skipClickRef = useRef(false);
  const skipClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [drag, setDrag] = useState({ x: 0 });
  const [settling, setSettling] = useState(false);
  // Текущий сдвиг синхронно: state обновляется асинхронно, а в pointerup нужно
  // знать, сдвинется ли лента вообще — без изменения transform transitionend
  // не придёт и докрутка зависнет.
  const dragRef = useRef(0);

  const applyDrag = (x: number) => {
    dragRef.current = x;
    setDrag({ x });
  };

  const skipNextClick = () => {
    skipClickRef.current = true;
    if (skipClickTimerRef.current) clearTimeout(skipClickTimerRef.current);
    skipClickTimerRef.current = setTimeout(() => {
      skipClickRef.current = false;
    }, CLICK_GUARD_MS);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!enabled) return;
    if (settling) {
      // Тап или новый жест во время докрутки отменяет ожидание transitionend:
      // иначе его событие, пришедшее уже после смены вкладки, применит старый
      // свайп ещё раз и покажет не тот список.
      const commit = pendingRef.current;
      pendingRef.current = null;
      setSettling(false);
      applyDrag(0);
      if (commit) onSwipe(commit);
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Поля ввода не тянем: там горизонтальный жест — это выделение текста.
    // Кнопки и ссылки свайпом не ломаются: клик после жеста гасится ниже.
    if ((event.target as Element).closest('input, textarea, select')) return;
    // Шаг — ширина панели, а не ленты: у ленты есть боковые отступы, на которые
    // панель уже.
    const pane = trackRef.current?.firstElementChild;
    gestureRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      axis: null,
      dir: null,
      pointerId: event.pointerId,
      lastDx: 0,
      step: pane?.clientWidth || 0,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || settling) return;
    // Сортировка включается долгим нажатием уже после pointerdown. Если жест
    // перехватить сейчас, мы забрали бы capture у карточки и перетаскивание
    // застыло бы на месте — поэтому отпускаем жест, как только она началась.
    if (!enabled || isBlocked?.()) {
      gestureRef.current = null;
      applyDrag(0);
      return;
    }
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (gesture.axis === null) {
      if (Math.abs(dx) <= AXIS_DEAD_ZONE && Math.abs(dy) <= AXIS_DEAD_ZONE) return;
      gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (gesture.axis === 'y') {
        gestureRef.current = null;
        return;
      }
      // Захват нужен, только когда жест уже горизонтальный: до этого тап по
      // карточке должен дойти до неё. После захвата click по карточке не сработает.
      try {
        event.currentTarget.setPointerCapture(gesture.pointerId);
      } catch {
        // Без захвата жест просто оборвётся, если палец выйдет за панель.
      }
    }
    gesture.dir = dx < 0 ? 'next' : 'prev';
    gesture.lastDx = dx;
    // Клэмпим к ширине панели и только к той стороне, куда есть соседняя
    // вкладка: у крайней лента не должна показывать пустоту за ней.
    const step = gesture.step || 1;
    const min = canSwipe('next') ? -step : 0;
    const max = canSwipe('prev') ? step : 0;
    applyDrag(Math.max(min, Math.min(max, dx)));
  };

  const onPointerUp = () => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture || settling) return;
    if (gesture.axis !== 'x') return;
    const step = gesture.step || 1;
    const threshold = Math.max(50, 0.25 * step);
    const moved = Math.abs(gesture.lastDx) > AXIS_DEAD_ZONE;
    if (moved) skipNextClick();
    if (!enabled || isBlocked?.()) {
      applyDrag(0);
      return;
    }
    const direction = gesture.dir;
    const commit =
      moved && direction && Math.abs(gesture.lastDx) > threshold && canSwipe(direction)
        ? direction
        : null;
    const target = commit ? (commit === 'next' ? -step : step) : 0;
    // Сдвига нет (например, у крайней вкладки тянули в запрещённую сторону) —
    // анимировать нечего, transitionend не придёт, и докрутка зависла бы.
    if (target === dragRef.current) {
      pendingRef.current = null;
      setSettling(false);
      // Сдвиг обнуляем вместе со сменой вкладки: в новой раскладке панелей
      // старый сдвиг уже означал бы другую соседнюю вкладку.
      applyDrag(0);
      if (commit) onSwipe(commit);
      return;
    }
    pendingRef.current = commit;
    applyDrag(target);
    setSettling(true);
  };

  const onPointerCancel = () => {
    gestureRef.current = null;
    pendingRef.current = null;
    applyDrag(0);
    setSettling(false);
  };

  const onTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    // Анимации transform у карточек внутри ленты всплывают сюда же — ждём только
    // докрутку самой ленты.
    if (event.target !== event.currentTarget) return;
    if (event.propertyName !== 'transform' || !settling) return;
    const commit = pendingRef.current;
    pendingRef.current = null;
    setSettling(false);
    applyDrag(0);
    if (commit) onSwipe(commit);
  };

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!skipClickRef.current) return;
    skipClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  return {
    trackRef,
    drag,
    settling,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onClickCapture,
    },
    onTransitionEnd,
  };
}
