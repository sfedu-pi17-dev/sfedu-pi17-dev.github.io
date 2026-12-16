import { IconCalendarCheck, IconChevronRight } from '@tabler/icons-react';

import { blockSummary } from '@/pkg/blocks';
import type { Block } from '@/pkg/types';

type BlockRowProps = {
  block: Block;
  onClick: () => void;
};

export default function BlockRow({ block, onClick }: BlockRowProps) {
  return (
    <button type="button" className="blockRow" onClick={onClick}>
      <span className="blockRowIcon">
        <IconCalendarCheck size={20} />
      </span>
      <span className="blockRowTitle">{block.title}</span>
      <span className="blockRowSummary">{blockSummary(block)}</span>
      <span className="blockRowChevron">
        <IconChevronRight size={16} />
      </span>
    </button>
  );
}
