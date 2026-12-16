import './Attendance.css';

import { Button, Group, Progress, Stack, Text } from '@mantine/core';
import { IconCheck } from '@tabler/icons-react';
import { useState } from 'react';

import BlockScreenShell from '@/components/Blocks/BlockScreenShell';
import { useBackScreen } from '@/hooks/useBackScreen';
import type { AttendanceDraft } from '@/pkg/blocks';
import {
  addVisit,
  attendanceStats,
  createAttendanceBlock,
  dayVisitCount,
  removeVisits,
  resetVisits,
} from '@/pkg/blocks';
import { dateKey } from '@/pkg/domain';
import type { AttendanceBlock } from '@/pkg/types';

import AttendanceCalendar from './AttendanceCalendar';
import AttendanceDayDialog from './AttendanceDayDialog';
import AttendanceForm from './AttendanceForm';

type AttendanceScreenProps = {
  block: AttendanceBlock | null;
  blockId: string;
  onSave: (block: AttendanceBlock) => void;
  onDelete: () => void;
  onClose: () => void;
};

function currentPeriod(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

export default function AttendanceScreen({
  block,
  blockId,
  onSave,
  onDelete,
  onClose,
}: AttendanceScreenProps) {
  const [today] = useState(() => dateKey(new Date()));
  const [period, setPeriod] = useState(currentPeriod);
  const [editing, setEditing] = useState(false);
  const [day, openDay, closeDay] = useBackScreen<string>();

  const handleClose = () => {
    if (editing) setEditing(false);
    else onClose();
  };

  const shiftMonth = (delta: number) => {
    setPeriod((current) => {
      const next = new Date(current.year, current.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const saveDraft = (draft: AttendanceDraft) => {
    if (block) {
      onSave({
        ...block,
        title: draft.title,
        maxPairs: draft.maxPairs,
        initialVisited: draft.initialVisited,
        pointsPerPair: draft.pointsPerPair,
      });
      setEditing(false);
      return;
    }
    onSave(createAttendanceBlock(blockId, draft));
  };

  const reset = () => {
    if (!block) return;
    onSave(resetVisits(block));
    setEditing(false);
  };

  const addToday = () => {
    if (block) onSave(addVisit(block, today));
  };

  const handleDayClick = (date: string, count: number) => {
    if (!block) return;
    if (count > 0) openDay(date);
    else onSave(addVisit(block, date));
  };

  const addAnother = () => {
    if (block && day) onSave(addVisit(block, day));
    closeDay();
  };

  const removeDay = () => {
    if (block && day) onSave(removeVisits(block, day));
    closeDay();
  };

  const todayCount = block ? dayVisitCount(block, today) : 0;
  const stats = block ? attendanceStats(block) : null;

  return (
    <>
      <BlockScreenShell
        title={block?.title ?? 'Новый блок'}
        onClose={handleClose}
        onSettings={block && !editing ? () => setEditing(true) : undefined}
      >
        {block === null || editing || stats === null ? (
          <AttendanceForm
            initial={block}
            mode={block ? 'edit' : 'create'}
            onSubmit={saveDraft}
            onReset={reset}
            onDelete={onDelete}
            canReset={Boolean(block && (block.dates.length > 0 || block.initialVisited > 0))}
          />
        ) : (
          <Stack gap="sm">
            <div className="attendanceSummary">
              <Group align="baseline" gap={4}>
                <span className="attendanceCount">{stats.visited}</span>
                <span className="attendanceCountMax">/ {block.maxPairs}</span>
              </Group>
              <Progress value={stats.percent} size="lg" radius="xl" mt={8} />
              <Stack gap={4} mt={8}>
                <Text className="attendanceMeta">
                  {stats.exceeded > 0
                    ? `Сверх плана: ${stats.exceeded}`
                    : stats.remaining > 0
                      ? `Осталось ${stats.remaining}`
                      : 'Цель достигнута'}
                </Text>
                {block.initialVisited > 0 && (
                  <Text className="attendanceMeta">Учтено до начала: {block.initialVisited}</Text>
                )}
                {stats.points !== null && (
                  <Text className="attendanceMeta">
                    Баллы: {stats.points} из {stats.maxPoints}
                  </Text>
                )}
              </Stack>
            </div>

            {todayCount === 0 ? (
              <Button
                fullWidth
                radius="lg"
                leftSection={<IconCheck size={20} />}
                onClick={addToday}
              >
                Отметить сегодня
              </Button>
            ) : (
              <Button
                fullWidth
                radius="lg"
                variant="default"
                leftSection={<IconCheck size={20} />}
                onClick={() => openDay(today)}
              >
                {todayCount > 1 ? `Сегодня отмечено · ${todayCount}` : 'Сегодня отмечено'}
              </Button>
            )}

            <AttendanceCalendar
              block={block}
              today={today}
              year={period.year}
              month={period.month}
              onShiftMonth={shiftMonth}
              onDayClick={handleDayClick}
            />
          </Stack>
        )}
      </BlockScreenShell>

      <AttendanceDayDialog
        date={day}
        count={block && day ? dayVisitCount(block, day) : 0}
        onAdd={addAnother}
        onRemove={removeDay}
        onClose={closeDay}
      />
    </>
  );
}
