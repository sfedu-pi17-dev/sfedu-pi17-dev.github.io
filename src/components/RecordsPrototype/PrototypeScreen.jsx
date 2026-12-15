import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Progress,
  SegmentedControl,
  Text,
  Title,
} from '@mantine/core';
import {
  IconArchive,
  IconArrowLeft,
  IconCalendarEvent,
  IconNote,
  IconPlus,
} from '@tabler/icons-react';

import { ARCHIVE_COUNT, DISCIPLINE, DISCIPLINE_INFO, ITEMS } from './mock.js';

function ArchiveButton() {
  return (
    <span className="recordProtoArchiveBtn">
      <ActionIcon variant="subtle" color="gray" size={36} aria-label={`Архив: ${ARCHIVE_COUNT}`}>
        <IconArchive size={22} />
      </ActionIcon>
      <span className="recordProtoBadge" aria-hidden="true">
        {ARCHIVE_COUNT}
      </span>
    </span>
  );
}

function DisciplineInfo() {
  const ratingPercent = Math.round((DISCIPLINE_INFO.rating / DISCIPLINE_INFO.ratingMax) * 100);
  return (
    <section className="recordProtoInfo" aria-label="Информация о дисциплине">
      <Text fw={600} size="sm">
        Информация о дисциплине
      </Text>
      <dl className="recordProtoInfoList">
        <div className="recordProtoInfoRow">
          <dt>Преподаватель</dt>
          <dd>{DISCIPLINE_INFO.teacher}</dd>
        </div>
        <div className="recordProtoInfoRow">
          <dt>Ближайшая пара</dt>
          <dd>{DISCIPLINE_INFO.pair}</dd>
        </div>
        <div className="recordProtoInfoRow">
          <dt>Посещаемость</dt>
          <dd>{DISCIPLINE_INFO.attendance}</dd>
        </div>
      </dl>
      <Text size="xs" c="dimmed">
        Здесь появятся часы, материалы и данные из балльно-рейтинговой системы.
      </Text>
      <div className="recordProtoRating">
        <Group justify="space-between" gap="xs">
          <Text size="xs" c="dimmed">
            БРС
          </Text>
          <Text size="xs" fw={600}>
            {DISCIPLINE_INFO.rating} из {DISCIPLINE_INFO.ratingMax}
          </Text>
        </Group>
        <Progress value={ratingPercent} size="sm" radius="xl" aria-label="Текущий рейтинг" />
      </div>
    </section>
  );
}

function MockItem({ item }) {
  return (
    <article className="recordProtoItem">
      <Group wrap="nowrap" align="flex-start" gap="sm">
        {item.kind === 'note' ? (
          <IconNote size={16} className="recordProtoNoteIcon" aria-hidden="true" />
        ) : (
          <Checkbox radius="xl" mt={2} readOnly aria-label="Задание выполнено" />
        )}
        <div className="recordProtoItemBody">
          <Text fw={700} className="recordProtoItemTitle">
            {item.title}
          </Text>
          <Text size="sm" c="dimmed" className="recordProtoItemText">
            {item.text}
          </Text>
        </div>
      </Group>
      {item.deadline && (
        <span className="recordProtoDeadline">
          <IconCalendarEvent size={13} />
          {item.deadline}
        </span>
      )}
    </article>
  );
}

export default function PrototypeScreen({ variant, onBack }) {
  return (
    <div className="recordProtoScreen">
      <header className="recordProtoHeader">
        <Group gap="xs" wrap="nowrap" w="100%">
          <ActionIcon variant="subtle" color="gray" size={36} onClick={onBack} aria-label="Назад">
            <IconArrowLeft size={22} />
          </ActionIcon>
          <Title order={3} className="recordProtoTitle" title={DISCIPLINE}>
            {DISCIPLINE}
          </Title>
          {variant === 'header' && <ArchiveButton />}
        </Group>
      </header>

      <div className="recordProtoScroll">
        <DisciplineInfo />

        <div className="recordProtoFilters">
          <SegmentedControl
            className="recordProtoFilter"
            fullWidth
            withItemsBorders={false}
            size="xs"
            radius="xl"
            defaultValue="all"
            data={[
              { value: 'all', label: 'Все' },
              { value: 'task', label: 'ДЗ' },
              { value: 'note', label: 'Заметки' },
            ]}
            aria-label="Показать записи"
          />
          {variant === 'tabs' && <ArchiveButton />}
        </div>

        <div className="recordProtoList">
          {ITEMS.map((item) => (
            <MockItem key={item.id} item={item} />
          ))}
        </div>
      </div>

      <div className="recordProtoFooter">
        <Button variant="default" fullWidth leftSection={<IconPlus size={16} />}>
          Добавить
        </Button>
      </div>
    </div>
  );
}
