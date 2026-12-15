import { useState } from 'react';
import { AppShell, Group, Title } from '@mantine/core';
import { loadHomeworkEnabled, saveHomeworkEnabled } from '@/pkg/storage.js';
import { useHomework } from '@/hooks/useHomework.js';
import ThemeMenu from '@/components/ThemeMenu';
import Timetable from '@/components/Timetable/index.jsx';
import WhatsNewModal from '@/components/WhatsNewModal.jsx';
import ConnectingText from '@/components/ConnectingText/index.jsx';
import { useIsOnline } from '@/hooks/useIsOnline.js';
import { useScheduleStatus } from '@/hooks/useScheduleStatus.js';
import { useVisualViewport } from '@/hooks/useVisualViewport.js';
import '@mantine/core/styles.css';
import './App.css';

export default function App() {
  const isOnline = useIsOnline();
  const { isRefreshing } = useScheduleStatus();
  // Высота видимой области с учётом клавиатуры: по ней растягивается страница
  // редактирования задания, чтобы клавиатура не перекрывала поля и кнопку.
  useVisualViewport();
  // Записи по дисциплинам включаются из меню настроек; состояние нужно и шапке
  // (переключатель), и расписанию (значки у пар), поэтому живёт на уровне App
  // и сохраняется в localStorage.
  const [homeworkEnabled, setHomeworkEnabled] = useState(loadHomeworkEnabled);
  const toggleHomework = () => {
    const next = !homeworkEnabled;
    saveHomeworkEnabled(next);
    setHomeworkEnabled(next);
  };
  // Записи и срок автоочистки архива нужны и меню настроек, и расписанию, поэтому
  // состояние живёт здесь, а вниз уходит уже готовый набор операций.
  const homeworkSel = useHomework();
  // Вместо голубой крутилки в хедере показываем «Соединение…» при любом обновлении:
  // либо нет сети, либо идёт фоновая догрузка расписания (isRefreshing из источника данных).
  // По завершении возвращаем исходный заголовок «Расписание».
  const isConnecting = isRefreshing || !isOnline;
  return (
    <>
      <AppShell header={{ height: 48 }} padding="sm" withBorder={false}>
        <AppShell.Header className="appHeader">
          <Group justify="space-between" h="100%" px="md">
            <Group gap="xs">
              {isConnecting ? <ConnectingText /> : <Title order={3}>Расписание</Title>}
            </Group>
            <ThemeMenu
              homeworkEnabled={homeworkEnabled}
              onToggleHomework={toggleHomework}
              archiveRetention={homeworkSel.retention}
              onChangeArchiveRetention={homeworkSel.setRetention}
            />
          </Group>
        </AppShell.Header>
        <AppShell.Main className="appMain">
          <Timetable homeworkEnabled={homeworkEnabled} homeworkSel={homeworkSel} />
        </AppShell.Main>
      </AppShell>
      <WhatsNewModal />
    </>
  );
}