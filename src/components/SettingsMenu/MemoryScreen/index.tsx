import './MemoryScreen.css';

import { ActionIcon, Group, Modal, Skeleton, Text, Title } from '@mantine/core';
import {
  IconArchive,
  IconArrowLeft,
  IconCheck,
  IconDownload,
  IconUpload,
} from '@tabler/icons-react';
import { type ChangeEvent, useRef, useState } from 'react';

import SettingsRow from '@/components/SettingsMenu/SettingsRow';
import { useBackScreen } from '@/hooks/useBackScreen';
import type { BackupController } from '@/hooks/useBackup';
import { useMemoryUsage } from '@/hooks/useMemoryUsage';
import { BACKUP_ACCEPT } from '@/pkg/backup';
import { formatStorageSize, type MemoryCategory, type MemoryCategoryId } from '@/pkg/memory';
import { ARCHIVE_RETENTION_OPTIONS } from '@/pkg/records';
import type { ArchiveRetention } from '@/pkg/types';

import ClearConfirmModal from './ClearConfirmModal';
import MemoryCategoryRow from './MemoryCategoryRow';
import MemoryRing from './MemoryRing';

type MemoryScreenProps = {
  opened: boolean;
  onClose: () => void;
  backup: BackupController;
  onResetRecords: () => void;
  onReloadRecords: () => void | Promise<void>;
  archiveRetention: ArchiveRetention;
  onChangeArchiveRetention: (value: ArchiveRetention) => void;
};

export default function MemoryScreen({
  opened,
  onClose,
  backup,
  onResetRecords,
  onReloadRecords,
  archiveRetention,
  onChangeArchiveRetention,
}: MemoryScreenProps) {
  const { categories, total, quota, loading, clearingId, clearCategory } = useMemoryUsage(
    opened,
    onResetRecords,
    onReloadRecords,
  );
  const [confirmId, openConfirm, closeConfirm] = useBackScreen<MemoryCategoryId>();
  const [retentionOpen, setRetentionOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const busy = backup.busy || clearingId !== null;
  const confirmCategory = categories.find((category) => category.id === confirmId) ?? null;

  const requestClear = (category: MemoryCategory) => {
    if (category.safe) {
      void clearCategory(category.id);
      return;
    }
    openConfirm(category.id);
  };

  const confirmClear = () => {
    if (!confirmId) return;
    const id = confirmId;
    closeConfirm();
    void clearCategory(id);
  };

  const pickFile = () => {
    if (busy) return;
    fileInputRef.current?.click();
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    // Значение сбрасываем, иначе повторный выбор того же файла не вызовет change.
    event.currentTarget.value = '';
    if (file) void backup.openFile(file);
  };

  const freeSpace = quota ? Math.max(0, quota.quota - quota.usage) : null;
  const retentionLabel =
    ARCHIVE_RETENTION_OPTIONS.find((option) => option.value === archiveRetention)?.label ?? '';

  return (
    <>
      <Modal
        opened={opened}
        onClose={onClose}
        fullScreen
        withCloseButton={false}
        transitionProps={{ transition: 'slide-left', duration: 250 }}
        title={
          <Group gap="xs" wrap="nowrap" w="100%">
            <ActionIcon
              variant="subtle"
              color="gray"
              size={36}
              onClick={onClose}
              aria-label="Назад"
            >
              <IconArrowLeft size={24} />
            </ActionIcon>
            <Title order={3}>Данные и память</Title>
          </Group>
        }
        classNames={{
          content: 'memoryScreenContent',
          header: 'memoryScreenHeader',
          body: 'memoryScreenBody',
        }}
      >
        <div className="memoryLayout">
          <div className="memoryScroll">
            <section className="memorySummary">
              {loading ? (
                <Skeleton height={184} width={184} circle />
              ) : (
                <MemoryRing categories={categories} total={total} />
              )}
              {!loading && (
                <Text size="sm" c="dimmed" ta="center">
                  {freeSpace !== null
                    ? `Свободно ${formatStorageSize(freeSpace)} из ${formatStorageSize(quota?.quota ?? 0)}`
                    : 'Браузер не сообщает размер хранилища'}
                </Text>
              )}
              {!loading && total === 0 && (
                <Text size="sm" c="dimmed" ta="center">
                  Пока ничего не сохранено
                </Text>
              )}
            </section>

            <section>
              <div className="settingsSectionTitle">Память приложения</div>
              <div className="settingsCard">
                {loading
                  ? [0, 1, 2, 3].map((index) => (
                      <div key={index} className="memorySkeletonRow">
                        <Skeleton height={36} circle />
                        <Skeleton height={16} />
                      </div>
                    ))
                  : categories.map((category) => (
                      <MemoryCategoryRow
                        key={category.id}
                        category={category}
                        clearing={clearingId === category.id}
                        disabled={busy}
                        onClear={() => requestClear(category)}
                      />
                    ))}
              </div>
              <Text className="memoryNote" size="xs" c="dimmed">
                Кэш можно удалить без потерь. «Мои пары», задания и архив хранятся только на этом
                устройстве — перед удалением сделайте резервную копию.
              </Text>
            </section>

            <section>
              <div className="settingsSectionTitle">Архив заданий</div>
              <div className="settingsCard">
                <SettingsRow
                  icon={<IconArchive size={20} />}
                  title="Очищать архив через"
                  description="Выполненные задания старше срока удаляются сами"
                  right={
                    <Text size="sm" c="dimmed">
                      {retentionLabel}
                    </Text>
                  }
                  chevron
                  onClick={() => setRetentionOpen((value) => !value)}
                />
                {retentionOpen &&
                  ARCHIVE_RETENTION_OPTIONS.map((option) => (
                    <SettingsRow
                      key={option.value}
                      nested
                      title={option.label}
                      right={
                        archiveRetention === option.value ? (
                          <IconCheck size={20} className="settingsCheck" />
                        ) : null
                      }
                      onClick={() => {
                        onChangeArchiveRetention(option.value);
                        setRetentionOpen(false);
                      }}
                    />
                  ))}
              </div>
            </section>

            <section>
              <div className="settingsSectionTitle">Резервная копия</div>
              <div className="settingsCard">
                <SettingsRow
                  icon={<IconDownload size={20} />}
                  title="Экспортировать всё"
                  description="Настройки и задания с вложениями"
                  disabled={busy || loading}
                  onClick={() => void backup.exportAll()}
                />
                <SettingsRow
                  icon={<IconDownload size={20} />}
                  title="Экспортировать задания"
                  description="Только записи и вложения"
                  disabled={busy || loading}
                  onClick={() => void backup.exportHomework()}
                />
                <SettingsRow
                  icon={<IconUpload size={20} />}
                  title="Импортировать из файла"
                  description="Заменить или объединить данные"
                  disabled={busy || loading}
                  onClick={pickFile}
                />
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept={BACKUP_ACCEPT}
                hidden
                onChange={handleFile}
              />
            </section>
          </div>
        </div>
      </Modal>

      <ClearConfirmModal
        category={confirmCategory}
        busy={clearingId !== null}
        onConfirm={confirmClear}
        onCancel={closeConfirm}
      />
    </>
  );
}
