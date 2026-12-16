import './SectionTitle.css';

import type { ReactNode } from 'react';

type SectionTitleProps = {
  children: ReactNode;
};

// Заголовок раздела на экране дисциплины: «Информация» и «Записи».
export default function SectionTitle({ children }: SectionTitleProps) {
  return <div className="sectionTitle">{children}</div>;
}
