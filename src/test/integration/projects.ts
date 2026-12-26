import * as fc from 'fast-check';
import { houseSample } from '../../core/houseSample';
import { normProject, sampleProject } from '../../core/project';
import { mkLine } from '../../core/templates';
import type { Appliance, Cfg, Line, Project } from '../../core/types';
import { emptyLib } from '../../store/lib';
import type { Lib } from '../../store/lib';
import { fullProject } from './full';

export const DAY = 86_400_000;
export const CREATED = new Date(2026, 10, 5, 12).getTime();

export const project = (o: Partial<Project> = {}): Project => {
  const base = sampleProject();
  return normProject({ ...base, sample: false, id: 'p', created: CREATED, updated: CREATED + DAY, market: { ref: true, region: 'minsk' }, ...o }, true) as Project;
};

export const cfg = (o: Partial<Cfg> = {}): Cfg => ({ ...sampleProject().cfg, ...o });

export const line = (id: string, name: string, type: Line['type'], len: number, apps: [string, number, number][], o: Partial<Line> = {}): Line => {
  const l = mkLine(name, type, len, apps);
  return { ...l, id, apps: l.apps.map((a, i) => ({ ...a, id: id + '-' + i })), ...o };
};

export const LONG = 'Розетки рабочей зоны кухни-гостиной вдоль окна и островной столешницы с выдвижным блоком';

const flat = (): Project => project({ name: 'Квартира на Сурганова', address: 'Минск, Сурганова 24, кв. 5', client: 'Петров П. П.', author: 'Иванов И. И.' });

const reconstruction = (): Project => project({
  name: 'Реконструкция',
  cfg: cfg({ prot: 'rcd', haveBox: 'on', haveIn: 'on' }),
  lines: [
    line('a', 'Свет', 'light', 18, [['Люстра', 60, 3]], { zone: 'Комнаты', have: ['cab', 'dev'] }),
    line('b', 'Розетки', 'socket', 22, [['Чайник', 2000, 1]], { zone: 'Комнаты', have: ['cab'] }),
    line('c', 'Плита', 'power', 9, [['Электроплита', 7000, 1]], { zone: 'Кухня', have: ['dev'] }),
    line('d', 'Стиральная машина', 'power', 11, [['Стиральная машина', 2100, 1]], { zone: 'Ванная', wet: true })
  ]
});

const mixed = (): Project => project({
  name: 'Смешанная защита',
  cfg: cfg({ prot: 'rcd', vr: 'on', spd: 'on', afdd: 'sock' }),
  lines: [
    line('a', 'Свет', 'light', 18.5, [['Люстра', 60, 3]], { zone: 'Комнаты' }),
    line('b', 'Розетки', 'socket', 22.3, [['Чайник', 2000, 1]], { zone: 'Комнаты', prot: 'rcbo' }),
    line('c', 'Кухня', 'socket', 9.7, [['Микроволновка', 1200, 1]], { zone: 'Кухня', dev: { curve: 'B', In: 16, icu: 6, brand: 'ABB' } }),
    line('d', 'Бойлер', 'power', 11.1, [['Водонагреватель', 2000, 1]], { zone: 'Ванная', wet: true, prot: 'rcbo', dev: { poles: '2P', rt: 'A' } }),
    line('e', 'Розетка в ванной', 'socket', 11.4, [['Фен', 1800, 1]], { zone: 'Ванная', wet: true })
  ]
});

const large = (): Project => project({
  name: 'Коттедж на 45 групп',
  cfg: cfg({ supply: 3, prot: 'rcd', alloc: 40, ko: 0.4 }),
  lines: Array.from({ length: 45 }, (_, i) => line('g' + i, 'Группа помещения ' + (i + 1), (['light', 'socket', 'power'] as const)[i % 3], 8 + (i % 17), [['Прибор ' + (i + 1), 300 + (i % 7) * 250, 1]], { zone: 'Помещение ' + (Math.floor(i / 5) + 1), phase: (['L1', 'L2', 'L3'] as const)[Math.floor(i / 5) % 3] }))
});

const long = (): Project => project({
  name: 'Реконструкция электроснабжения трёхкомнатной квартиры с объединением кухни и гостиной',
  address: 'Минская область, Минский район, агрогородок Колодищи, улица Академика Александрова, дом 124, корпус 3, квартира 218',
  client: 'Константинопольский-Преображенский Александр Владиславович',
  author: 'Общество с ограниченной ответственностью «Белэлектромонтажналадка»',
  cfg: cfg({ prot: 'rcd' }),
  lines: Array.from({ length: 21 }, (_, i) => line('n' + i, i % 2 ? 'Электроводонагреватель-накопитель' + i : LONG.slice(0, 60) + ' ' + i, i % 2 ? 'power' : 'socket', 12, [[LONG.slice(0, 50), 900, 1]], { zone: 'Кухня-гостиная-столовая ' + (i % 4) }))
});

const bare = (): Project => project({ name: '', address: '', client: '', author: '', market: undefined });

const house = (): Project => normProject({ ...houseSample(), sample: false }, true) as Project;

export const PROJECTS: Record<string, () => Project> = { flat, full: fullProject, house, reconstruction, mixed, large, long, bare };

export const LIB: Lib = {
  ...emptyLib(),
  prices: { 'Шина PE (заземления)': 4.45, 'Шина N (нулевая)': 3.33 },
  labor: { chase: 9.35, socket: 7.77, visit: 35 },
  tiers: { on: true, markup: [7, 11, 13] }
};

const arbApp = (id: string): fc.Arbitrary<Appliance> => fc.record({
  id: fc.constant(id),
  name: fc.constantFrom('Чайник', 'Утюг', 'Люстра', 'Водонагреватель', 'Холодильник', 'Компрессор', 'Электроплита'),
  w: fc.integer({ min: 20, max: 3400 }),
  n: fc.integer({ min: 1, max: 4 }),
  br: fc.constantFrom(0, 1.5, 2.35, 4)
});

const arbLine = (i: number, three: boolean, boards: string[]): fc.Arbitrary<Line> => fc.record({
  name: fc.constantFrom('Свет', 'Розетки', 'Бойлер', LONG),
  type: fc.constantFrom('light' as const, 'socket' as const, 'power' as const),
  phase: three ? fc.constantFrom('L1' as const, 'L2' as const, 'L3' as const) : fc.constant('L1' as const),
  zone: fc.constantFrom('', 'Кухня', 'Ванная', 'Комната'),
  wet: fc.boolean(),
  len: fc.integer({ min: 0, max: 4500 }).map(v => v / 100),
  prot: fc.constantFrom(undefined, 'rcd' as const, 'rcbo' as const),
  have: fc.constantFrom(undefined, ['cab' as const], ['dev' as const], ['cab' as const, 'dev' as const]),
  board: fc.constantFrom('', ...boards),
  apps: fc.tuple(arbApp('p' + i + '-0'), arbApp('p' + i + '-1')).chain(([a, b]) => fc.constantFrom([a], [a, b], [a]))
}).map(l => ({ ...l, id: 'r' + i, board: l.board || undefined }) as unknown as Line);

export const arbProject: fc.Arbitrary<Project> = fc.record({
  three: fc.boolean(),
  house: fc.boolean(),
  sub: fc.boolean(),
  n: fc.integer({ min: 1, max: 14 }),
  prot: fc.constantFrom('rcd' as const, 'rcbo' as const),
  method: fc.constantFrom('wall', 'open'),
  on: fc.tuple(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean()),
  walls: fc.constantFrom('gas', 'brick', 'concrete', 'gkl'),
  afdd: fc.constantFrom('off', 'sock', 'all')
}).chain(o => fc.tuple(...Array.from({ length: o.n }, (_, i) => arbLine(i, o.three, o.sub ? ['bath'] : []))).map(lines => project({
  cfg: cfg({ supply: o.three ? 3 : 1, obj: o.house ? 'house' : undefined, sip: 25, prot: o.prot, method: o.method, vr: o.on[0] ? 'on' : 'off', spd: o.on[1] ? 'on' : 'off', haveBox: o.on[2] ? 'on' : '', haveIn: o.on[3] ? 'on' : '', walls: o.walls, afdd: o.afdd } as Partial<Cfg>),
  lines: [...lines, ...(o.sub ? [line('bath', 'Баня', 'power', 20, [], { feed: { prot: 'rcd', ko: 1, vr: true } })] : [])]
})));
