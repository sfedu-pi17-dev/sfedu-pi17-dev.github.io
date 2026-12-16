import { ActionIcon, Group, Text } from '@mantine/core';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';

import { dayVisitCount } from '@/pkg/blocks';
import type { AttendanceBlock } from '@/pkg/types';

import { formatDay, monthGrid, monthLabel, pairWord, WEEKDAYS } from './attendanceFormat';

type AttendanceCalendarProps = {
  block: AttendanceBlock;
  today: string;
  year: number;
  month: number;
  onShiftMonth: (delta: number) => void;
  onDayClick: (date: string, count: number) => void;
};

export default function AttendanceCalendar({
  block,
  today,
  year,
  month,
  onShiftMonth,
  onDayClick,
}: AttendanceCalendarProps) {
  const { offset, days } = monthGrid(year, month);

  return (
    <div className="attendanceCalendar">
      <Group justify="space-between" gap="xs" wrap="nowrap">
        <ActionIcon
          variant="subtle"
          color="gray"
          size={32}
          aria-label="Предыдущий месяц"
          onClick={() => onShiftMonth(-1)}
        >
          <IconChevronLeft size={20} />
        </ActionIcon>
        <Text className="attendanceMonthTitle">{monthLabel(year, month)}</Text>
        <ActionIcon
          variant="subtle"
          color="gray"
          size={32}
          aria-label="Следующий месяц"
          onClick={() => onShiftMonth(1)}
        >
          <IconChevronRight size={20} />
        </ActionIcon>
      </Group>

      <div className="attendanceWeekdays">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} className="attendanceWeekday">
            {weekday}
          </span>
        ))}
      </div>

      <div className="attendanceDays">
        {days.map((cell, index) => {
          const count = dayVisitCount(block, cell.key);
          const marked = count > 0;
          const classes = ['attendanceDay'];
          if (marked) classes.push('attendanceDayMarked');
          if (cell.key === today) classes.push('attendanceDayToday');
          const label =
            formatDay(cell.key) + (marked ? `, отмечено ${count} ${pairWord(count)}` : '');
          return (
            <button
              key={cell.key}
              type="button"
              className={classes.join(' ')}
              style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
              disabled={cell.key > today}
              aria-label={label}
              onClick={() => onDayClick(cell.key, count)}
            >
              <span className="attendanceDayNum">{cell.day}</span>
              {count > 1 && <span className="attendanceDayCount">×{count}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
