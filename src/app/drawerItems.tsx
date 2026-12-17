import type { ReactNode } from 'react';
import { IconBug, IconCap, IconCart, IconCompare, IconGrid, IconHeat, IconKeys, IconLan, IconMeter, IconPlan, IconRooms, IconSpark, IconWire } from '../ui/Icons';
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

export const toolItems = (go: NavActions): DrawerItem[] => [
  { id: 'plan', label: 'По планировке', hint: 'Фото планировки и пара слов о том, что нужно', icon: <IconPlan />, run: go.plan },
  { id: 'rooms', label: 'Комнаты', hint: 'Группы по списку помещений', icon: <IconRooms />, run: go.rooms },
  { id: 'old', label: 'Старая проводка', hint: 'Обследование и заключение', icon: <IconWire />, run: go.oldWiring },
  { id: 'floor', label: 'Тёплый пол', hint: 'Мат, кабель, терморегулятор', icon: <IconHeat />, run: go.floor },
  { id: 'weak', label: 'Слаботочка', hint: 'Интернет, ТВ, камеры, домофон', icon: <IconLan />, run: go.weak },
  { id: 'quote', label: 'Прикинуть цену', hint: 'Вилка цены по площади до проекта', icon: <IconMeter />, run: go.quote },
  { id: 'calcs', label: 'Калькуляторы', hint: 'Сечение, потеря напряжения, петля, утечка. Откроются в новой вкладке', icon: <IconGrid />, ext: true, run: () => { window.open('./calc/', '_blank', 'noopener'); } },
  { id: 'compare', label: 'Сравнить', hint: 'Сравнение вариантов: что изменится, если убрать или добавить', icon: <IconCompare />, run: go.compare },
  { id: 'shop', label: 'Где купить', hint: 'Список из спецификации и ваши прайсы', icon: <IconCart />, run: go.shop }
];

export const helpItems = (go: NavActions): DrawerItem[] => [
  ...(go.whatsNew ? [{ id: 'fresh', label: 'Что нового', hint: FRESH_HINT, icon: <IconSpark />, run: go.whatsNew }] : []),
  { id: 'tour', label: 'Обучение', hint: 'Короткий тур по приложению', icon: <IconCap />, run: go.tour },
  { id: 'keys', label: 'Горячие клавиши', hint: 'J, K, E, N и ?', icon: <IconKeys />, run: go.keys },
  { id: 'problem', label: 'Сообщить о проблеме', hint: 'Отчёт без проектов и контактов', icon: <IconBug />, run: go.problem }
];
