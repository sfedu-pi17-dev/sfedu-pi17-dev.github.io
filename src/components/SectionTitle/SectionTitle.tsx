import './SectionTitle.css';

import type { ReactNode } from 'react';

type SectionTitleProps = {
  children: ReactNode;
  action?: ReactNode;
};

// Заголовок раздела на экране дисциплины: «Информация» и «Записи».
export default function SectionTitle({ children, action }: SectionTitleProps) {
  return (
    <div className="sectionTitleRow">
      <div className="sectionTitle">{children}</div>
      {action}
    </div>
  );
}
