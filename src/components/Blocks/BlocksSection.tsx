import './Blocks.css';

import { Menu } from '@mantine/core';
import { IconAward, IconCalendarCheck, IconPlus, IconUser } from '@tabler/icons-react';
import { useState } from 'react';

import AttendanceScreen from '@/components/Blocks/Attendance/AttendanceScreen';
import BlockRow from '@/components/Blocks/BlockRow';
import TextBlockScreen from '@/components/Blocks/TextBlockScreen';
import { useBackScreen } from '@/hooks/useBackScreen';
import { useBlocks } from '@/hooks/useBlocks';
import { makeBlockId, TEXT_BLOCK_TITLES } from '@/pkg/blocks';
import type { Block, TextBlockVariant } from '@/pkg/types';

type BlockDraft = { kind: 'attendance' } | { kind: TextBlockVariant };

const PRESETS = [
  {
    kind: 'attendance',
    title: 'Посещаемость',
    description: 'Счётчик пар и календарь отметок',
    icon: IconCalendarCheck,
  },
  {
    kind: 'score',
    title: TEXT_BLOCK_TITLES.score,
    description: 'Текущий балл по дисциплине',
    icon: IconAward,
  },
  {
    kind: 'teacher',
    title: TEXT_BLOCK_TITLES.teacher,
    description: 'Кто ведёт дисциплину',
    icon: IconUser,
  },
] as const;

type BlocksSectionProps = {
  discipline: string;
};

export default function BlocksSection({ discipline }: BlocksSectionProps) {
  const { blocks, addBlock, updateBlock, removeBlock } = useBlocks(discipline);
  const [openedId, openBlock, closeBlock] = useBackScreen<string>();
  const [draft, setDraft] = useState<BlockDraft | null>(null);
  const openedBlock = openedId ? (blocks.find((block) => block.id === openedId) ?? null) : null;
  const textBlock = openedBlock?.type === 'text' ? openedBlock : null;
  const attendanceBlock = openedBlock?.type === 'attendance' ? openedBlock : null;
  const draftTextVariant = !openedBlock && draft && draft.kind !== 'attendance' ? draft.kind : null;

  const openExisting = (block: Block) => {
    setDraft(null);
    openBlock(block.id);
  };

  const startBlock = (next: BlockDraft) => {
    setDraft(next);
    openBlock(makeBlockId());
  };

  const close = () => {
    setDraft(null);
    closeBlock();
  };

  const handleSave = (block: Block) => {
    if (blocks.some((item) => item.id === block.id)) updateBlock(block);
    else addBlock(block);
    setDraft(null);
  };

  const handleDelete = () => {
    if (openedId) removeBlock(openedId);
    setDraft(null);
    closeBlock();
  };

  return (
    <div className="blocksSection">
      {blocks.map((block) => (
        <BlockRow key={block.id} block={block} onClick={() => openExisting(block)} />
      ))}
      <Menu width={280} position="bottom-start" classNames={{ dropdown: 'blocksMenu' }}>
        <Menu.Target>
          <button type="button" className="blocksAdd">
            <IconPlus size={16} />
            <span>Добавить блок</span>
          </button>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>Тип блока</Menu.Label>
          {PRESETS.map((preset) => {
            const Icon = preset.icon;
            return (
              <Menu.Item
                key={preset.kind}
                leftSection={<Icon size={20} />}
                onClick={() => startBlock({ kind: preset.kind })}
              >
                <span className="blocksMenuItem">
                  <span className="blocksMenuItemTitle">{preset.title}</span>
                  <span className="blocksMenuItemDescription">{preset.description}</span>
                </span>
              </Menu.Item>
            );
          })}
        </Menu.Dropdown>
      </Menu>

      {openedId &&
        (textBlock || draftTextVariant ? (
          <TextBlockScreen
            block={textBlock}
            blockId={openedId}
            variant={textBlock?.variant ?? draftTextVariant ?? 'score'}
            defaultTitle={
              textBlock?.title ??
              (draftTextVariant ? TEXT_BLOCK_TITLES[draftTextVariant] : TEXT_BLOCK_TITLES.score)
            }
            onSave={handleSave}
            onDelete={handleDelete}
            onClose={close}
          />
        ) : (
          <AttendanceScreen
            block={attendanceBlock}
            blockId={openedId}
            onSave={handleSave}
            onDelete={handleDelete}
            onClose={close}
          />
        ))}
    </div>
  );
}
