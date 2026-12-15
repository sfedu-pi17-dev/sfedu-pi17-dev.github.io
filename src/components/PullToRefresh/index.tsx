import './PullToRefresh.css';

import type { CSSProperties } from 'react';

type PullToRefreshSpinnerProps = {
  pull: number;
  spin: number;
  refreshing: boolean;
  settling: boolean;
  threshold: number;
};

// Индикатор свайпа-обновления: тот же кружок на экране расписания и на экранах
// записей, поэтому логика тяги остаётся в usePullToRefresh, а сюда приходят только
// её значения.
export default function PullToRefreshSpinner({
  pull,
  spin,
  refreshing,
  settling,
  threshold,
}: PullToRefreshSpinnerProps) {
  return (
    <div
      className="ptrSpinner"
      style={{
        transform: `translateY(${pull}px)`,
        opacity: Math.min(pull / threshold, 1),
        // Во время тяги — без transition (следуем за пальцем 1:1); при отпускании —
        // плавный подъём (возврат) и плавное затухание. Возврат запускается кадром позже
        // (см. хук), чтобы анимация реально стартовала.
        transition: settling
          ? 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.6s ease'
          : 'none',
      }}
    >
      <div
        className={refreshing ? 'ptrArrow ptrSpinning' : 'ptrArrow'}
        style={
          {
            transform: `rotate(${spin}deg)`,
            // Откат (spin→0) анимируем через transition. При перезагрузке transition выключен:
            // угол держится на стартовом, а непрерывное вращение ведёт CSS-анимация .ptrSpinning
            // (на compositor-треде, без JS-перерендеров тяжёлого расписания). --ptr-spin-from —
            // стартовый угол, чтобы анимация стартовала с текущего положения стрелки, без прыжка.
            transition:
              settling && !refreshing ? 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
            '--ptr-spin-from': `${spin}deg`,
          } as CSSProperties
        }
      >
        <svg viewBox="0 0 612 612" width="22" height="22" aria-hidden="true">
          <path
            d="M583.312,19.125C567.476,19.125,554.625,31.977,554.625,47.813v79.847C497.671,48.004,406.062,0,306,0C137.279,0,0,137.279,0,306s137.279,306,306,306c124.37,0,235.429-74.301,282.936-189.261c3.021-7.325,2.792-15.166-0.02-21.918c-2.812-6.789-8.224-12.507-15.567-15.548c-7.306-3.022-15.147-2.793-21.917,0.019c-6.771,2.812-12.489,8.243-15.53,15.549C497.308,494.267,407.057,554.625,306,554.625C168.912,554.625,57.375,443.088,57.375,306S168.912,57.375,306,57.375c85.795,0,163.901,43.471,209.399,114.75h-85.087c-15.836,0-28.688,12.852-28.688,28.688s12.852,28.688,28.688,28.688h153c15.836,0,28.688-12.852,28.688-28.688v-153C612,31.977,599.148,19.125,583.312,19.125z"
            fill="currentColor"
          />
        </svg>
      </div>
    </div>
  );
}
