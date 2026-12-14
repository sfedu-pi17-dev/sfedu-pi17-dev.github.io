import { IconNotebook } from '@tabler/icons-react';
import './Homework.css';

// Точка входа в список ДЗ: стоит в строке пары рядом с меню «точки».
// Приглушена, когда заданий нет, но остаётся кликабельной — с неё начинают первое задание.
// На исключённой паре значок не подсвечиваем: строка выключена, акцент там лишний.
export default function HomeworkButton({ count = 0, dimmed = false, onClick }) {
  const hasUnfinished = count > 0;
  const isActive = hasUnfinished && !dimmed;
  const classes = ['homeworkBtn', isActive && 'homeworkBtnActive', dimmed && 'homeworkBtnDimmed']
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
      {isActive && <span className="homeworkBadge">{count > 9 ? '9+' : count}</span>}
    </button>
  );
}
