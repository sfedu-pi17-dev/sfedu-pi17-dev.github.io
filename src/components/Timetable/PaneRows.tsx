import { Menu, Text } from '@mantine/core';
import { IconChristmasTree, IconDotsVertical } from '@tabler/icons-react';

import RecordsButton from '@/components/Records/RecordsButton';
import { getDayOff } from '@/pkg/calendar';
import { dateKey, formatTeacher, getSlotState, isCancelledOn } from '@/pkg/domain';
import { GYM_DISCIPLINE } from '@/pkg/records';
import type {
  DayCode,
  LectureTimes,
  LectureTimeState,
  ScheduleChange,
  ScheduleChanges,
  ScheduleRecord,
  Slot,
  WeekType,
} from '@/pkg/types';

import { ChangedAudience, ChangedDiscipline } from './DiffCells';
import TimeRange from './TimeRange';
import { formatPeriodRange, formatRemainingLabel, isNumericAudience } from './utils';

type Pane = {
  day: DayCode;
  week: WeekType;
  weekDayMap: Record<string, Record<number, ScheduleRecord>>;
  dayDates: Record<DayCode, Date>;
  times: LectureTimes;
};

type PairSel = {
  toggle: (slot: Slot) => void;
  isActive: (slot: Slot) => boolean;
  isInactive: (slot: Slot) => boolean;
};

type GymSel = {
  addGym: (slot: Slot) => void;
  removeGym: (slot: Slot) => void;
  isGym: (slot: Slot) => boolean;
};

type ExtraSel = {
  toggleExtra: (discipline: string) => void;
  isExtraDisabled: (entry: ScheduleRecord | null | undefined) => boolean;
};

type RecordsSel = {
  unfinishedFor: (discipline: string) => number;
  dueOn: (discipline: string, date: string) => boolean;
};

type PaneRowsProps = {
  pane: Pane;
  changes: ScheduleChanges;
  now: Date;
  highlight?: LectureTimeState | null;
  pairSel?: PairSel | null;
  gymSel?: GymSel | null;
  extraSel?: ExtraSel | null;
  recordsSel?: RecordsSel | null;
  recordsEnabled?: boolean;
  onOpenRecords?: (discipline: string) => void;
};

// Ряды одного дня (6 пар) для одной панели карусели. highlight — состояние текущей/
// следующей пары, передаётся только средней панели (там, где выбранный день); у соседних
// панелей его нет, поэтому без подсветки и подписи «до конца/начала».
// Изменения читаются по неделе конкретной панели (changes[pane.week]), а не по
// глобальной — соседние недели могут содержать свой diff.
// pane.times — актуальное время каждой пары дня с каскадным сдвигом переопределений;
// по нему же считаем подпись «до конца/начала», чтобы она шла по реальному времени.
export default function PaneRows({
  pane,
  changes,
  now,
  highlight,
  pairSel,
  gymSel,
  extraSel,
  recordsSel,
  recordsEnabled,
  onOpenRecords,
}: PaneRowsProps) {
  const { day, week, weekDayMap, dayDates, times } = pane;
  const { toggle, isActive, isInactive } = pairSel || {
    toggle: () => {},
    isActive: () => true,
    isInactive: () => false,
  };
  const { addGym, removeGym, isGym } = gymSel || {
    addGym: () => {},
    removeGym: () => {},
    isGym: () => false,
  };
  const { toggleExtra, isExtraDisabled } = extraSel || {
    toggleExtra: () => {},
    isExtraDisabled: () => false,
  };
  const { unfinishedFor, dueOn } = recordsSel || { unfinishedFor: () => 0, dueOn: () => false };
  const openRecords = onOpenRecords || (() => {});
  const weekChanges = changes[week] || {};
  const pairChange = (day: string, num: number): ScheduleChange | null =>
    weekChanges[day]?.[num] || null;
  const lectureRemaining = highlight ? formatRemainingLabel(highlight, now, times) : null;
  const dayOff = getDayOff(dayDates[day]);

  if (dayOff) {
    const title =
      dayOff.kind === 'vacation'
        ? dayOff.period.title
        : dayOff.kind === 'exam'
          ? 'Сессия'
          : 'Выходной';
    const detail =
      dayOff.kind === 'vacation'
        ? formatPeriodRange(dayOff.period)
        : dayOff.kind === 'exam'
          ? `${dayOff.period.title} · ${formatPeriodRange(dayOff.period)}`
          : dayOff.newYear
            ? 'Новогодние праздники'
            : 'Нерабочий праздничный день';
    return (
      <div className="scheduleDayOff" role="row">
        {dayOff.kind === 'holiday' && dayOff.newYear && (
          <IconChristmasTree size={32} className="scheduleDayOffIcon" aria-hidden />
        )}
        <div className="scheduleDayOffTitle">{title}</div>
        <div className="scheduleDayOffDetail">{detail}</div>
      </div>
    );
  }

  return Array.from({ length: 6 }, (_, i) => {
    const number = i + 1;
    const entry = weekDayMap[day][number];
    const change = pairChange(day, number);
    const cancelled = isCancelledOn(entry?.cancelDate, dayDates[day]);
    // Состояние слота (пустой/«не ходить»/физ-ра/добор/посещаемая) и доступные действия меню —
    // чистая функция в domain.js. Тут только читаем результат и дергаем выбранные ходы:
    // toggle() для «не ходить», removeGym()/addGym() для физ-ры, toggleExtra() для добора.
    const {
      slot,
      sel,
      extra,
      active,
      gym,
      rowMenu,
      showGymItem,
      gymItemLabel,
      showExtraItem,
      extraItemLabel,
      dimmed,
    } = getSlotState(entry, {
      week,
      day,
      lectureNumber: number,
      isActive,
      isInactive,
      isGym,
      isExtraDisabled,
    });
    // Записи привязываем к дисциплине; у физ-ры дисциплины из CSV нет, поэтому
    // её список живёт под постоянной подписью. В режиме diff непонятно, к какому
    // предмету относить список, поэтому там значка нет. Функционал можно
    // выключить в настройках.
    const recordsDiscipline =
      recordsEnabled && !change ? (gym ? GYM_DISCIPLINE : entry?.discipline || null) : null;
    // Синяя подсветка кнопки записей — только когда дедлайн незавершённого задания
    // приходится на дату именно этой пары; счётчик записей от дат не зависит.
    const recordsDue = recordsDiscipline ? dueOn(recordsDiscipline, dateKey(dayDates[day])) : false;
    // «Поставить {дисциплину}» отменяет физ-ру: пара снова посещается, слой физ-ры убираем.
    const toggleAttendance = () => {
      toggle(slot);
      if (!active) removeGym(slot);
    };
    const classes = [
      'scheduleRow',
      number === highlight?.num ? 'currentLecture' : null,
      change ? 'changedPair' : null,
      cancelled ? 'cancelledPair' : null,
      dimmed ? 'groupDimmed' : null,
    ]
      .filter(Boolean)
      .join(' ');
    // Время пары из таблицы дня (учитывает каскадный сдвиг переопределений).
    const lectureTime = times[number] || '';
    return (
      <div key={number} role="row" className={classes}>
        <div role="cell" className="colNumTime">
          <span className="lectureNum">{number}</span>
          <TimeRange
            value={lectureTime}
            highlight={
              highlight?.num === number ? (highlight.status === 'ongoing' ? 'end' : 'start') : null
            }
            breakTime={highlight?.num === number ? lectureRemaining?.breakLabel || null : null}
          />
          {highlight?.num === number && lectureRemaining && (
            <span className="timeRemaining">
              {lectureRemaining.label}&#32;
              <span className="timeRemainingTime">{lectureRemaining.time}</span>
            </span>
          )}
        </div>
        <div role="cell" className="subjectCell">
          {gym ? (
            <>
              {/* Физ-ра отображается как обычная дисциплина (.subjectName); ниже зачёркнутая
                  пометка, какую пару она перекрывает. Точек у физ-ры нет — меню одно у строки. */}
              <div className="subjectName">Физ-ра</div>
              {entry?.discipline && <div className="replacedBlock">{entry.discipline}</div>}
            </>
          ) : (
            <>
              {cancelled && <span className="cancelBadge">отменена</span>}
              {change ? (
                <ChangedDiscipline change={change} />
              ) : entry?.discipline ? (
                <>
                  <div className="subjectName">
                    <span className="subjectNameText">{entry.discipline}</span>{' '}
                    {/* У добора после названия серая пометка ({формат}/добор) — отличает
                        дополнительные пары от обычных. Без формата остаётся просто (добор). */}
                    {extra ? (
                      <span className="formatText">
                        ({[entry.format, 'добор'].filter(Boolean).join('/')})
                      </span>
                    ) : (
                      entry.format && <span className="formatText">({entry.format})</span>
                    )}
                    {entry.subgroup && <span className="subgroupText">{entry.subgroup}</span>}
                  </div>
                  {entry.teacher && (
                    <div className="subjectTeacher">{formatTeacher(entry.teacher)}</div>
                  )}
                </>
              ) : (
                <Text size="sm" c="dimmed">
                  —
                </Text>
              )}
            </>
          )}
        </div>
        <div role="cell" className="colAud">
          {gym ? (
            // У физ-ры нет аудитории — оставляем ячейку пустой, время не трогаем.
            <span className="audText"></span>
          ) : change ? (
            <ChangedAudience change={change} />
          ) : (
            <span className={isNumericAudience(entry?.audience) ? 'audNum' : 'audText'}>
              {entry?.audience || ''}
            </span>
          )}
        </div>
        {(recordsDiscipline || rowMenu) && (
          <div
            className="rowActions"
            // не даём клику по кнопкам начать свайп карусели (у неё pointer-обработчики выше)
            onPointerDown={(e) => e.stopPropagation()}
          >
            {recordsDiscipline && (
              <RecordsButton
                count={unfinishedFor(recordsDiscipline)}
                dimmed={dimmed}
                due={recordsDue}
                onClick={() => openRecords(recordsDiscipline)}
              />
            )}
            {rowMenu && (
              <Menu position="top-end" width={232} classNames={{ dropdown: 'pairMenu' }}>
                <Menu.Target>
                  <button type="button" className="groupMenuBtn" aria-label="Действия пары">
                    <IconDotsVertical size={16} />
                  </button>
                </Menu.Target>
                <Menu.Dropdown>
                  {sel && (
                    <Menu.Item onClick={toggleAttendance}>
                      {active
                        ? `Убрать ${entry?.discipline || 'эту пару'}`
                        : `Поставить ${entry?.discipline || 'эту пару'}`}
                    </Menu.Item>
                  )}
                  {showGymItem && (
                    <Menu.Item onClick={() => (gym ? removeGym(slot) : addGym(slot))}>
                      {gymItemLabel}
                    </Menu.Item>
                  )}
                  {showExtraItem && (
                    <Menu.Item onClick={() => entry && toggleExtra(entry.discipline)}>
                      {extraItemLabel}
                    </Menu.Item>
                  )}
                </Menu.Dropdown>
              </Menu>
            )}
          </div>
        )}
      </div>
    );
  });
}
