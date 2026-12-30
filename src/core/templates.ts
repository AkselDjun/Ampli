import type { Appliance, Cfg, Content, Line, LineType, Phase } from './types';
import { nid } from './ids';
import { KO_FLAT, KO_HOUSE, KO_LEGACY } from './norms';

export function defaultCfg(): Cfg {
  return { supply: 1, method: 'wall', drop: 0, ko: KO_LEGACY, k: 1, alloc: 15, minS: 'safe', zs: 0.3, feeder: 0, prot: 'rcd' };
}

type AppDef = [string, number, number];

export function mkLine(
  name: string,
  type: LineType,
  len: number,
  apps: AppDef[],
  phase?: Phase
): Line {
  return {
    id: nid(),
    name,
    type,
    phase: phase || 'L1',
    len,
    apps: apps.map(a => ({ id: nid(), name: a[0], w: a[1], n: a[2] }))
  };
}

type Dev = [string, number, number, Partial<Appliance>?];

export const roomLine = (name: string, type: LineType, len: number, zone: string, apps: Dev[], o: Partial<Line> = {}): Line => {
  const l = mkLine(name, type, len, apps.map(a => [a[0], a[1], a[2]] as AppDef));
  return { ...l, zone, ...o, apps: l.apps.map((a, i) => ({ ...a, ...(apps[i][3] ?? {}) })) };
};

export const ALT = { alt: true };

const twoRooms = (): Line[] => {
  return [
    roomLine('Свет: комнаты', 'light', 9, 'Комнаты', [['Люстра в гостиной', 60, 1, { br: 4 }], ['Точечные светильники в прихожей', 7, 6, { br: 3 }], ['Люстра в спальне', 45, 1, { br: 6 }], ['Бра у кровати', 10, 2, { br: 7 }], ['Светильник на лоджии', 15, 1, { br: 8 }], ['Светильники в санузле', 7, 3, { br: 4 }]]),
    roomLine('Свет: кухня', 'light', 7, 'Кухня', [['Светильник на кухне', 36, 1, { br: 3 }], ['LED-лента над столешницей', 9.6, 1, { br: 2, m: 3 }]]),
    roomLine('Розетки: гостиная', 'socket', 14, 'Комнаты', [['Телевизор', 120, 1], ['Саундбар', 60, 1], ['Роутер', 15, 1], ['Ноутбук', 90, 1], ['Пылесос', 1600, 1]], { sockets: 8 }),
    roomLine('Розетки: спальня', 'socket', 18, 'Комнаты', [['Компьютер', 450, 1], ['Монитор', 35, 1], ['Утюг', 2200, 1], ['Зарядки телефонов', 20, 2]], { sockets: 6 }),
    roomLine('Розетки: кухня', 'socket', 8, 'Кухня', [['Чайник', 2200, 1, ALT], ['Кофемашина', 1450, 1, ALT], ['Тостер', 850, 1, ALT]], { sockets: 4 }),
    roomLine('Холодильник и СВЧ', 'socket', 7, 'Кухня', [['Микроволновая печь', 1250, 1], ['Холодильник', 150, 1], ['Вытяжка', 120, 1]], { sockets: 3 }),
    roomLine('Варочная панель', 'power', 7, 'Кухня', [['Индукционная варочная панель', 7200, 1]], { prot: 'rcbo' }),
    roomLine('Духовой шкаф', 'power', 7, 'Кухня', [['Духовой шкаф', 3500, 1]]),
    roomLine('Посудомойка', 'power', 8, 'Кухня', [['Посудомоечная машина', 1900, 1]]),
    roomLine('Стиральная машина', 'power', 6, 'Ванная', [['Стиральная машина', 2200, 1]], { wet: true }),
    roomLine('Розетка в санузле', 'socket', 6, 'Ванная', [['Фен', 1800, 1], ['Электробритва', 15, 1]], { wet: true, sockets: 1 }),
    roomLine('Водонагреватель', 'power', 6, 'Ванная', [['Водонагреватель 80 л', 1500, 1]], { wet: true }),
    roomLine('Тёплый пол', 'power', 6, 'Ванная', [['Тёплый пол в санузле', 450, 1]], { wet: true }),
    roomLine('Кондиционер', 'power', 16, 'Комнаты', [['Кондиционер в спальне', 850, 1]], { prot: 'rcbo' })
  ];
};

export type TplKey = 'studio' | 'k1' | 'k2' | 'k3' | 'house' | 'blank';

export const TPL_NAME: Record<Exclude<TplKey, 'blank'>, string> = {
  studio: 'Студия',
  k1: '1-комнатная квартира',
  k2: '2-комнатная квартира',
  k3: '3-комнатная квартира',
  house: 'Частный дом'
};

export const TPL_LIST: { key: TplKey; title: string; sub: string }[] = [
  { key: 'studio', title: 'Студия', sub: 'до 35 м²' },
  { key: 'k1', title: '1-комнатная', sub: '35–50 м²' },
  { key: 'k2', title: '2-комнатная', sub: '50–70 м²' },
  { key: 'k3', title: '3-комнатная', sub: 'от 70 м²' },
  { key: 'house', title: 'Частный дом', sub: 'ввод СИП, улица, котёл' },
  { key: 'blank', title: 'Пустой проект', sub: 'без групп' }
];

const kitchen = (len: number, zone = 'Кухня'): Line[] => [
  roomLine('Розетки: кухня', 'socket', len, zone, [['Чайник', 2200, 1, ALT], ['Мультиварка', 900, 1, ALT], ['Блендер', 600, 1, ALT], ['Вытяжка', 150, 1]], { sockets: 4 }),
  roomLine('Холодильник и СВЧ', 'socket', len, zone, [['Микроволновая печь', 1250, 1], ['Холодильник', 150, 1]], { sockets: 2 })
];

const plate = (len: number, zone = 'Кухня', small = false): Line[] => small
  ? [roomLine('Варочная панель', 'power', len, zone, [['Варочная панель на 2 конфорки', 3500, 1]])]
  : [roomLine('Варочная панель', 'power', len, zone, [['Индукционная варочная панель', 7200, 1]]), roomLine('Духовой шкаф', 'power', len + 1, zone, [['Духовой шкаф', 3000, 1]])];

const bath = (len: number, zone: string): Line[] => [
  roomLine('Стиральная машина', 'power', len, zone, [['Стиральная машина', 2200, 1]], { wet: true }),
  roomLine('Водонагреватель', 'power', len, zone, [['Водонагреватель 80 л', 2000, 1]], { wet: true }),
  roomLine('Розетка в ванной', 'socket', len, zone, [['Фен', 1800, 1]], { wet: true, sockets: 1 })
];

export function tplLines(k: TplKey, elec: boolean): Line[] {
  const L: Line[] = [];
  if (k === 'studio') {
    L.push(roomLine('Освещение', 'light', 16, 'Комната', [['Люстра', 60, 1], ['Точечные светильники', 7, 8], ['Светильник в санузле', 15, 2]]));
    L.push(roomLine('Розетки: комната', 'socket', 14, 'Комната', [['Телевизор', 120, 1], ['Компьютер', 400, 1], ['Пылесос', 1600, 1], ['Зарядки телефонов', 20, 2]], { sockets: 8 }));
    L.push(...kitchen(9));
    if (elec) L.push(...plate(8, 'Кухня', true));
    L.push(...bath(6, 'Санузел'));
  } else if (k === 'k1') {
    L.push(roomLine('Освещение', 'light', 20, 'Комната', [['Люстра в комнате', 60, 1], ['Светильник на кухне', 36, 1], ['Точечные светильники в прихожей', 7, 6], ['Светильник в ванной', 15, 2]]));
    L.push(roomLine('Розетки: комната', 'socket', 16, 'Комната', [['Телевизор', 120, 1], ['Компьютер', 400, 1], ['Пылесос', 1600, 1], ['Зарядки телефонов', 20, 2]], { sockets: 8 }));
    L.push(...kitchen(11));
    if (elec) L.push(...plate(10));
    L.push(...bath(8, 'Ванная'));
  } else if (k === 'k2') {
    return twoRooms().filter(l => elec || (l.name !== 'Варочная панель' && l.name !== 'Духовой шкаф'));
  } else if (k === 'house') {
    L.push(roomLine('Освещение: дом', 'light', 35, 'Комнаты', [['Люстры в комнатах', 60, 4], ['Светильник на кухне', 36, 2], ['Точечные светильники в коридоре', 7, 10], ['Светильник в ванной', 15, 2]]));
    L.push(roomLine('Розетки: гостиная', 'socket', 24, 'Комнаты', [['Телевизор', 150, 1], ['Компьютер', 400, 1], ['Пылесос', 1600, 1]], { sockets: 8 }));
    L.push(roomLine('Розетки: спальни', 'socket', 30, 'Комнаты', [['Утюг', 2200, 1], ['Телевизор', 100, 1], ['Зарядки телефонов', 20, 4]], { sockets: 10 }));
    L.push(...kitchen(14));
    if (elec) L.push(roomLine('Электроплита', 'power', 13, 'Кухня', [['Электроплита с духовкой', 9000, 1]], { phase: '3' }));
    L.push(...bath(12, 'Ванная'));
    L.push(roomLine('Котёл', 'power', 8, 'Котельная', [['Газовый котёл с насосом', 200, 1]]));
    L.push(roomLine('Насос скважины', 'power', 25, 'Улица', [['Насос скважины', 1100, 1]], { out: true }));
    L.push(roomLine('Освещение: двор', 'light', 40, 'Улица', [['Прожектор с датчиком движения', 50, 2], ['Светильники у дорожки', 10, 6]], { out: true }));
    L.push(roomLine('Розетки: двор и гараж', 'socket', 30, 'Улица', [['Газонокосилка', 1600, 1, ALT], ['Инструмент', 1200, 1, ALT], ['Мойка высокого давления', 1800, 1, ALT]], { out: true, sockets: 4 }));
  } else if (k === 'k3') {
    L.push(roomLine('Освещение: комнаты', 'light', 30, 'Комнаты', [['Люстра в гостиной', 60, 1], ['Люстра в спальне', 45, 1], ['Люстра в детской', 45, 1], ['Бра у кровати', 10, 2]]));
    L.push(roomLine('Освещение: кухня и коридор', 'light', 20, 'Комнаты', [['Светильник на кухне', 36, 1], ['Точечные светильники в коридоре', 7, 8], ['Светильник в ванной', 15, 2]]));
    L.push(roomLine('Розетки: гостиная', 'socket', 22, 'Комнаты', [['Телевизор', 150, 1], ['Компьютер', 400, 1], ['Пылесос', 1600, 1]], { sockets: 8 }));
    L.push(roomLine('Розетки: спальня и детская', 'socket', 28, 'Комнаты', [['Утюг', 2200, 1], ['Телевизор', 100, 1], ['Зарядки телефонов', 20, 4]], { sockets: 10 }));
    L.push(...kitchen(14));
    if (elec) L.push(...plate(13));
    L.push(roomLine('Посудомоечная машина', 'power', 12, 'Кухня', [['Посудомоечная машина', 1900, 1]]));
    L.push(...bath(11, 'Ванная'));
    L.push(roomLine('Кондиционеры', 'power', 20, 'Комнаты', [['Кондиционер в спальне', 850, 1], ['Кондиционер в гостиной', 1000, 1]]));
  }
  return L;
}

export function blank(): Content {
  return { sample: false, cfg: { ...defaultCfg(), ko: KO_FLAT }, lines: [] };
}

const HOUSE_PHASE: Record<string, Phase> = { Комнаты: 'L1', Котельная: 'L1', Кухня: 'L2', Улица: 'L2', Ванная: 'L3' };

const flatCfg = (): Cfg => ({ ...defaultCfg(), ko: KO_FLAT, alloc: 12 });

const houseCfg = (): Cfg => ({ ...defaultCfg(), supply: 3, ko: KO_HOUSE, alloc: 15, zs: 0.8, obj: 'house', sip: 20, spd: 'on' });

export const trainContent = (): Content => ({ sample: true, cfg: flatCfg(), lines: twoRooms() });

export const typical = (l: Line): Line => ({ ...l, lenTyp: true });

export const forTemplate = (c: Pick<Content, 'cfg' | 'lines'>): Pick<Content, 'cfg' | 'lines'> => {
  const { rz: _rz, ...cfg } = c.cfg;
  void _rz;
  return {
    cfg,
    lines: c.lines.map(({ meas: _m, notes: _n, ...l }) => {
      void _m;
      void _n;
      return l;
    })
  };
};

export function contentFor(k: TplKey, elec: boolean): Content {
  if (k === 'blank') return blank();
  if (k === 'house') return { sample: false, cfg: houseCfg(), lines: tplLines(k, elec).map(l => typical(l.phase === '3' ? l : { ...l, phase: HOUSE_PHASE[l.zone ?? ''] ?? 'L1' })) };
  return { sample: false, cfg: { ...flatCfg(), ...(k === 'k3' ? { alloc: 15 } : {}) }, lines: tplLines(k, elec).map(typical) };
}

export interface Start {
  house: boolean;
  tpl: TplKey;
  elec: boolean;
}

export function startTemplates(house: boolean): typeof TPL_LIST {
  return TPL_LIST.filter(t => t.key === 'blank' || (t.key === 'house') === house);
}

export function startContent(s: Start): Content {
  if (s.tpl === 'blank') return s.house ? { sample: false, cfg: houseCfg(), lines: [] } : blank();
  return contentFor(s.house ? 'house' : s.tpl === 'house' ? 'k2' : s.tpl, s.elec);
}

export function startName(o: { name: string; address: string; house: boolean; tpl: TplKey; n: number }): string {
  const own = o.name.trim() || o.address.trim();
  if (own) return own;
  if (o.house) return TPL_NAME.house;
  return o.tpl === 'blank' ? 'Проект ' + (o.n + 1) : TPL_NAME[o.tpl];
}
