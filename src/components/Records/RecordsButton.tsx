import './Records.css';

import { IconNotebook } from '@tabler/icons-react';

type RecordsButtonProps = {
  count?: number;
  dimmed?: boolean;
  due?: boolean;
  onClick?: () => void;
};

// Точка входа на страницу дисциплины: стоит в строке пары рядом с меню «точки».
// Приглушена, когда записей нет, но остаётся кликабельной — с неё начинают первую.
// Синим иконка становится только у пары с дедлайном незавершённого задания, а
// счётчик виден всегда, когда записи есть: количество важнее даты.
// На исключённой паре значок не подсвечиваем: строка выключена, акцент там лишний.
export default function RecordsButton({
  count = 0,
  dimmed = false,
  due = false,
  onClick,
}: RecordsButtonProps) {
  const hasRecords = count > 0;
  const isDue = due && !dimmed;
  const showBadge = hasRecords && !dimmed;
  const classes = ['recordsBtn', isDue && 'recordsBtnActive', dimmed && 'recordsBtnDimmed']
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type="button"
      className={classes}
      aria-label={hasRecords ? `Задания по дисциплине: ${count}` : 'Задания по дисциплине'}
      onClick={onClick}
    >
      <IconNotebook size={16} />
      {showBadge && <span className="recordsBadge">{count > 9 ? '9+' : count}</span>}
    </button>
  );
}
