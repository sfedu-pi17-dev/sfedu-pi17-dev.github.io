import { dateKey } from '@/pkg/domain';

const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

export const WEEKDAYS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'] as const;

export type MonthDay = { key: string; day: number };

export function monthLabel(year: number, month: number): string {
  return `${MONTHS[month]} ${year}`;
}

// Неделя начинается с понедельника; offset — сколько клеток пропустить до первого
// числа, чтобы не заводить пустые элементы с ключами по индексу.
export function monthGrid(year: number, month: number): { offset: number; days: MonthDay[] } {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const total = new Date(year, month + 1, 0).getDate();
  const days: MonthDay[] = [];
  for (let day = 1; day <= total; day += 1) {
    days.push({ key: dateKey(new Date(year, month, day)), day });
  }
  return { offset, days };
}

export function formatDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS_GENITIVE[month - 1]} ${year}`;
}

export function pairWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'пара';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'пары';
  return 'пар';
}
