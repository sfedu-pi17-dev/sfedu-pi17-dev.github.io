import { formatTeacher } from '@/pkg/domain';
import type { ScheduleChange, ScheduleRecord } from '@/pkg/types';

type Formatter = (value: string) => string;

type DiffPairProps = {
  oldVal: string;
  newVal: string;
  fmt?: Formatter;
};

// Однострочный diff поля: старое (красное, зачёркнутое) -> новое (зелёное).
// Пустую сторону не выводим: если старого нет — не показываем красное,
// если нового нет — не показываем зелёное.
export function DiffPair({ oldVal, newVal, fmt }: DiffPairProps) {
  const showOld = !!oldVal;
  const showNew = !!newVal;
  if (!showOld && !showNew) return null;
  const o = showOld && fmt ? fmt(oldVal) : oldVal;
  const n = showNew && fmt ? fmt(newVal) : newVal;
  return (
    <span>
      {showOld && <span className="diffOld">{o}</span>}
      {showNew && <span className="diffNew">{n}</span>}
    </span>
  );
}

// Скобочная пометка формата: у доборной пары к формату добавляется «добор»
// (({формат}/добор)), у обычной — просто ({формат}). Пустой формат и добор дают (добор).
function formatLabel(record: ScheduleRecord | null): string {
  if (!record) return '';
  const parts = [record.format, record.isExtra ? 'добор' : ''].filter(Boolean);
  return parts.length ? `(${parts.join('/')})` : '';
}

type ChangedDisciplineProps = {
  change: ScheduleChange;
};

// Содержимое ячейки «Дисциплина» для изменившейся пары.
export function ChangedDiscipline({ change }: ChangedDisciplineProps) {
  const { old: o, new: n } = change;
  const oldFormat = formatLabel(o);
  const newFormat = formatLabel(n);

  const field = (key: 'discipline' | 'subgroup' | 'teacher', cls: string, fmt?: Formatter) => {
    const ov = o?.[key] ?? '';
    const nv = n?.[key] ?? '';
    if (ov === nv) {
      return nv ? (
        <div key={key} className={cls}>
          {fmt ? fmt(nv) : nv}
        </div>
      ) : null;
    }
    return (
      <div key={key} className={cls}>
        <DiffPair oldVal={ov} newVal={nv} fmt={fmt} />
      </div>
    );
  };

  return (
    <>
      {field('discipline', 'subjectName')}
      {oldFormat === newFormat ? (
        newFormat && <div className="formatText">{newFormat}</div>
      ) : (
        <div className="formatText">
          <DiffPair oldVal={oldFormat} newVal={newFormat} />
        </div>
      )}
      {field('subgroup', 'subgroupText')}
      {field('teacher', 'subjectTeacher', formatTeacher)}
    </>
  );
}

type ChangedAudienceProps = {
  change: ScheduleChange;
};

// Содержимое ячейки «Аудитория» для изменившейся пары.
export function ChangedAudience({ change }: ChangedAudienceProps) {
  const { old: o, new: n } = change;
  const ov = o?.audience ?? '';
  const nv = n?.audience ?? '';
  if (ov === nv) return nv ? <span>{nv}</span> : '';
  return <DiffPair oldVal={ov} newVal={nv} />;
}
