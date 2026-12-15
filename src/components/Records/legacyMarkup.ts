// Разметка записей хранится в IndexedDB, поэтому переименование модуля не должно
// ломать уже сохранённые записи: старые имена классов приводим к текущим при чтении.
const LEGACY_CLASS_NAMES: ReadonlyArray<readonly [string, string]> = [
  ['homeworkEditorHeading', 'recordsEditorHeading'],
  ['homeworkEditorCheck', 'recordsEditorCheck'],
];

export function normalizeStoredHtml(html: string): string {
  if (typeof html !== 'string' || !html) return html;
  let result = html;
  for (const [from, to] of LEGACY_CLASS_NAMES) result = result.replaceAll(from, to);
  return result;
}
