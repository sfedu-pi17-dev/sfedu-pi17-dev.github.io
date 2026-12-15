// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deliverBackupFile, onBackupFileOpened } from './pendingBackup';

function makeFile(name: string): File {
  return new File(['{}'], name);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('мост File Handling', () => {
  it('отдаёт файл подписчику сразу', () => {
    const handler = vi.fn();
    const unsubscribe = onBackupFileOpened(handler);
    const file = makeFile('backup.sfusch');

    deliverBackupFile(file);

    expect(handler).toHaveBeenCalledWith(file);
    unsubscribe();
  });

  it('придерживает файл до появления подписчика', () => {
    const file = makeFile('backup.sfusch');
    deliverBackupFile(file);

    const handler = vi.fn();
    const unsubscribe = onBackupFileOpened(handler);

    expect(handler).toHaveBeenCalledWith(file);
    unsubscribe();
  });

  it('после отписки снова складывает файл в ожидание', () => {
    const first = vi.fn();
    const unsubscribe = onBackupFileOpened(first);
    unsubscribe();
    const file = makeFile('backup.sfusch');
    deliverBackupFile(file);

    const second = vi.fn();
    const stop = onBackupFileOpened(second);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(file);
    stop();
  });
});
