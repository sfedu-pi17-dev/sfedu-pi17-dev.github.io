import type { PointerEvent as ReactPointerEvent } from 'react';
import { useRef, useState } from 'react';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_DISTANCE = 30;
const MOVE_THRESHOLD = 4;

type View = { scale: number; x: number; y: number };
type Point = { x: number; y: number };

type PanGesture = {
  mode: 'tap' | 'pan';
  base: View;
  startX: number;
  startY: number;
  moved: boolean;
};

type PinchGesture = {
  mode: 'pinch';
  base: View;
  distance: number;
  midpoint: Point;
};

type Gesture = PanGesture | PinchGesture;

const INITIAL_VIEW: View = { scale: 1, x: 0, y: 0 };

const clampScale = (scale: number) => Math.min(MAX_SCALE, Math.max(1, scale));

// Кадр не должен уезжать за свой край: при увеличении разрешаем сдвиг ровно
// на столько, на сколько картинка стала больше экрана, иначе она «теряется».
function clampView({ scale, x, y }: View, width: number, height: number): View {
  const minX = width * (1 - scale);
  const minY = height * (1 - scale);
  return {
    scale,
    x: Math.min(0, Math.max(minX, x)),
    y: Math.min(0, Math.max(minY, y)),
  };
}

function startPinch(base: View, a: Point, b: Point, rect: DOMRect): PinchGesture {
  return {
    mode: 'pinch',
    base,
    distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
    midpoint: {
      x: (a.x + b.x) / 2 - rect.left,
      y: (a.y + b.y) / 2 - rect.top,
    },
  };
}

type RecordsViewerImageProps = {
  url?: string | null;
  alt?: string;
};

// Фото с жестами: щипок двумя пальцами (pinch), двойной тап/клик — приблизить
// в точку нажатия или вернуть исходный масштаб, одним пальцем в увеличенном
// виде фото можно двигать. transform-origin: 0 0 у картинки — тогда все
// координаты жестов совпадают с координатами сцены без поправок на центр.
export default function RecordsViewerImage({ url, alt }: RecordsViewerImageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View>(INITIAL_VIEW);
  const pointersRef = useRef(new Map<number, Point>());
  const gestureRef = useRef<Gesture | null>(null);
  const lastTapRef = useRef({ time: 0, x: 0, y: 0 });
  const [view, setView] = useState<View>(INITIAL_VIEW);
  const [gesturing, setGesturing] = useState(false);

  const applyView = (next: View) => {
    viewRef.current = next;
    setView(next);
  };

  const stageRect = () => stageRef.current?.getBoundingClientRect() ?? new DOMRect();

  const zoomAt = (clientX: number, clientY: number, targetScale: number) => {
    const rect = stageRect();
    const current = viewRef.current;
    const scale = clampScale(targetScale);
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const ratio = scale / current.scale;
    applyView(
      clampView(
        {
          scale,
          x: px - (px - current.x) * ratio,
          y: py - (py - current.y) * ratio,
        },
        rect.width,
        rect.height,
      ),
    );
  };

  const toggleZoom = (clientX: number, clientY: number) => {
    if (viewRef.current.scale > 1) {
      applyView(INITIAL_VIEW);
      return;
    }
    zoomAt(clientX, clientY, DOUBLE_TAP_SCALE);
  };

  const handleTap = (event: { clientX: number; clientY: number }) => {
    const now = Date.now();
    const last = lastTapRef.current;
    const isDouble =
      now - last.time <= DOUBLE_TAP_MS &&
      Math.hypot(event.clientX - last.x, event.clientY - last.y) <= DOUBLE_TAP_DISTANCE;
    if (isDouble) {
      lastTapRef.current = { time: 0, x: 0, y: 0 };
      toggleZoom(event.clientX, event.clientY);
      return;
    }
    lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Захват не критичен: без него жест просто оборвётся, если палец уйдёт с кадра.
    }
    const pointers = pointersRef.current;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const rect = stageRect();

    if (pointers.size === 1) {
      const base = viewRef.current;
      gestureRef.current = {
        mode: base.scale > 1 ? 'pan' : 'tap',
        base,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
      };
      return;
    }

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      gestureRef.current = startPinch(viewRef.current, a, b, rect);
      setGesturing(true);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    const gesture = gestureRef.current;
    if (!gesture) return;
    const rect = stageRect();

    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      if (gesture.mode !== 'pinch') {
        gestureRef.current = startPinch(viewRef.current, a, b, rect);
        return;
      }
      const distance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const scale = clampScale(gesture.base.scale * (distance / gesture.distance));
      const midX = (a.x + b.x) / 2 - rect.left;
      const midY = (a.y + b.y) / 2 - rect.top;
      // Точка картинки, лежавшая под пальцами в начале жеста, остаётся под ними.
      const anchorX = (gesture.midpoint.x - gesture.base.x) / gesture.base.scale;
      const anchorY = (gesture.midpoint.y - gesture.base.y) / gesture.base.scale;
      applyView(
        clampView(
          { scale, x: midX - anchorX * scale, y: midY - anchorY * scale },
          rect.width,
          rect.height,
        ),
      );
      return;
    }

    if (gesture.mode !== 'pan' && gesture.mode !== 'tap') return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.moved) {
      if (Math.hypot(dx, dy) <= MOVE_THRESHOLD) return;
      gesture.moved = true;
      setGesturing(true);
    }
    applyView(
      clampView(
        { scale: gesture.base.scale, x: gesture.base.x + dx, y: gesture.base.y + dy },
        rect.width,
        rect.height,
      ),
    );
  };

  const forgetPointer = (event: ReactPointerEvent<HTMLDivElement>): Gesture | null => {
    const pointers = pointersRef.current;
    if (!pointers.has(event.pointerId)) return null;
    pointers.delete(event.pointerId);
    return gestureRef.current;
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = forgetPointer(event);
    if (!gesture) return;
    const pointers = pointersRef.current;

    if (pointers.size === 0) {
      if (gesture.mode !== 'pinch' && !gesture.moved) handleTap(event);
      gestureRef.current = null;
      setGesturing(false);
      return;
    }

    if (gesture.mode === 'pinch' && pointers.size === 1) {
      // Один палец после щипка продолжает жест как перетаскивание.
      const [remaining] = [...pointers.values()];
      gestureRef.current = {
        mode: 'pan',
        base: viewRef.current,
        startX: remaining.x,
        startY: remaining.y,
        moved: true,
      };
    }
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = forgetPointer(event);
    if (!gesture) return;
    if (pointersRef.current.size === 0) {
      gestureRef.current = null;
      setGesturing(false);
    }
  };

  const zoomed = view.scale > 1;
  let stageClass = 'recordsViewerStage';
  if (gesturing) stageClass += ' recordsViewerStageGesturing';
  let imageClass = 'recordsViewerImage';
  if (zoomed) imageClass += ' recordsViewerImageZoomed';

  return (
    <div
      ref={stageRef}
      className={stageClass}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <img
        src={url ?? undefined}
        alt={alt}
        className={imageClass}
        draggable={false}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
      />
    </div>
  );
}
