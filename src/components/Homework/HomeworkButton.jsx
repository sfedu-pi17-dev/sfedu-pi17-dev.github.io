import { IconNotebook } from '@tabler/icons-react';
import './Homework.css';

// Точка входа на страницу дисциплины: стоит в строке пары рядом с меню «точки».
// Приглушена, когда записей нет, но остаётся кликабельной — с неё начинают первую.
// Синим иконка становится только у пары с дедлайном незавершённого задания, а
// счётчик виден всегда, когда записи есть: количество важнее даты.
// На исключённой паре значок не подсвечиваем: строка выключена, акцент там лишний.
export default function HomeworkButton({ count = 0, dimmed = false, due = false, onClick }) {
  const hasRecords = count > 0;
  const isDue = due && !dimmed;
  const showBadge = hasRecords && !dimmed;
  const classes = ['homeworkBtn', isDue && 'homeworkBtnActive', dimmed && 'homeworkBtnDimmed']
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type="button"
      className={classes}
      aria-label={
        hasRecords ? `Записи по дисциплине: ${count}` : 'Записи по дисциплине'
      }
      onClick={onClick}
    >
      <IconNotebook size={16} />
      {showBadge && <span className="homeworkBadge">{count > 9 ? '9+' : count}</span>}
    </button>
  );
}
