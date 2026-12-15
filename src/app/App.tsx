import '@mantine/core/styles.css';
import './App.css';

import { AppShell, Group, Paper, Title } from '@mantine/core';
import { useState } from 'react';

import BackupImportDialog from '@/components/BackupImportDialog';
import ConnectingText from '@/components/ConnectingText';
import InstallPrompt from '@/components/InstallPrompt';
import SettingsMenu from '@/components/SettingsMenu';
import Timetable from '@/components/Timetable/index';
import WhatsNewModal from '@/components/WhatsNewModal';
import { useBackup } from '@/hooks/useBackup';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { useIsOnline } from '@/hooks/useIsOnline';
import { useRecords } from '@/hooks/useRecords';
import { useScheduleStatus } from '@/hooks/useScheduleStatus';
import { useVisualViewport } from '@/hooks/useVisualViewport';
import {
  INSTALL_PROMPT_MAX_DISMISSALS,
  loadDataMemoryEnabled,
  loadInstallPromptDismissals,
  loadRecordsEnabled,
  saveDataMemoryEnabled,
  saveInstallPromptDismissals,
  saveRecordsEnabled,
} from '@/pkg/storage';

export default function App() {
  const isOnline = useIsOnline();
  const { isRefreshing } = useScheduleStatus();
  // Высота видимой области с учётом клавиатуры: по ней растягивается страница
  // редактирования задания, чтобы клавиатура не перекрывала поля и кнопку.
  useVisualViewport();
  // Записи по дисциплинам включаются из меню настроек; состояние нужно и шапке
  // (переключатель), и расписанию (значки у пар), поэтому живёт на уровне App
  // и сохраняется в localStorage.
  const [recordsEnabled, setRecordsEnabled] = useState(loadRecordsEnabled);
  const toggleRecords = () => {
    const next = !recordsEnabled;
    saveRecordsEnabled(next);
    setRecordsEnabled(next);
  };
  // Экран «Данные и память» тоже экспериментальный: его можно скрыть из меню,
  // не стирая данные. По умолчанию выключен, как и записи.
  const [dataMemoryEnabled, setDataMemoryEnabled] = useState(loadDataMemoryEnabled);
  const toggleDataMemory = () => {
    const next = !dataMemoryEnabled;
    saveDataMemoryEnabled(next);
    setDataMemoryEnabled(next);
  };
  // Баннер установки показываем при каждом открытии, пока пользователь не закроет
  // его три раза; в пределах сессии после закрытия больше не всплывает.
  const { canInstall, promptInstall } = useInstallPrompt();
  const [installDismissals, setInstallDismissals] = useState(loadInstallPromptDismissals);
  const [installDismissedHere, setInstallDismissedHere] = useState(false);
  const dismissInstall = () => {
    const next = Math.min(installDismissals + 1, INSTALL_PROMPT_MAX_DISMISSALS);
    saveInstallPromptDismissals(next);
    setInstallDismissals(next);
    setInstallDismissedHere(true);
  };
  const showInstallPrompt =
    canInstall && !installDismissedHere && installDismissals < INSTALL_PROMPT_MAX_DISMISSALS;
  // Записи и срок автоочистки архива нужны и меню настроек, и расписанию, поэтому
  // состояние живёт здесь, а вниз уходит уже готовый набор операций.
  const recordsSel = useRecords();
  const enableRecords = () => {
    saveRecordsEnabled(true);
    setRecordsEnabled(true);
  };
  // Копия пишет в хранилище в обход хуков, поэтому после импорта список
  // перечитывается, а если записей не было видно — ДЗ включаются.
  const backup = useBackup({
    onRecordsReload: recordsSel.reload,
    onEnableRecords: enableRecords,
  });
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
            <SettingsMenu
              recordsEnabled={recordsEnabled}
              onToggleRecords={toggleRecords}
              dataMemoryEnabled={dataMemoryEnabled}
              onToggleDataMemory={toggleDataMemory}
              canInstall={canInstall}
              onInstall={() => void promptInstall()}
              archiveRetention={recordsSel.retention}
              onChangeArchiveRetention={recordsSel.setRetention}
              backup={backup}
              onResetRecords={recordsSel.reset}
              onReloadRecords={recordsSel.reload}
            />
          </Group>
        </AppShell.Header>
        <AppShell.Main className="appMain">
          <Timetable recordsEnabled={recordsEnabled} recordsSel={recordsSel} />
        </AppShell.Main>
      </AppShell>
      <BackupImportDialog
        backup={backup.pending}
        busy={backup.busy}
        onApply={(mode) => void backup.applyImport(mode)}
        onCancel={backup.cancelImport}
      />
      {backup.error && (
        <Paper className="backupToast" role="alert" onClick={backup.dismissError}>
          {backup.error}
        </Paper>
      )}
      <WhatsNewModal />
      {showInstallPrompt && (
        <InstallPrompt onInstall={() => void promptInstall()} onDismiss={dismissInstall} />
      )}
    </>
  );
}
