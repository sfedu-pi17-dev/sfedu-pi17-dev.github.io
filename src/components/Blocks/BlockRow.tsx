import { IconAward, IconCalendarCheck, IconChevronRight, IconUser } from '@tabler/icons-react';

import { blockSummary } from '@/pkg/blocks';
import type { Block } from '@/pkg/types';

type BlockRowProps = {
  block: Block;
  onClick: () => void;
};

function BlockIcon({ block }: { block: Block }) {
  if (block.type === 'text') {
    return block.variant === 'teacher' ? <IconUser size={20} /> : <IconAward size={20} />;
  }
  return <IconCalendarCheck size={20} />;
}

export default function BlockRow({ block, onClick }: BlockRowProps) {
  return (
    <button type="button" className="blockRow" onClick={onClick}>
      <span className="blockRowIcon">
        <BlockIcon block={block} />
      </span>
      <span className="blockRowTitle">{block.title}</span>
      <span className="blockRowSummary">{blockSummary(block)}</span>
      <span className="blockRowChevron">
        <IconChevronRight size={16} />
      </span>
    </button>
  );
}
