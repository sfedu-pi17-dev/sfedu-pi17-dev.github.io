import { IconNotebook } from '@tabler/icons-react';
import './Homework.css';

// Точка входа в список ДЗ: стоит в строке пары рядом с меню «точки».
// Приглушена, когда заданий нет, но остаётся кликабельной — с неё начинают первое задание.
// Синим иконка становится только у пары с дедлайном незавершённого задания, а
// счётчик виден всегда, когда задания есть: количество важнее даты.
// На исключённой паре значок не подсвечиваем: строка выключена, акцент там лишний.
export default function HomeworkButton({ count = 0, dimmed = false, due = false, onClick }) {
  const hasUnfinished = count > 0;
  const isDue = due && !dimmed;
  const showBadge = hasUnfinished && !dimmed;
  const classes = ['homeworkBtn', isDue && 'homeworkBtnActive', dimmed && 'homeworkBtnDimmed']
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type="button"
      className={classes}
      aria-label={
        hasUnfinished ? `Домашнее задание, незавершённых: ${count}` : 'Домашнее задание'
      }
      onClick={onClick}
    >
      <IconNotebook size={16} />
      {showBadge && <span className="homeworkBadge">{count > 9 ? '9+' : count}</span>}
    </button>
  );
}
