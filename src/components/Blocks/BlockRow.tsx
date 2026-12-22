import {
  IconAward,
  IconCalendarCheck,
  IconChevronRight,
  IconNotes,
  IconUser,
} from '@tabler/icons-react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { useEffect, useRef } from 'react';

import { blockSummary } from '@/pkg/blocks';
import type { Block } from '@/pkg/types';

type SortPoint = { x: number; y: number };

type BlockRowProps = {
  block: Block;
  // Значение из расписания или трекера, которое показывается, пока в блоке
  // нет своего текста.
  summaryFallback?: string;
  dragging?: boolean;
  sortOffset?: { dx: number; dy: number } | null;
  sortShift?: number;
  onClick: () => void;
  onSortStart?: (point: SortPoint) => void;
  onSortMove?: (x: number, y: number) => void;
  onSortEnd?: (point: SortPoint | null) => void;
};

const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_PX = 8;

function BlockIcon({ block }: { block: Block }) {
  if (block.type === 'note') return <IconNotes size={20} />;
  if (block.type === 'text') {
    return block.variant === 'teacher' ? <IconUser size={20} /> : <IconAward size={20} />;
  }
  return <IconCalendarCheck size={20} />;
}

export default function BlockRow({
  block,
  summaryFallback,
  dragging = false,
  sortOffset = null,
  sortShift = 0,
  onClick,
  onSortStart,
  onSortMove,
  onSortEnd,
}: BlockRowProps) {
  // Долгое нажатие превращает строку в перетаскиваемую. До срабатывания таймера
  // сдвиг больше 8px отменяет жест, поэтому список прокручивается обычным свайпом;
  // после — прокрутка гасится (см. непассивный touchmove ниже), а pointer capture
  // держит события, даже когда палец выходит за пределы строки.
  const rowRef = useRef<HTMLButtonElement | null>(null);
  const pressStartRef = useRef<SortPoint | null>(null);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
    active: boolean;
  } | null>(null);
  // Браузер присылает click после отпускания; без флага долгое нажатие ещё и
  // открыло бы экран блока.
  const skipClickRef = useRef(false);
  const skipClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      clearTimeout(pressTimerRef.current ?? undefined);
      clearTimeout(skipClickTimerRef.current ?? undefined);
    },
    [],
  );

  // React навешивает touchmove пассивно, поэтому preventDefault там не сработает.
  // Свой непассивный слушатель гасит прокрутку только после того, как жест стал
  // переносом: до этого список скроллится нативно.
  useEffect(() => {
    const element = rowRef.current;
    if (!element) return undefined;
    const handleTouchMove = (event: TouchEvent) => {
      if (holdRef.current?.active) event.preventDefault();
    };
    element.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => element.removeEventListener('touchmove', handleTouchMove);
  }, []);

  const cancelPress = () => {
    clearTimeout(pressTimerRef.current ?? undefined);
    pressTimerRef.current = null;
    pressStartRef.current = null;
  };

  const skipNextClick = () => {
    skipClickRef.current = true;
    clearTimeout(skipClickTimerRef.current ?? undefined);
    skipClickTimerRef.current = setTimeout(() => {
      skipClickRef.current = false;
    }, 800);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!onSortStart) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pressStartRef.current = { x: event.clientX, y: event.clientY };
    holdRef.current = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
      active: false,
    };
    clearTimeout(pressTimerRef.current ?? undefined);
    pressTimerRef.current = setTimeout(() => {
      pressTimerRef.current = null;
      pressStartRef.current = null;
      skipNextClick();
      const hold = holdRef.current;
      if (!hold) return;
      hold.active = true;
      try {
        rowRef.current?.setPointerCapture(hold.pointerId);
      } catch {
        // Без захвата перенос закончится, как только палец покинет строку.
      }
      onSortStart({ x: hold.lastX, y: hold.lastY });
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const hold = holdRef.current;
    if (hold?.active) {
      hold.lastX = event.clientX;
      hold.lastY = event.clientY;
      onSortMove?.(event.clientX, event.clientY);
      return;
    }
    const start = pressStartRef.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > LONG_PRESS_MOVE_PX) {
      cancelPress();
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const hold = holdRef.current;
    if (!hold || event.pointerId !== hold.pointerId) return;
    holdRef.current = null;
    if (!hold.active) {
      cancelPress();
      return;
    }
    skipNextClick();
    // У pointercancel координаты могут быть нулевыми — тогда оставляем последнюю
    // позицию из pointermove, а не пересчитываем по точке (0, 0).
    onSortEnd?.(event.type === 'pointercancel' ? null : { x: event.clientX, y: event.clientY });
  };

  // Соседние строки разъезжаются относительным top, сама строка едет за пальцем
  // через transform: так положение пальца не зависит от анимации соседей.
  const style: CSSProperties = {};
  if (sortShift) style.top = sortShift;
  if (dragging && sortOffset) style.transform = `translate(${sortOffset.dx}px, ${sortOffset.dy}px)`;

  let className = 'blockRow';
  if (block.type === 'note') className += ' blockRowNote';
  if (onSortStart) className += ' blockRowSortable';
  if (dragging) className += ' blockRowDragging';

  return (
    <button
      ref={rowRef}
      type="button"
      className={className}
      style={style}
      data-block-id={block.id}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={() => {
        if (skipClickRef.current) {
          skipClickRef.current = false;
          return;
        }
        onClick();
      }}
    >
      <span className="blockRowIcon">
        <BlockIcon block={block} />
      </span>
      <span className="blockRowTitle">{block.title}</span>
      <span className="blockRowSummary">
        <span className="blockRowSummaryText">{blockSummary(block, summaryFallback)}</span>
      </span>
      <span className="blockRowChevron">
        <IconChevronRight size={16} />
      </span>
    </button>
  );
}
