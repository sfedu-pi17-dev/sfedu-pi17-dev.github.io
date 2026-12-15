// Системный «назад» (жест от края в Android/iOS, кнопка браузера) — это переход
// по истории, поэтому полноэкранные слои при открытии добавляют свою запись:
// без неё жест увёл бы со страницы, а не вернул на предыдущий экран.
// Обработчики храним стеком: закрывается всегда верхний слой (например,
// просмотр фото поверх экрана записей по дисциплине).

const handlers: Array<() => void> = [];
let listening = false;

function handlePopState() {
  handlers.pop()?.();
}

// Создаёт запись в истории и возвращает функцию «назад» для этого слоя: она
// переводит историю на предыдущую запись, после чего popstate снимет обработчик
// и выполнит onBack. Закрыть можно только верхний слой; повторный вызов, пока
// браузер не доделал переход, игнорируется (иначе двойной тап увёл бы со страницы).
export function pushBackHandler(onBack: () => void): () => void {
  if (!listening) {
    window.addEventListener('popstate', handlePopState);
    listening = true;
  }

  window.history.pushState({ ...window.history.state, sfeduBack: true }, '');
  handlers.push(onBack);
  let requested = false;

  return function back() {
    if (requested) return;
    if (handlers[handlers.length - 1] !== onBack) return;
    requested = true;
    window.history.back();
  };
}
