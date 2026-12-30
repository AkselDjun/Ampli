import type { Project } from './types';
import type { Part, PartApp, PartDev, PartLine, PartPoint } from './partdata';
import type { SitePlan } from './planpoints';
import { putPanel, setRiser } from './planedit';
import { putSpot } from './partmap';
import { TWO_ROOMS, levelOf, spotOf } from './exampleplan';
import { DAY, TEACH, dayAt } from './examplekit';
import { MASTER_SIGN } from './examplesign';
import { normProject } from './project';
import { nid } from './ids';

export const PART_NAME = 'Пример: частичный ремонт двушки';
export const PANEL_PHOTO = 'example-panel';

type Spot = [x: number, y: number, tx?: number, ty?: number];

const app = (name: string, w: number, was = false): PartApp => ({ name, w, n: 1, ...(was ? { was: true as const } : {}) });

export function partExample(now = Date.now()): Project {
  const at = (days: number): number => now + days * DAY;
  const line = (x: Omit<PartLine, 'id' | 'sure' | 'type'> & Partial<Pick<PartLine, 'sure' | 'type'>>): PartLine => ({ id: nid(), sure: 'yes', type: 'socket', ...x });
  const al = { metal: 'al' as const, sec: 2.5, pe: 'no' as const };
  const cu = { metal: 'cu' as const, sec: 2.5, pe: 'yes' as const };
  const rooms = line({ name: 'Розетки: гостиная и спальня', zone: 'Гостиная', act: 'keep', cable: { ...al, len: 22, ins: 6, zs: 1.1 }, apps: [app('Телевизор', 150, true), app('Компьютер', 450, true), app('Утюг', 2200, true)], note: TEACH + ' Старый алюминий 2,5 мм² под автоматом 25 А' });
  const light = line({ name: 'Свет: вся квартира', type: 'light', zone: 'Коридор', act: 'keep', sure: 'no', cable: { ...al, len: 20 }, apps: [app('Светильники', 300, true)], note: TEACH + ' Коробки света ещё не вскрывали, линию нужно осмотреть' });
  const kitchenOld = line({ name: 'Старые розетки кухни', zone: 'Кухня', act: 'off', cable: { ...al, len: 11, bad: true }, apps: [app('Чайник', 2200, true), app('Холодильник', 150, true)], note: 'Изоляция крошится, линию снимаем' });
  const bath = line({ name: 'Розетка: санузел', zone: 'Санузел', act: 'keep', wet: true, cable: { ...cu, len: 8, ins: 120, zs: 0.8 }, apps: [app('Фен', 1800, true)], note: TEACH + ' Розетка в санузле без УЗО' });
  const kitchen = line({ name: 'Розетки: кухня', zone: 'Кухня', act: 'new', cable: {}, len: 9, apps: [app('Чайник', 2200), app('Холодильник', 150)], meas: { ins: 420 } });
  const oven = line({ name: 'Духовой шкаф', type: 'power', zone: 'Кухня', act: 'new', cable: {}, len: 10, apps: [app('Духовой шкаф', 3400)] });
  const washer = line({ name: 'Стиральная машина', type: 'power', zone: 'Санузел', act: 'new', wet: true, cable: {}, len: 7, apps: [app('Стиральная машина', 2200)] });
  const lines = [rooms, light, kitchenOld, bath, kitchen, oven, washer];
  const dev = (x: Omit<PartDev, 'id' | 'sure' | 'act' | 'mod'> & Partial<Pick<PartDev, 'act' | 'mod'>>): PartDev => ({ id: nid(), sure: 'yes', act: 'keep', mod: 1, ...x });
  const devs = [
    dev({ kind: 'in', In: 40, curve: 'C', mod: 2 }),
    dev({ kind: 'mcb', In: 16, curve: 'C', line: light.id }),
    dev({ kind: 'mcb', In: 25, curve: 'C', line: rooms.id }),
    dev({ kind: 'mcb', In: 25, curve: 'C', line: kitchenOld.id, act: 'off' }),
    dev({ kind: 'mcb', In: 16, curve: 'C', line: bath.id }),
    dev({ kind: 'other', name: 'Звонок' })
  ];
  const spots: [PartPoint, Spot][] = [];
  const point = (zone: string, k: PartPoint['k'], act: PartPoint['act'], own: PartLine, name: string, spot: Spot, m?: number): void => {
    spots.push([{ id: nid(), zone, k, act, sure: 'yes', n: 1, name, line: own.id, ...(m ? { m } : {}) }, spot]);
  };
  point('Кухня', 's', 'off', kitchenOld, 'Старая розетка у окна', [3580, 420]);
  point('Кухня', 's', 'off', kitchenOld, 'Старая розетка у мойки', [6160, 2620]);
  point('Кухня', 's', 'new', kitchen, 'Чайник', [6160, 490]);
  point('Кухня', 's', 'new', kitchen, 'Рабочая зона', [6160, 1690]);
  point('Кухня', 's', 'new', kitchen, 'Холодильник', [6160, 2890]);
  point('Кухня', 's', 'new', kitchen, 'У стола', [3580, 1100]);
  point('Кухня', 'o', 'new', oven, 'Духовой шкаф', [6160, 1090]);
  point('Кухня', 'l', 'swap', light, 'Светильник', [4870, 1600]);
  point('Кухня', 'w', 'move', light, 'Выключатель', [3800, 3140, 5000, 3140], 1.5);
  point('Санузел', 's', 'keep', bath, 'Розетка у зеркала', [3580, 5550]);
  point('Санузел', 'o', 'new', washer, 'Стиральная машина', [5260, 5700]);
  point('Санузел', 'l', 'swap', light, 'Светильник', [4420, 5670]);
  point('Гостиная', 's', 'keep', rooms, 'Телевизор', [3340, 1960]);
  point('Гостиная', 's', 'move', rooms, 'Розетка за диваном', [60, 1200, 60, 4100], 3.5);
  point('Гостиная', 'l', 'keep', light, 'Люстра', [1700, 2650]);
  point('Спальня', 's', 'keep', rooms, 'У кровати', [9080, 1160]);
  point('Спальня', 'l', 'keep', light, 'Люстра', [7740, 2300]);
  point('Коридор', 'l', 'keep', light, 'Светильник', [4870, 3960]);
  const part: Part = {
    scen: 'room',
    rooms: ['Кухня', 'Санузел', 'Гостиная', 'Спальня', 'Коридор'].map((name, i) => ({ id: nid(), name, ...(i < 2 ? { on: true as const } : {}) })),
    lines,
    devs,
    points: spots.map(([q]) => q),
    panel: { type: 'mod', box: 12, sure: 'yes' },
    net: { supply: 1, alloc: 8, zs: 0.6, ko: 0.6, metal: 'al', sec: 10, sure: 'yes', method: 'wall', walls: 'concrete' },
    done: Object.fromEntries(['shoot', 'cut', 'off:кухня', 'route:' + kitchen.id].map((id, i) => [id, at(-1) + i * 3_600_000])),
    todo: [{ id: nid(), text: 'Уточнить, где идёт стояк отопления в кухне' }],
    adv: [{ id: nid(), text: 'В следующий ремонт заменить алюминиевые линии гостиной, спальни и света' }]
  };
  let plan: SitePlan = { levels: [levelOf(TWO_ROOMS)] };
  plan = setRiser(putPanel(plan, 0, '', ...spotOf(TWO_ROOMS, 9080, 5700)), 0, ...spotOf(TWO_ROOMS, 5380, 6560));
  for (const [q, [x, y, tx, ty]] of spots) {
    plan = putSpot(part, plan, 0, q.id, ...spotOf(TWO_ROOMS, x, y)) ?? plan;
    if (tx !== undefined && ty !== undefined) plan = putSpot(part, plan, 0, q.id, ...spotOf(TWO_ROOMS, tx, ty), true) ?? plan;
  }
  return normProject({
    id: nid(),
    name: PART_NAME,
    address: 'г. Гомель, ул. Тестовая, 7, кв. 12',
    client: 'Образцова Мария Ивановна',
    author: 'ИП Образцов О. О.',
    created: at(-6),
    updated: now,
    sample: true,
    demo: 'part',
    market: { ref: true, region: 'center' },
    cfg: {},
    lines: [],
    part,
    plan,
    stage: 2,
    photos: [{ id: PANEL_PHOTO, tag: 'before', line: 'part@panel', note: 'Щиток до работ. Учебный рисунок', at: at(-6) }],
    extras: [{ id: nid(), name: 'Заделка штробы гипсом', qty: 6, unit: 'м', price: 9 }],
    signs: { master: MASTER_SIGN, at: at(-5) },
    visits: [
      { id: nid(), kind: 'measure', day: dayAt(now, -6), time: '17:30', done: true },
      { id: nid(), kind: 'own', name: 'Заменить линии кухни', day: dayAt(now, 0), time: '09:00' },
      { id: nid(), kind: 'handover', day: dayAt(now, 4), time: '15:00' }
    ]
  }, true) as Project;
}
