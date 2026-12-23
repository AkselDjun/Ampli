import type { ReactNode } from 'react';
import { IconBolt, IconBook, IconBug, IconCap, IconFloor, IconGrid, IconMeter, IconPlan, IconSpark, IconUser, IconWire } from '../ui/Icons';
import type { NavActions } from './types';
import { FRESH_HINT } from './useTour';

export const RECENT_LIMIT = 5;

export interface DrawerItem {
  id: string;
  label: string;
  hint: string;
  icon: ReactNode;
  ext?: boolean;
  run: () => void;
}

export interface DrawerGroup {
  id: string;
  title: string;
  items: DrawerItem[];
}

export const toolGroups = (go: NavActions): DrawerGroup[] => [
  { id: 'start', title: 'Начать проект', items: [
    { id: 'plan', label: 'По фото или описанию', hint: 'Фото планировки или пара слов о том, что нужно', icon: <IconPlan />, run: go.plan },
    { id: 'quote', label: 'Прикинуть цену', hint: 'Вилка цены по площади до проекта', icon: <IconMeter />, run: go.quote }
  ] },
  { id: 'site', title: 'На объекте', items: [
    ...(go.team ? [{ id: 'team', label: 'Бригада', hint: 'Объекты, задачи и отметки с объекта', icon: <IconUser />, run: go.team }] : []),
    { id: 'floor-plan', label: go.house ? 'План дома' : 'План квартиры', hint: 'Щиток, розетки и свет на плане, длины линий по масштабу', icon: <IconFloor />, run: go.floorPlan },
    { id: 'old', label: 'Старая проводка', hint: 'Обследование и заключение', icon: <IconWire />, run: go.oldWiring },
    { id: 'call', label: 'Поиск неисправности', hint: 'Выбивает УЗО или автомат, нет питания: поиск по группам и заключение', icon: <IconBolt />, run: go.call }
  ] },
  { id: 'ref', title: 'Справочник', items: [
    { id: 'norms', label: 'Вопрос по нормам', hint: 'Короткий ответ с пунктом СН или ТКП', icon: <IconBook />, run: go.norms },
    { id: 'calcs', label: 'Калькуляторы', hint: 'Сечение, потеря напряжения, петля, утечка. Откроются в новой вкладке', icon: <IconGrid />, ext: true, run: () => { window.open('./calc/', '_blank', 'noopener'); } }
  ] },
  { id: 'help', title: 'Помощь', items: [
    ...(go.whatsNew ? [{ id: 'fresh', label: 'Что нового', hint: FRESH_HINT, icon: <IconSpark />, run: go.whatsNew }] : []),
    { id: 'tour', label: 'Обучение', hint: 'Короткий тур по приложению', icon: <IconCap />, run: go.tour },
    { id: 'problem', label: 'Сообщить о проблеме', hint: 'Отчёт без проектов и контактов', icon: <IconBug />, run: go.problem }
  ] }
];
