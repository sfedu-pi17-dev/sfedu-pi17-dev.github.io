import './Blocks.css';

import { IconPlus } from '@tabler/icons-react';

import AttendanceScreen from '@/components/Blocks/Attendance/AttendanceScreen';
import BlockRow from '@/components/Blocks/BlockRow';
import { useBackScreen } from '@/hooks/useBackScreen';
import { useBlocks } from '@/hooks/useBlocks';
import { makeBlockId } from '@/pkg/blocks';
import type { AttendanceBlock } from '@/pkg/types';

type BlocksSectionProps = {
  discipline: string;
};

export default function BlocksSection({ discipline }: BlocksSectionProps) {
  const { blocks, addBlock, updateBlock, removeBlock } = useBlocks(discipline);
  const [openedId, openBlock, closeBlock] = useBackScreen<string>();
  const opened = openedId ? (blocks.find((block) => block.id === openedId) ?? null) : null;

  const handleSave = (block: AttendanceBlock) => {
    if (blocks.some((item) => item.id === block.id)) updateBlock(block);
    else addBlock(block);
  };

  const handleDelete = () => {
    if (!openedId) return;
    removeBlock(openedId);
    closeBlock();
  };

  return (
    <div className="blocksSection">
      {blocks.map((block) => (
        <BlockRow key={block.id} block={block} onClick={() => openBlock(block.id)} />
      ))}
      <button type="button" className="blocksAdd" onClick={() => openBlock(makeBlockId())}>
        <IconPlus size={16} />
        <span>Добавить блок</span>
      </button>
      {openedId && (
        <AttendanceScreen
          block={opened}
          blockId={openedId}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={closeBlock}
        />
      )}
    </div>
  );
}
