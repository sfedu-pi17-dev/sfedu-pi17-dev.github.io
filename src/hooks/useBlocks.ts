import { useRef, useState } from 'react';

import { moveBlock as moveBlockInList } from '@/pkg/blocks';
import { loadBlocks, persistDisciplineFiles, saveBlocks } from '@/pkg/storage';
import type { Block, BlocksMap, RecordFile } from '@/pkg/types';

const EMPTY_BLOCKS: Block[] = [];

// Блоки одной дисциплины поверх localStorage. Ref хранит последнюю карту: две
// отметки подряд (добавить и сразу снять) считаются от свежего состояния, а не
// от карты прошлого рендера.
export function useBlocks(discipline: string | null) {
  const [map, setMap] = useState<BlocksMap>(loadBlocks);
  const mapRef = useRef(map);
  const blocks = discipline ? (map[discipline] ?? EMPTY_BLOCKS) : EMPTY_BLOCKS;

  const commit = (next: BlocksMap) => {
    mapRef.current = next;
    setMap(next);
    saveBlocks(next);
  };

  const writeDiscipline = (update: (list: Block[]) => Block[]) => {
    if (!discipline) return;
    const current = mapRef.current[discipline] ?? EMPTY_BLOCKS;
    const nextList = update(current);
    if (nextList === current) return;
    const next = { ...mapRef.current };
    if (nextList.length) next[discipline] = nextList;
    else delete next[discipline];
    commit(next);
  };

  return {
    blocks,
    addBlock: (block: Block) => writeDiscipline((list) => [...list, block]),
    updateBlock: (block: Block) =>
      writeDiscipline((list) => list.map((item) => (item.id === block.id ? block : item))),
    removeBlock: (id: string) => writeDiscipline((list) => list.filter((item) => item.id !== id)),
    moveBlock: (id: string, toIndex: number) =>
      writeDiscipline((list) => moveBlockInList(list, id, toIndex)),
    saveNoteFiles: (files: RecordFile[] = [], removedFileIds: string[] = []) => {
      void persistDisciplineFiles(files, removedFileIds);
    },
  };
}
