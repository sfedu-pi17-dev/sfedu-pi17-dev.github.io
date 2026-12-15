// File Handling API нет в lib.dom: манифест объявляет file_handlers, а браузер
// отдаёт запущенные файлы через launchQueue (только Chromium, после установки PWA).

interface LaunchParams {
  readonly files: readonly FileSystemFileHandle[];
}

interface LaunchQueue {
  setConsumer(consumer: (params: LaunchParams) => void): void;
}

interface Window {
  launchQueue?: LaunchQueue;
}
