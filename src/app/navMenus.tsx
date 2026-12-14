import { plural } from '../core/format';
import { initials, recentProjects, whenLabel } from '../core/recent';
import type { Project } from '../core/types';
import { STAGES, stageOf } from '../core/stage';
import { IconBook, IconCap, IconCart, IconCompare, IconFolder, IconGrid, IconHeat, IconKeys, IconLan, IconMeter, IconNet, IconPlan, IconPlus, IconSpark, IconRooms, IconWire } from '../ui/Icons';
import type { MenuGroup } from '../ui/MenuButton';
import type { NavActions } from './types';
import { FRESH_HINT } from './useTour';

export const RECENT_LIMIT = 5;

export const projectMenu = (list: readonly Project[], cur: string, now: number, go: NavActions, net = ''): MenuGroup[] => [
  {
    id: 'recent',
    title: 'Недавние',
    items: recentProjects(list, cur, RECENT_LIMIT).map(x => ({
      id: x.id,
      label: x.name || 'Без названия',
      hint: x.lines.length + ' ' + plural(x.lines.length, ['группа', 'группы', 'групп']) + (stageOf(x) ? ' · ' + STAGES[stageOf(x)].name : '') + ' · ' + whenLabel(x.updated, now),
      mark: initials(x.name),
      current: x.id === cur,
      run: () => go.project(x.id)
    }))
  },
  {
    id: 'all',
    items: [
      { id: 'new', label: 'Новый проект', icon: <IconPlus />, run: go.newProject },
      { id: 'all', label: 'Все проекты', hint: 'Файлы, ссылки и резервные копии', icon: <IconGrid />, run: go.projects }
    ]
  },
  ...(net ? [{ id: 'net', items: [{ id: 'net', label: 'Параметры сети', hint: net, icon: <IconNet />, run: go.network }] }] : [])
];

export const toolsMenu = (go: NavActions): MenuGroup[] => [
  {
    id: 'build',
    title: 'Собрать',
    items: [
      { id: 'plan', label: 'По планировке', hint: 'Фото планировки и пара слов о том, что нужно', icon: <IconPlan />, run: go.plan },
      { id: 'rooms', label: 'Комнаты', hint: 'Группы по списку помещений', icon: <IconRooms />, run: go.rooms },
      { id: 'old', label: 'Старая проводка', hint: 'Обследование и заключение', icon: <IconWire />, run: go.oldWiring }
    ]
  },
  {
    id: 'compare',
    title: 'Сравнить',
    items: [{ id: 'compare', label: 'Сравнение вариантов', hint: 'Что изменится, если убрать или добавить', icon: <IconCompare />, run: go.compare }]
  },
  {
    id: 'calc',
    title: 'Посчитать',
    items: [
      { id: 'floor', label: 'Тёплый пол', hint: 'Мат, кабель, терморегулятор', icon: <IconHeat />, run: go.floor },
      { id: 'weak', label: 'Слаботочка', hint: 'Интернет, ТВ, камеры, домофон', icon: <IconLan />, run: go.weak },
      { id: 'quote', label: 'Прикинуть цену', hint: 'Вилка цены по площади до проекта', icon: <IconMeter />, run: go.quote },
      { id: 'calcs', label: 'Калькуляторы по нормам', hint: 'Сечение, потеря напряжения, петля, утечка. Откроются в новой вкладке', icon: <IconGrid />, run: () => { window.open('./calc/', '_blank', 'noopener'); } }
    ]
  },
  {
    id: 'shop',
    title: 'Закупка',
    items: [{ id: 'shop', label: 'Где купить', hint: 'Список из спецификации и ваши прайсы', icon: <IconCart />, run: go.shop }]
  }
];

export const settingsMenu = (go: NavActions): MenuGroup[] => [
  {
    id: 'data',
    items: [
      { id: 'lib', label: 'Мои данные', hint: 'Реквизиты, цены, шаблоны, тема', icon: <IconBook />, run: go.library },
      { id: 'share', label: 'Обмен и резервные копии', hint: 'Файлы, пароль, замок, отчёт о проблеме', icon: <IconFolder />, run: go.share }
    ]
  },
  {
    id: 'help',
    items: [
      ...(go.whatsNew ? [{ id: 'fresh', label: 'Что нового', hint: FRESH_HINT, icon: <IconSpark />, run: go.whatsNew }] : []),
      { id: 'tour', label: 'Обучение', hint: 'Короткий тур по приложению', icon: <IconCap />, run: go.tour },
      { id: 'keys', label: 'Горячие клавиши', hint: 'J, K, E, N и ?', icon: <IconKeys />, run: go.keys }
    ]
  }
];
