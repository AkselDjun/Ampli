import type { Cfg, Content, Line, LineType, Phase } from './types';
import { nid } from './ids';

export function defaultCfg(): Cfg {
  return { supply: 1, method: 'wall', drop: 0, ko: 0.75, k: 1, alloc: 15, minS: 'safe', zs: 0.3, feeder: 0, prot: 'rcd' };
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

type Pt = [string, number, number, number?, number?];

const withPts = (l: Line, pts: Pt[]): Line => ({
  ...l,
  apps: l.apps.map((a, i) => ({ ...a, ...(pts[i][3] ? { br: pts[i][3] } : {}), ...(pts[i][4] ? { m: pts[i][4] } : {}) }))
});

const ln = (name: string, type: LineType, len: number, pts: Pt[], extra: Partial<Line>): Line =>
  ({ ...withPts(mkLine(name, type, len, pts.map(p => [p[0], p[1], p[2]] as AppDef)), pts), ...extra });

export function sample(): Content {
  return {
    sample: true,
    cfg: { ...defaultCfg(), ko: 0.35, alloc: 12 },
    lines: [
      ln('Свет: комнаты', 'light', 9, [['Люстра в гостиной', 60, 1, 4], ['Точечные светильники в прихожей', 7, 6, 3], ['Люстра в спальне', 45, 1, 6], ['Бра у кровати', 10, 2, 7], ['Светильник на лоджии', 15, 1, 8], ['Светильники в санузле', 7, 3, 4]], { zone: 'Комнаты' }),
      ln('Свет: кухня', 'light', 7, [['Светильник на кухне', 36, 1, 3], ['LED-лента над столешницей', 9.6, 1, 2, 3]], { zone: 'Кухня' }),
      ln('Розетки: гостиная', 'socket', 14, [['Телевизор', 120, 1], ['Саундбар', 60, 1], ['Роутер', 15, 1], ['Ноутбук', 90, 1], ['Пылесос', 1600, 1]], { zone: 'Комнаты', sockets: 8 }),
      ln('Розетки: спальня', 'socket', 18, [['Компьютер', 450, 1], ['Монитор', 35, 1], ['Утюг', 2200, 1], ['Зарядки телефонов', 20, 2]], { zone: 'Комнаты', sockets: 6 }),
      ln('Розетки: кухня', 'socket', 8, [['Чайник', 2200, 1], ['Кофемашина', 1450, 1]], { zone: 'Кухня', sockets: 4 }),
      ln('Холодильник и СВЧ', 'socket', 7, [['Микроволновая печь', 1250, 1], ['Холодильник', 150, 1], ['Вытяжка', 120, 1]], { zone: 'Кухня', sockets: 3 }),
      ln('Варочная панель', 'power', 7, [['Индукционная варочная панель', 7200, 1]], { zone: 'Кухня' }),
      ln('Духовой шкаф', 'power', 7, [['Духовой шкаф', 3500, 1]], { zone: 'Кухня' }),
      ln('Посудомойка', 'power', 8, [['Посудомоечная машина', 1900, 1]], { zone: 'Кухня' }),
      ln('Стиральная машина', 'power', 6, [['Стиральная машина', 2200, 1]], { zone: 'Ванная', wet: true }),
      ln('Розетка в санузле', 'socket', 6, [['Фен', 1800, 1], ['Электробритва', 15, 1]], { zone: 'Ванная', wet: true, sockets: 1 }),
      ln('Водонагреватель', 'power', 6, [['Водонагреватель 80 л', 1500, 1]], { zone: 'Ванная', wet: true }),
      ln('Тёплый пол', 'power', 6, [['Тёплый пол в санузле', 450, 1]], { zone: 'Ванная', wet: true }),
      ln('Кондиционер', 'power', 16, [['Кондиционер в спальне', 850, 1]], { zone: 'Комнаты' })
    ]
  };
}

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

const kitchen = (len: number): Line =>
  mkLine('Розетки: кухня', 'socket', len, [['Чайник', 2200, 1], ['Микроволновая печь', 1200, 1], ['Холодильник', 150, 1], ['Вытяжка', 200, 1]]);

const plate = (len: number): Line =>
  mkLine('Плита и духовка', 'power', len, [['Варочная панель', 4500, 1], ['Духовой шкаф', 2500, 1]]);

export function tplLines(k: TplKey, elec: boolean): Line[] {
  const L: Line[] = [];
  if (k === 'studio') {
    L.push(mkLine('Освещение', 'light', 15, [['Основной свет', 150, 1], ['Кухня и санузел', 100, 1]]));
    L.push(mkLine('Розетки: комната', 'socket', 14, [['Телевизор', 150, 1], ['Компьютер', 400, 1], ['Зарядки и мелкая техника', 200, 1]]));
    L.push(kitchen(10));
    if (elec) L.push(plate(8));
    L.push(mkLine('Стиральная машина', 'power', 6, [['Стиральная машина', 2200, 1]]));
    L.push(mkLine('Бойлер', 'power', 5, [['Водонагреватель', 2000, 1]]));
  } else if (k === 'k1') {
    L.push(mkLine('Освещение', 'light', 18, [['Комната', 180, 1], ['Кухня', 90, 1], ['Коридор и санузел', 100, 1]]));
    L.push(mkLine('Розетки: комната', 'socket', 16, [['Телевизор', 150, 1], ['Компьютер', 400, 1], ['Пылесос', 1600, 1], ['Зарядки и мелкая техника', 200, 1]]));
    L.push(kitchen(12));
    if (elec) L.push(plate(10));
    L.push(mkLine('Стиральная машина', 'power', 9, [['Стиральная машина', 2200, 1]]));
    L.push(mkLine('Бойлер', 'power', 7, [['Водонагреватель', 2000, 1]]));
  } else if (k === 'k2') {
    return sample().lines.filter(l => elec || (l.name !== 'Варочная панель' && l.name !== 'Духовой шкаф'));
  } else if (k === 'house') {
    const z = (l: Line, zone: string, o: Partial<Line> = {}): Line => ({ ...l, zone, ...o });
    L.push(z(mkLine('Освещение: дом', 'light', 35, [['Комнаты', 300, 1], ['Кухня и коридор', 150, 1], ['Санузел', 60, 1]]), 'Дом'));
    L.push(z(mkLine('Розетки: комнаты', 'socket', 30, [['Телевизор', 150, 1], ['Компьютер', 400, 1], ['Пылесос', 1600, 1]]), 'Дом'));
    L.push(z(kitchen(15), 'Кухня'));
    if (elec) L.push(z(plate(12), 'Кухня'));
    L.push(z(mkLine('Стиральная машина', 'power', 12, [['Стиральная машина', 2200, 1]]), 'Санузел', { wet: true }));
    L.push(z(mkLine('Бойлер', 'power', 10, [['Водонагреватель', 2000, 1]]), 'Санузел', { wet: true }));
    L.push(z(mkLine('Котёл', 'power', 8, [['Газовый котёл с насосом', 200, 1]]), 'Котельная'));
    L.push(z(mkLine('Насос скважины', 'power', 25, [['Насос скважины', 1100, 1]]), 'Улица', { out: true }));
    L.push(z(mkLine('Освещение: двор', 'light', 40, [['Фонари во дворе', 150, 1]]), 'Улица', { out: true }));
    L.push(z(mkLine('Розетки: двор и гараж', 'socket', 30, [['Газонокосилка', 1600, 1], ['Инструмент', 1200, 1]]), 'Улица', { out: true }));
  } else if (k === 'k3') {
    L.push(mkLine('Освещение: комнаты', 'light', 30, [['Гостиная', 180, 1], ['Спальня', 120, 1], ['Детская', 120, 1]]));
    L.push(mkLine('Освещение: кухня и коридор', 'light', 20, [['Кухня', 90, 1], ['Коридор и санузел', 100, 1]]));
    L.push(mkLine('Розетки: гостиная', 'socket', 22, [['Телевизор', 150, 1], ['Компьютер', 400, 1], ['Пылесос', 1600, 1]]));
    L.push(mkLine('Розетки: спальни', 'socket', 28, [['Телевизор', 150, 2], ['Компьютер', 400, 1], ['Зарядки и мелкая техника', 200, 1]]));
    L.push(kitchen(16));
    if (elec) L.push(plate(14));
    L.push(mkLine('Посудомоечная машина', 'power', 10, [['Посудомоечная машина', 2000, 1]]));
    L.push(mkLine('Стиральная машина', 'power', 12, [['Стиральная машина', 2200, 1]]));
    L.push(mkLine('Бойлер', 'power', 11, [['Водонагреватель', 2000, 1]]));
    L.push(mkLine('Кондиционер', 'power', 18, [['Кондиционер', 1200, 1]]));
  }
  return L;
}

export function blank(): Content {
  return { sample: false, cfg: defaultCfg(), lines: [] };
}

const houseCfg = (): Cfg => ({ ...defaultCfg(), supply: 3, alloc: 15, zs: 0.8, obj: 'house', sip: 20, spd: 'on' });

export function contentFor(k: TplKey, elec: boolean): Content {
  if (k === 'blank') return blank();
  if (k === 'house') {
    const ph: Phase[] = ['L1', 'L2', 'L3'];
    return { sample: false, cfg: houseCfg(), lines: tplLines(k, elec).map((l, i) => ({ ...l, phase: ph[i % 3] })) };
  }
  return { sample: false, cfg: defaultCfg(), lines: tplLines(k, elec) };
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
