import type { PrintMode } from '../WorkSheet';

export type ReportTabId = 'groups' | 'scheme' | 'assembly' | 'steps' | 'estimate' | 'notes';

export interface ReportTab {
  id: ReportTabId;
  label: string;
  empty?: string;
  print: { mode: PrintMode; label: string; note: string; doc: string };
}

const REPORT = { mode: 'report' as PrintMode, label: 'Печать / PDF', note: '', doc: 'отчёт' };

export const REPORT_TABS: ReportTab[] = [
  { id: 'groups', label: 'Группы', empty: 'В проекте пока нет групп с приборами. Добавьте группу, и здесь появятся таблица, схема и смета.', print: REPORT },
  { id: 'scheme', label: 'Схема', empty: 'Добавьте группу с приборами, и здесь появится однолинейная схема щитка и лист А3 для печати.', print: { mode: 'a3', label: 'Печать А3 по ГОСТ', note: 'Лист А3 по ГОСТ 21.613', doc: 'лист А3' } },
  { id: 'assembly', label: 'Сборка', empty: 'Добавьте группу с приборами, и здесь появится порядок сборки щитка: монтажная схема, ряды, гребёнки, шины и подключение кабелей.', print: { mode: 'assembly', label: 'Печать листа сборки', note: 'Лист для сборки щитка на столе', doc: 'лист' } },
  { id: 'steps', label: 'Шаги сборки', empty: 'Добавьте группу с приборами, и здесь появится сборка щитка по шагам: от корпуса и аппаратов до кабеля каждой группы.', print: { mode: 'steps', label: 'Печать шагов', note: 'Каждый шаг на своём листе', doc: 'шаги сборки' } },
  { id: 'estimate', label: 'Смета', print: REPORT },
  { id: 'notes', label: 'Основания', print: REPORT }
];

export const reportTab = (id: string): ReportTab => REPORT_TABS.find(t => t.id === id) ?? REPORT_TABS[0];
