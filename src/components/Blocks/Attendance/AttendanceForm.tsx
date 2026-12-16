import { Button, Group, NumberInput, Stack, Switch, Text, TextInput } from '@mantine/core';
import { useState } from 'react';

import type { AttendanceDraft } from '@/pkg/blocks';
import { ATTENDANCE_BLOCK_TITLE, MAX_ATTENDANCE_PAIRS } from '@/pkg/blocks';
import type { AttendanceBlock } from '@/pkg/types';

type AttendanceFormProps = {
  initial: AttendanceBlock | null;
  mode: 'create' | 'edit';
  onSubmit: (draft: AttendanceDraft) => void;
  onReset?: () => void;
  onDelete?: () => void;
  canReset?: boolean;
};

function toInteger(value: number | string): number | null {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(number) ? number : null;
}

export default function AttendanceForm({
  initial,
  mode,
  onSubmit,
  onReset,
  onDelete,
  canReset = false,
}: AttendanceFormProps) {
  const [title, setTitle] = useState(initial?.title ?? ATTENDANCE_BLOCK_TITLE);
  const [maxPairs, setMaxPairs] = useState<number | string>(initial?.maxPairs ?? '');
  const [initialVisited, setInitialVisited] = useState<number | string>(
    initial?.initialVisited ?? 0,
  );
  const [pointsEnabled, setPointsEnabled] = useState(
    initial ? initial.pointsPerPair !== null : false,
  );
  const [points, setPoints] = useState<number | string>(initial?.pointsPerPair ?? 1);
  const [pending, setPending] = useState<'reset' | 'delete' | null>(null);

  const max = toInteger(maxPairs);
  const visited = toInteger(initialVisited);
  const pointsValue = toInteger(points);
  const validTitle = title.trim().length > 0;
  const validMax = max !== null && max >= 1 && max <= MAX_ATTENDANCE_PAIRS;
  const validVisited = visited !== null && visited >= 0 && (!validMax || visited <= max);
  const validPoints = !pointsEnabled || (pointsValue !== null && pointsValue >= 1);
  const valid = validTitle && validMax && validVisited && validPoints;

  const submit = () => {
    if (!valid || max === null || visited === null) return;
    if (pointsEnabled && pointsValue === null) return;
    onSubmit({
      title: title.trim(),
      maxPairs: max,
      initialVisited: visited,
      pointsPerPair: pointsEnabled ? pointsValue : null,
    });
  };

  return (
    <Stack gap="md">
      <TextInput
        label="Название"
        placeholder="Например, «Лекции»"
        value={title}
        maxLength={60}
        onChange={(event) => setTitle(event.currentTarget.value)}
      />
      <NumberInput
        label="Всего пар"
        description="Цель на период: сколько пар должно быть всего"
        placeholder="18"
        min={1}
        max={MAX_ATTENDANCE_PAIRS}
        allowDecimal={false}
        value={maxPairs}
        onChange={setMaxPairs}
      />
      <NumberInput
        label="Уже отходил"
        description="Посещения до начала ведения, без дат"
        min={0}
        allowDecimal={false}
        value={initialVisited}
        onChange={setInitialVisited}
      />
      <Switch
        label="Считать баллы"
        checked={pointsEnabled}
        onChange={(event) => setPointsEnabled(event.currentTarget.checked)}
      />
      {pointsEnabled && (
        <NumberInput
          label="Баллы за пару"
          min={1}
          allowDecimal={false}
          value={points}
          onChange={setPoints}
        />
      )}
      <Button fullWidth radius="lg" disabled={!valid} onClick={submit}>
        {mode === 'create' ? 'Создать блок' : 'Сохранить'}
      </Button>

      {mode === 'edit' && pending === null && (
        <Stack gap="xs">
          <Button
            variant="subtle"
            color="gray"
            disabled={!canReset}
            onClick={() => setPending('reset')}
          >
            Сбросить отметки
          </Button>
          <Button variant="subtle" color="red" onClick={() => setPending('delete')}>
            Удалить блок
          </Button>
        </Stack>
      )}

      {pending === 'reset' && (
        <div className="attendanceConfirm">
          <Text size="sm">Отметки и «уже отходил» обнулятся, настройки останутся.</Text>
          <Group grow gap="sm">
            <Button
              onClick={() => {
                setPending(null);
                onReset?.();
              }}
            >
              Сбросить
            </Button>
            <Button variant="default" onClick={() => setPending(null)}>
              Отмена
            </Button>
          </Group>
        </div>
      )}

      {pending === 'delete' && (
        <div className="attendanceConfirm">
          <Text size="sm">Блок и все отметки будут удалены. Это необратимо.</Text>
          <Group grow gap="sm">
            <Button color="red" onClick={onDelete}>
              Удалить
            </Button>
            <Button variant="default" onClick={() => setPending(null)}>
              Отмена
            </Button>
          </Group>
        </div>
      )}
    </Stack>
  );
}
