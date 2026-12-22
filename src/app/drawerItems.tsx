import type { ReactNode } from 'react';
import { IconBolt, IconBook, IconBug, IconCap, IconCart, IconCompare, IconGrid, IconHeat, IconLan, IconMeter, IconPlan, IconPlug, IconRooms, IconSpark, IconWire } from '../ui/Icons';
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
  { id: 'plan', label: 'По фото или описанию', hint: 'Фото планировки или пара слов о том, что нужно', icon: <IconPlan />, run: go.plan },
  { id: 'rooms', label: 'Комнаты', hint: 'Группы по списку помещений', icon: <IconRooms />, run: go.rooms },
  { id: 'old', label: 'Старая проводка', hint: 'Обследование и заключение', icon: <IconWire />, run: go.oldWiring },
  { id: 'call', label: 'Поиск неисправности', hint: 'Выбивает УЗО или автомат, нет питания: поиск по группам и заключение', icon: <IconBolt />, run: go.call },
  { id: 'grid', label: 'Подключение к сети', hint: 'Частный дом: обращение в РЭС и комплект для надзора', icon: <IconPlug />, run: go.grid },
  { id: 'floor', label: 'Тёплый пол', hint: 'Мат, кабель, терморегулятор', icon: <IconHeat />, run: go.floor },
  { id: 'weak', label: 'Слаботочка', hint: 'Интернет, ТВ, камеры, домофон', icon: <IconLan />, run: go.weak },
  { id: 'norms', label: 'Вопрос по нормам', hint: 'Короткий ответ с пунктом СН или ТКП', icon: <IconBook />, run: go.norms },
  { id: 'quote', label: 'Прикинуть цену', hint: 'Вилка цены по площади до проекта', icon: <IconMeter />, run: go.quote },
  { id: 'calcs', label: 'Калькуляторы', hint: 'Сечение, потеря напряжения, петля, утечка. Откроются в новой вкладке', icon: <IconGrid />, ext: true, run: () => { window.open('./calc/', '_blank', 'noopener'); } },
  { id: 'compare', label: 'Сравнить', hint: 'Сравнение вариантов: что изменится, если убрать или добавить', icon: <IconCompare />, run: go.compare },
  { id: 'shop', label: 'Где купить', hint: 'Список из спецификации и ваши прайсы', icon: <IconCart />, run: go.shop }
];

export const helpItems = (go: NavActions): DrawerItem[] => [
  ...(go.whatsNew ? [{ id: 'fresh', label: 'Что нового', hint: FRESH_HINT, icon: <IconSpark />, run: go.whatsNew }] : []),
  { id: 'tour', label: 'Обучение', hint: 'Короткий тур по приложению', icon: <IconCap />, run: go.tour },
  { id: 'problem', label: 'Сообщить о проблеме', hint: 'Отчёт без проектов и контактов', icon: <IconBug />, run: go.problem }
];
