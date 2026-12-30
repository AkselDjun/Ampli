import type { Appliance, Cfg, Line, Meas, Photo, Project, Room, RoomApp } from '../../core/types';
import type { FloorRoom } from '../../core/floor';
import type { WeakPt } from '../../core/weak';
import { normProject } from '../../core/project';
import { mkLine } from '../../core/templates';
import { sampleProject } from '../demo';

export const PROJECT_KEYS = {
  schema: 1, id: 1, name: 1, address: 1, client: 1, author: 1, created: 1, updated: 1, sample: 1, cfg: 1, lines: 1,
  checks: 1, proto: 1, rooms: 1, photos: 1, work: 1, acts: 1, old: 1, weak: 1, floor: 1, stage: 1, sent: 1, opt: 1, deal: 1, signs: 1, market: 1, extras: 1, orders: 1, walk: 1, call: 1, grid: 1, archived: 1, normsOk: 1, nudged: 1, live: 1, signCode: 1, pass: 1, log: 1, show3d: 1, plan: 1, team: 1, asks: 1, pay: 1, visits: 1, part: 1, demo: 1
} satisfies Record<keyof Project, 1>;

export const CFG_KEYS = {
  supply: 1, method: 1, drop: 1, ko: 1, k: 1, alloc: 1, minS: 1, zs: 1, feeder: 1, prot: 1, box: 1, inCable: 1,
  spd: 1, vr: 1, afdd: 1, margin: 1, grpCable: 1, obj: 1, sip: 1, rz: 1, uzoSet: 1, haveBox: 1, haveIn: 1, walls: 1
} satisfies Record<keyof Cfg, 1>;

export const LINE_KEYS = {
  id: 1, name: 1, type: 1, phase: 1, wet: 1, out: 1, meas: 1, zone: 1, sockets: 1, perSocket: 1, len: 1, lenTyp: 1, byPlan: 1, apps: 1, prio: 1, prot: 1, dev: 1, notes: 1, have: 1, board: 1, feed: 1
} satisfies Record<keyof Line, 1>;

export const APP_KEYS = { id: 1, name: 1, w: 1, n: 1, br: 1, m: 1, cos: 1, alt: 1 } satisfies Record<keyof Appliance, 1>;
export const MEAS_KEYS = { zs: 1, ins: 1, leak: 1, rcd: 1 } satisfies Record<keyof Meas, 1>;
export const PHOTO_KEYS = { id: 1, tag: 1, line: 1, note: 1, at: 1, traces: 1, ref: 1 } satisfies Record<keyof Photo, 1>;
export const ROOM_KEYS = { id: 1, name: 1, kitchen: 1, apps: 1 } satisfies Record<keyof Room, 1>;
export const ROOM_APP_KEYS = { id: 1, name: 1, w: 1, n: 1, tag: 1 } satisfies Record<keyof RoomApp, 1>;
export const FLOOR_KEYS = { id: 1, name: 1, use: 1, sys: 1, area: 1, wpm: 1, app: 1 } satisfies Record<keyof FloorRoom, 1>;
export const WEAK_PT_KEYS = { id: 1, room: 1, kind: 1, n: 1, len: 1 } satisfies Record<keyof WeakPt, 1>;

export const PHOTO_BYTES: Record<string, string> = { 'ph-wall': 'wall photo bytes', 'ph-plate': 'plate photo bytes', 'ph-old': 'old wiring photo bytes', 'ph-plan': 'plan image bytes' };

export const SIGN = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const T = Date.UTC(2026, 10, 10, 9, 0, 0);

function raw(): Project {
  const base = sampleProject();
  const stove = mkLine('Плита трёхфазная', 'power', 11, [['Электроплита', 9000, 1]]);
  const lines: Line[] = [
    ...base.lines,
    { ...stove, phase: '3', zone: 'Кухня', prio: 'p' },
    { ...mkLine('Котёл', 'power', 8, [['Электрокотёл', 6000, 1]]), phase: 'L2', zone: 'Котельная', prio: 's', prot: 'rcbo', dev: { curve: 'C', poles: '2P', icu: 6, rt: 'A', brand: 'ABB' } },
    { ...mkLine('Уличные розетки', 'socket', 25, [['Газонокосилка', 1400, 1]]), phase: 'L3', zone: 'Двор', out: true, sockets: 2, perSocket: 1000, have: ['cab'], lenTyp: true },
    { ...mkLine('Баня', 'power', 32, []), id: 'bath', phase: 'L3', feed: { prot: 'rcd', ko: 0.8, box: 'surface', vr: true, spd: true, away: true, haveIn: true, uzoSet: { Парилка: { rt: 'A' } } } },
    { ...mkLine('Свет бани', 'light', 9, [['Светильник', 20, 4]]), zone: 'Предбанник', board: 'bath', byPlan: { far: 4.2, br: [1.1, 4.2, 3], s: 0, w: 1, l: 2, o: 0, box: true } },
    { ...mkLine('Розетки бани', 'socket', 12, [['Чайник', 2000, 1]]), zone: 'Парилка', wet: true, board: 'bath' }
  ];
  const i = lines.findIndex(l => l.type === 'socket');
  lines[i] = {
    ...lines[i],
    meas: { zs: 0.62, ins: 25, leak: 2.1, rcd: 22 },
    apps: [
      ...lines[i].apps,
      { id: 'x', name: 'Компрессор', w: 900, n: 1, cos: 0.8, alt: true },
      { id: 'y', name: 'LED-лента', w: 9.6, n: 1, br: 2, m: 4 }
    ],
    notes: [{ id: 'n1', t: 'Заказчик просит розетку у окна', at: T }, { id: 'n2', t: 'Проверить коробку за шкафом', at: T + 60_000, done: true }]
  };
  const ids = lines.map((_, k) => 'i' + (900 + k));
  return {
    ...base,
    id: 'p-full',
    name: 'Дом в Колодищах',
    address: 'Минский р-н, д. Колодищи, ул. Лесная, 7',
    client: 'Петров П. П.',
    author: 'ИП Сидоров',
    created: T,
    updated: T + 3600_000,
    sample: false,
    cfg: {
      ...base.cfg,
      supply: 3, method: 'wall', drop: 0, ko: 0.6, k: 0.9, alloc: 25, minS: 'safe', zs: 0.4, feeder: 0.5,
      prot: 'rcd', box: 'gkl', inCable: 'frls', spd: 'on', vr: 'on', afdd: 'sock', margin: 1.1, grpCable: 'nym',
      obj: 'house', sip: 35, rz: 8, uzoSet: { Кухня: { rt: 'A', In: 40, brand: 'IEK' } }, haveBox: '', haveIn: 'on', walls: 'concrete'
    },
    lines: lines.map((l, k) => ({ ...l, id: ids[k], ...(l.board ? { board: ids[lines.findIndex(x => x.id === l.board)] } : {}), apps: l.apps.map((a, j) => ({ ...a, id: ids[k] + '-' + j })) })),
    stage: 2,
    archived: 1765000000000,
    normsOk: 1796590800000,
    nudged: T + 7200_000,
    signCode: '048213',
    live: { id: 'A'.repeat(22), key: 'B'.repeat(22), at: T, till: T + 7776000_000, mark: 'k1', got: T + 1000 },
    pass: { id: 'C'.repeat(22), key: 'D'.repeat(22), at: T, mark: 'k2' },
    team: {
      who: ['uid-ivan'],
      names: { '': 'Сидоров', 'uid-ivan': 'Иван' },
      note: 'Ключи у соседа',
      tasks: [{ id: 'tk1', text: 'Собрать щиток', who: 'uid-ivan', due: '2026-11-12', kind: 'build' }],
      says: [{ id: 'sy1', by: 'uid-ivan', at: T + 4000_000, text: 'Нет гребёнки 3P' }],
      marks: { 'task:tk1': { v: 'done', at: T + 5000_000, by: 'uid-ivan' }, 'check:marks': { v: '1', at: T + 5100_000, by: '' } }
    },
    asks: [{ id: 'E'.repeat(22), key: 'F'.repeat(22), shop: 'Мир света', note: 'Нужно к пятнице', at: T, till: T + 2592000_000, mark: 'k3', skip: ['Дюбели'], got: 1, quote: { at: T + 3600_000, who: 'Анна', note: 'Доставка завтра', lines: [{ name: 'Автомат 1P C16', price: 6.7, stock: 'have' }, { name: 'Щиток на 36 модулей', stock: 'none', note: 'Есть на 48' }] } }],
    log: [{ id: 'g1', date: '2026-11-15', text: 'Протянуты клеммы, проверены УЗО' }],
    sent: { at: T + 1800_000, lines: [{ id: ids[0], name: lines[0].name, zone: lines[0].zone ?? '', pd: 1200, In: 16, curve: 'C', S: 2.5, len: 20, prot: 'rcd', have: 'cab' }], total: 4000, cfg: { supply: '1', method: 'open', prot: 'rcbo', grpCable: 'vvg', inCable: 'vvg', vr: 'off', spd: 'off', afdd: 'off', walls: 'brick', haveBox: 'off', haveIn: 'off' }, work: { switch: 3 } },
    checks: { 'Затяжка клемм': true, 'Маркировка групп': false },
    proto: { date: '2026-11-10', device: 'MPI-540, зав. № 123', by: 'Сидоров С. С.' },
    rooms: [
      { id: 'r1', name: 'Кухня', kitchen: true, apps: [{ id: 'r1-1', name: 'Чайник', w: 2200, n: 1, tag: 's' }, { id: 'r1-2', name: 'Светильник', w: 36, n: 2, tag: 'l' }] },
      { id: 'r2', name: 'Котельная', apps: [{ id: 'r2-1', name: 'Котёл', w: 6000, n: 1, tag: 'p' }] }
    ],
    photos: [
      { id: 'ph-wall', tag: 'wall', line: ids[0], note: 'Стена в гостиной', at: T, traces: [{ pts: [0, 0, 500, 0, 500, 800], note: 'от коробки вниз' }], ref: { pts: [600, 200, 800, 210, 805, 900, 595, 890], w: 800, h: 2000, up: 0, side: 1500 } },
      { id: 'ph-plate', tag: 'plate', line: ids[2], note: '', at: T + 60_000 },
      { id: 'ph-old', tag: 'old', line: 'o1', note: 'Коробка над дверью', at: T + 90_000 }
    ],
    work: { switch: 12, socket: 30 },
    acts: { start: '2026-11-01', end: '2026-11-09', warranty: 24, recheck: 3 },
    opt: ['УЗДП 1P+N 16 А', 'w:switch'],
    deal: { tier: 'safe', drop: ['w:switch'], total: 4321.5, at: T + 2400_000, added: ['vr'] },
    market: { ref: true, region: 'center' },
    extras: [{ id: 'x1', name: 'Перенос розетки на кухне', qty: 2, unit: 'шт', price: 18 }],
    orders: [{ n: 1, at: T + 3000_000, base: 4321.5, total: 4400, lines: ['Г1 Свет: длина 20 → 24 м'], extras: [{ id: 'x0', name: 'Дополнительная точка: розетка у дивана', qty: 1, unit: 'шт', price: 25 }], signs: { client: SIGN, at: T + 3100_000 }, ok: T + 3200_000 }],
    pay: { plan: [{ id: 'y1', name: 'Аванс', share: 40, due: '2026-11-05', fix: 1760 }, { id: 'y2', name: 'После сдачи', share: 60 }], got: [{ id: 'm1', at: '2026-11-05', sum: 1760, note: 'на карту' }] },
    part: {
      scen: 'room',
      rooms: [{ id: 'r1', name: 'Кухня', on: true }],
      lines: [
        { id: 'p1', type: 'socket', sure: 'yes', act: 'keep', cable: { metal: 'al', sec: 2.5, pe: 'no', len: 14, ins: 12, zs: 0.9, bad: true }, len: 3, apps: [{ name: 'Чайник', w: 2200, n: 1, was: true }], wet: true, note: 'Коробка за шкафом', name: 'Розетки', zone: 'Кухня' },
        { id: 'p2', type: 'power', sure: 'no', act: 'new', cable: {}, len: 9, apps: [{ name: 'Варочная панель', w: 7200, n: 1 }], three: true, name: 'Плита', zone: 'Кухня' }
      ],
      devs: [
        { id: 'd0', kind: 'in', act: 'keep', sure: 'yes', In: 40, curve: 'C', mod: 2 },
        { id: 'd1', kind: 'rcd', act: 'new', sure: 'yes', In: 40, ma: 30, mod: 2, lines: ['p1'], name: 'УЗО кухни' },
        { id: 'd2', kind: 'mcb', act: 'swap', sure: 'maybe', In: 25, curve: 'C', mod: 1, line: 'p1', to: { kind: 'rcbo', In: 16 } }
      ],
      points: [{ id: 'q1', k: 's', act: 'move', sure: 'yes', n: 2, name: 'У мойки', line: 'p1', m: 3, photo: 'ph-wall', x: 100, y: 200, tx: 400, ty: 210, zone: 'Кухня' }],
      panel: { type: 'mod', box: 12, sure: 'yes', swap: true, to: 24 },
      net: { supply: 1, alloc: 10, zs: 0.4, ko: 0.4, metal: 'cu', sec: 6, sure: 'yes', method: 'wall', walls: 'brick' },
      done: { off: T },
      todo: [{ id: 't1', text: 'Забрать ключ' }],
      adv: [{ id: 'a1', text: 'Заменить свет в коридоре' }],
      tier: 'opt',
      fault: { sym: 'rcd', found: 'Утечка в духовке', fix: 'Заменён прибор' }
    },
    visits: [{ id: 'z1', kind: 'measure', day: '2026-11-03', time: '10:00', done: true }, { id: 'z2', kind: 'own', day: '2026-11-20', name: 'Привезти щит', note: 'домофон 12', zone: 'Кухня', repeat: 'month', dom: 31 }, { id: 'z3', kind: 'own', day: '2026-11-21', name: 'Проверить контакт', line: ids[0] }],
    walk: { pts: { [ids[0] + ':0:x']: { s: 'move', note: 'на 30 см левее' } }, adds: ['Розетка у дивана'], checks: { tags: true, ins: true }, signs: { client: SIGN } },
    call: { sym: 'rcd', date: '2026-11-20', lines: { [ids[0]]: { m: 'app', app: 'Чайник', ins: '0.3', leak: '4' } }, causes: ['app', 'wet'], done: 'Заменён чайник, коробка просушена' },
    grid: { res: 'Минский РЭС', tuNo: '12/345', tuDate: '2026-10-01', tuKw: '15', cat: 'III', done: { ask: true, bal: true } },
    signs: { client: SIGN, master: SIGN, at: T + 7200_000 },
    plan: {
      levels: [
        { id: 'lv1', name: '1 этаж', img: 'ph-plan', ratio: 0.8, cal: [0, 0, 1000, 0, 11000], ceil: 2700, panels: [{ board: '', x: 100, y: 100, h: 1600 }, { board: ids[lines.findIndex(l => l.feed)], x: 900, y: 700 }], riser: [150, 120], pts: [{ id: 'pp1', k: 's', line: ids[lines.length - 1], x: 700, y: 300, h: 1100, n: 2, t: 'Чайник' }, { id: 'pp3', k: 's', line: 'q1', x: 200, y: 110 }, { id: 'pp4', k: 's', line: 'q1>', x: 300, y: 110 }, { id: 'pp2', k: 'w', line: ids[lines.length - 2], x: 600, y: 200 }], boxes: [{ line: ids[lines.length - 1], x: 650, y: 280 }], rooms: [{ id: 'rm1', name: 'Кухня', at: [100, 100, 400, 100, 400, 500, 100, 500], sz: [3300, 0, 3300, 0], area: 14.5, ceil: 2600, f: 'tile', c: 'sage' }, { id: 'rm2', name: 'Эркер', at: [420, 100, 700, 100, 800, 300, 700, 500, 420, 500] }], gaps: [{ id: 'gp1', k: 'door', x: 400, y: 300, w: 73, v: true, h: 2000, o: 3 }, { id: 'gp2', k: 'win', x: 250, y: 100, w: 127 }, { id: 'gp3', k: 'win', x: 750, y: 200, w: 100, a: 63.4, h: 1500, b: 800 }], out: 380, ceilOk: true, north: 45, items: [{ id: 'it1', k: 'table', x: 250, y: 300, w: 1200, d: 750, h: 750, a: 90 }] },
        { id: 'lv2', name: 'Мансарда', ratio: 0.7, ceil: 2400, panels: [], riser: [150, 120], pts: [], boxes: [] }
      ],
      way: 'floor',
      ways: { [ids[lines.length - 1]]: 'wall' }
    },
    show3d: true,
    old: { metal: 'al', sec: 2.5, pe: 'no', net: 'tnc', panel: 'fuse', ins: '0.4', age: '45', signs: ['heat', 'twist'], obs: [{ id: 'o1', where: 'Кухня', text: 'Скрутка меди с алюминием без переходной клеммы', lvl: 'fix' }] },
    floor: [
      { id: 'f1', name: 'Санузел', use: 'bath', sys: 'mat', area: 3.5, wpm: 150, app: 'Тёплый пол (Ванная)' },
      { id: 'f2', name: 'Лоджия', use: 'loggia', sys: 'cable', area: 4, wpm: 180 }
    ],
    weak: {
      ont: true,
      pts: [
        { id: 'w1', room: 'Гостиная', kind: 'lan', n: 2, len: 18 },
        { id: 'w2', room: 'Спальня', kind: 'tv', n: 1, len: 14 },
        { id: 'w3', room: 'Двор', kind: 'cam', n: 2, len: 30 },
        { id: 'w4', room: 'Калитка', kind: 'door', n: 1, len: 25 }
      ]
    }
  };
}

export function fullProject(): Project {
  return normProject(JSON.parse(JSON.stringify(raw())), true) as Project;
}

export function withoutIds(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(withoutIds);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (k !== 'id' && k !== 'lid' && x !== undefined) out[k] = k === 'board' || k === 'line' ? true : k === 'ways' ? Object.values(x as object) : withoutIds(x);
    return out;
  }
  return v;
}
