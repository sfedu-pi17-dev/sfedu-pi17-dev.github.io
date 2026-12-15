// Мост между запуском приложения из файлового менеджера и React: launchQueue
// может отдать файл раньше, чем смонтируется хук импорта, поэтому файл ждёт
// первого подписчика (см. src/app/main.tsx и useBackup).

let pending: File | null = null;
let listener: ((file: File) => void) | null = null;

export function onBackupFileOpened(handler: (file: File) => void): () => void {
  listener = handler;
  if (pending) {
    const file = pending;
    pending = null;
    handler(file);
  }
  return () => {
    if (listener === handler) listener = null;
  };
}

export function deliverBackupFile(file: File): void {
  if (listener) {
    listener(file);
    return;
  }
  pending = file;
}
