import './Tabs.css';

import { SegmentedControl } from '@mantine/core';
import type { ReactNode } from 'react';

import { useSwipeTabs } from '@/components/ui/Tabs/useSwipeTabs';

export type TabItem<T extends string = string> = {
  value: T;
  label: string;
  content: ReactNode;
};

type TabsProps<T extends string> = {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
  swipeEnabled?: boolean;
  isSwipeBlocked?: () => boolean;
};

// Готовый таб-компонент для UI-кита: сегментированный переключатель плюс
// свайпаемая лента панелей. Содержимое панелей передаёт вызывающий экран,
// поэтому компонент не завязан на конкретный список.
export default function Tabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
  swipeEnabled = true,
  isSwipeBlocked,
}: TabsProps<T>) {
  const currentIndex = Math.max(
    0,
    items.findIndex((item) => item.value === value),
  );
  const current = items[currentIndex];
  const step = (direction: 'next' | 'prev') => currentIndex + (direction === 'next' ? 1 : -1);

  const { trackRef, drag, settling, handlers, onTransitionEnd } = useSwipeTabs({
    enabled: swipeEnabled && items.length > 1,
    isBlocked: isSwipeBlocked,
    canSwipe: (direction) => {
      const next = step(direction);
      return next >= 0 && next < items.length;
    },
    onSwipe: (direction) => {
      const next = items[step(direction)];
      if (next) onChange(next.value);
    },
  });

  if (!current) return null;

  // Соседние вкладки монтируем только на время свайпа: лента должна быть
  // заполнена с обеих сторон, иначе уезжающая панель обрезалась бы рамкой.
  const swipeActive = drag.x !== 0 || settling;
  const firstPane = swipeActive ? Math.max(0, currentIndex - 1) : currentIndex;
  const lastPane = swipeActive ? Math.min(items.length - 1, currentIndex + 1) : currentIndex;
  const panes = items.slice(firstPane, lastPane + 1);
  const trackShift = currentIndex - firstPane;

  const rootClass = className ? `uiTabs ${className}` : 'uiTabs';

  return (
    <div className={rootClass} {...handlers}>
      <div className="uiTabsBar">
        <SegmentedControl
          className="uiTabsControl"
          withItemsBorders={false}
          size="xs"
          radius="xl"
          value={value}
          onChange={(next) => {
            if (items.some((item) => item.value === next)) onChange(next as T);
          }}
          data={items.map((item) => ({ value: item.value, label: item.label }))}
          aria-label={ariaLabel}
        />
      </div>
      <div className="uiTabsViewport">
        <div
          ref={trackRef}
          className={`uiTabsTrack${swipeActive ? ' uiTabsTrackDragging' : ''}${
            settling ? ' uiTabsTrackSettling' : ''
          }`}
          style={{
            transform:
              trackShift === 0
                ? `translateX(${drag.x}px)`
                : `translateX(calc(-100% + ${drag.x}px))`,
          }}
          onTransitionEnd={onTransitionEnd}
        >
          {panes.map((item) => (
            <div
              key={item.value}
              className="uiTabsPane"
              aria-hidden={item.value !== value || undefined}
            >
              {item.content}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
