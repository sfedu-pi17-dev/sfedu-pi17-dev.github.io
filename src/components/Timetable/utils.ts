import type { ExamSession, VacationPeriod } from '@/pkg/calendar';
import { getMinutesRemaining, getPairBreakInfo, LECTURE_TIMES } from '@/pkg/domain';
import type { DayCode, LectureTimes, LectureTimeState, WeekType } from '@/pkg/types';

export const DAY_LABELS: Record<DayCode, string> = {
  пн: 'Пн',
  вт: 'Вт',
  ср: 'Ср',
  чт: 'Чт',
  пт: 'Пт',
  сб: 'Сб',
};

// Дата в формате дд.мм для подписи под днём недели.
export const formatDayDate = (d: Date): string =>
  `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;

const formatDateKey = (key: string): string => {
  const [year, month, day] = key.split('-');
  return `${day}.${month}.${year}`;
};

export const formatPeriodRange = (period: VacationPeriod | ExamSession): string =>
  `${formatDateKey(period.start)} — ${formatDateKey(period.end)}`;

export type RemainingLabel = {
  label: string;
  time: string;
  breakLabel: string | null;
};

// Подпись под временем актуальной пары: «до конца Xч Yм» для идущей пары,
// «до начала …» для следующей. Нулевые часы/минуты не выводим, секунды (0 минут)
// не показываем вовсе. У идущей пары добавляем «перерыв в ЧЧ:ММ», пока он ещё
// не наступил (внутренний перерыв пары — через 45 мин от начала). times — карта
// «номер пары -> время» для пары с переопределением.
export const formatRemainingLabel = (
  state: LectureTimeState,
  date: Date,
  times: LectureTimes = LECTURE_TIMES,
): RemainingLabel | null => {
  const mins = getMinutesRemaining(state, date, times);
  if (!mins) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h}ч`);
  if (m) parts.push(`${m}м`);
  const label = state.status === 'ongoing' ? 'до конца' : 'до начала';
  const breakInfo = getPairBreakInfo(state, date, times);
  return {
    label,
    time: parts.join(' '),
    breakLabel: breakInfo && breakInfo.remaining > 0 ? breakInfo.time : null,
  };
};

// Аудитория считается числовой, если состоит только из цифр и разделителей (пробел, дефис).
export const isNumericAudience = (s: unknown): boolean =>
  /^[\d\s-]+$/.test(String(s ?? '').trim()) && String(s ?? '').trim() !== '';

// Тип недели (верхняя/нижняя) для произвольного сдвига: чётный сдвиг — та же неделя,
// нечётный — противоположная. Нужен панелям карусели, которые живут в соседних неделях.
export const weekForOffset = (off: number, currentWeek: WeekType): WeekType =>
  off % 2 === 0 ? currentWeek : currentWeek === 'upper' ? 'lower' : 'upper';
