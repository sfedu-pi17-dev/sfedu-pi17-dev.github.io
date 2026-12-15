import { IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';

type SettingsRowProps = {
  icon?: ReactNode;
  title: string;
  description?: string;
  right?: ReactNode;
  chevron?: boolean;
  nested?: boolean;
  disabled?: boolean;
  onClick?: () => void;
};

export default function SettingsRow({
  icon,
  title,
  description,
  right,
  chevron = false,
  nested = false,
  disabled = false,
  onClick,
}: SettingsRowProps) {
  const className = `settingsRow${nested ? ' settingsRowNested' : ''}`;
  const content = (
    <>
      {icon && <span className="settingsRowIcon">{icon}</span>}
      <span className="settingsRowText">
        <span className="settingsRowTitle">{title}</span>
        {description && <span className="settingsRowDescription">{description}</span>}
      </span>
      {right && <span className="settingsRowRight">{right}</span>}
      {chevron && <IconChevronRight size={20} className="settingsRowChevron" />}
    </>
  );

  // Строка с тумблером не должна быть кнопкой: интерактивный элемент внутри
  // кнопки ломает семантику и обработку клавиатуры.
  if (!onClick) {
    return <div className={`${className} settingsRowStatic`}>{content}</div>;
  }

  return (
    <button type="button" className={className} onClick={onClick} disabled={disabled}>
      {content}
    </button>
  );
}
