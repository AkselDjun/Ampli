import type { Cfg, Line, Phase, Project } from './types';
import type { Deal } from './deal';
import { workOpt } from './deal';
import { ALT, defaultCfg, roomLine } from './templates';
import { generalSockets } from './gensock';
import { calcAll } from './calc';
import { factsOf, snapshot } from './sent';
import { makeOrder } from './changes';
import { putPanel, setRiser } from './planedit';
import { HOUSE_LOW, HOUSE_TOP, levelOf, spotOf } from './exampleplan';
import { DAY, TEACH, dayAt, drawn, measured, moneyOf, note, paidBy } from './examplekit';
import { CLIENT_SIGN, MASTER_SIGN } from './examplesign';
import { walkPoints } from './walk';
import { allCalcs, allRows } from './boards';
import { normProject } from './project';
import { nid } from './ids';

export const HOUSE_NAME = 'Пример: дом с нуля';

const cfg = (): Cfg => ({
  ...defaultCfg(), supply: 3, ko: 0.45, alloc: 28, zs: 0.8, obj: 'house', sip: 28, rz: 14, spd: 'on', vr: 'on', walls: 'gas',
  uzoSet: { Ванная: { rt: 'A', brand: 'ABB' } }
});

function houseLines(now: number): { lines: Line[]; ev: Line; pump: Line; slow: Line } {
  const at = (days: number): number => now + days * DAY;
  const garage: Line = { ...roomLine('Гараж', 'power', 14, 'Гараж', [], { phase: '3' }), feed: { ko: 0.7, spd: true } };
  const inGarage = (l: Line): Line => ({ ...l, board: garage.id });
  const pump = roomLine('Насос скважины', 'power', 32, 'Улица', [['Насос скважины', 1100, 1]], { phase: 'L1', out: true, dev: { curve: 'C' }, notes: [note('Скважину пробурили дальше, чем в проекте: линия стала длиннее', at(-15), true)] });
  const ev = inGarage(roomLine('Зарядка электромобиля', 'power', 8, 'Гараж', [['Зарядная станция электромобиля 11 кВт', 11000, 1]], { phase: '3', prot: 'rcbo', dev: { curve: 'C', rt: 'A' }, notes: [note('Станцию подключит поставщик, замеры после подключения', at(-6))] }));
  const slow = roomLine('Розетки: терраса и двор', 'socket', 25, 'Улица', [['Газонокосилка', 1600, 1, ALT], ['Мойка высокого давления', 1800, 1, ALT]], { phase: 'L1', out: true, sockets: 3, notes: [note(TEACH + ' Петля измерена выше расчётной: проверить контакты в уличной коробке', at(-2))] });
  const of = (phase: Phase, more: Partial<Line> = {}): Partial<Line> => ({ phase, ...more });
  const lines: Line[] = [
    roomLine('Свет: 1 этаж', 'light', 20, '1 этаж', [['Люстра в гостиной', 60, 1], ['Люстра в кабинете', 45, 1], ['Точечные светильники в холле', 7, 8], ['Светильник на лестнице', 12, 1], ['Светильник в санузле', 12, 2], ['Светильник в постирочной', 18, 1], ['Светильник в котельной', 18, 1]], of('L1')),
    roomLine('Розетки: гостиная', 'socket', 18, '1 этаж', [['Телевизор', 150, 1], ['Саундбар', 60, 1], ['Роутер', 15, 1], ['Пылесос', 1600, 1]], of('L1', { sockets: 8, notes: [note('Две розетки за телевизором на высоте 1,1 м', at(-20), true)] })),
    roomLine('Розетки: кабинет и холл', 'socket', 20, '1 этаж', [['Компьютер', 450, 1], ['Монитор', 35, 2], ['Принтер', 400, 1]], of('L1', { sockets: 8 })),
    roomLine('Кондиционер: гостиная', 'power', 14, '1 этаж', [['Кондиционер в гостиной', 1000, 1]], of('L1', { prot: 'rcbo' })),
    roomLine('Свет: 2 этаж', 'light', 24, '2 этаж', [['Люстра в спальне', 60, 1], ['Люстра в детской', 45, 1], ['Люстра в гостевой', 45, 1], ['Точечные светильники в холле 2 этажа', 7, 6], ['Светильник в ванной', 12, 2]], of('L3')),
    roomLine('Розетки: спальня и гостевая', 'socket', 26, '2 этаж', [['Утюг', 2200, 1], ['Телевизор', 100, 1], ['Зарядки телефонов', 20, 4]], of('L3', { sockets: 9 })),
    roomLine('Розетки: детская и холл 2 этажа', 'socket', 26, '2 этаж', [['Компьютер', 450, 1], ['Ночник', 10, 1], ['Пылесос', 1600, 1]], of('L3', { sockets: 6 })),
    roomLine('Свет: кухня-столовая', 'light', 10, 'Кухня-столовая', [['Светильник над столом', 36, 2], ['LED-лента над столешницей', 9.6, 1, { m: 4 }]], of('L2')),
    roomLine('Розетки: кухня-столовая', 'socket', 10, 'Кухня-столовая', [['Чайник', 2200, 1, ALT], ['Кофемашина', 1450, 1, ALT], ['Тостер', 850, 1, ALT], ['Вытяжка', 150, 1]], of('L2', { sockets: 6 })),
    roomLine('Холодильник и СВЧ', 'socket', 9, 'Кухня-столовая', [['Микроволновая печь', 1250, 1], ['Холодильник', 150, 1]], of('L2', { sockets: 2 })),
    roomLine('Варочная панель', 'power', 9, 'Кухня-столовая', [['Индукционная варочная панель', 7200, 1]], of('3', { prot: 'rcbo', prio: 'p', dev: { icu: 6, rt: 'A', brand: 'ABB' } })),
    roomLine('Духовой шкаф', 'power', 10, 'Кухня-столовая', [['Духовой шкаф', 3400, 1]], of('L2')),
    roomLine('Посудомоечная машина', 'power', 11, 'Кухня-столовая', [['Посудомоечная машина', 1900, 1]], of('L2')),
    roomLine('Стиральная машина', 'power', 12, 'Постирочная', [['Стиральная машина', 2200, 1]], of('L2', { wet: true })),
    roomLine('Сушильная машина', 'power', 12, 'Постирочная', [['Сушильная машина', 900, 1]], of('L2', { wet: true })),
    roomLine('Розетки: ванная', 'socket', 16, 'Ванная', [['Фен', 1800, 1]], of('L3', { wet: true, sockets: 2 })),
    roomLine('Водонагреватель', 'power', 16, 'Ванная', [['Водонагреватель 100 л', 2000, 1]], of('L3', { wet: true })),
    roomLine('Тёплый пол: ванная', 'power', 15, 'Ванная', [['Тёплый пол в ванной', 675, 1]], of('L3', { wet: true })),
    roomLine('Электрокотёл', 'power', 6, 'Котельная', [['Электрокотёл 9 кВт', 9000, 1]], of('3', { prio: 's' })),
    roomLine('Насосы отопления', 'power', 6, 'Котельная', [['Циркуляционный насос', 90, 2]], of('L1', { dev: { curve: 'C' } })),
    garage,
    inGarage(roomLine('Свет: гараж', 'light', 8, 'Гараж', [['Светильник в гараже', 36, 2]], of('L1'))),
    inGarage({ ...generalSockets('Гараж'), name: 'Розетки: гараж', phase: 'L2', len: 10 }),
    inGarage(roomLine('Привод ворот', 'power', 7, 'Гараж', [['Привод ворот гаража', 350, 1]], of('L1', { dev: { curve: 'C' } }))),
    ev,
    pump,
    roomLine('Свет: двор', 'light', 45, 'Улица', [['Прожектор с датчиком движения', 50, 2], ['Светильники у дорожки', 10, 6]], of('L1', { out: true })),
    slow
  ];
  return { lines, ev, pump, slow };
}

const CREW = { ivan: 'example-ivan', olga: 'example-olga' };

export function houseExample(now = Date.now()): Project {
  const at = (days: number): number => now + days * DAY;
  const made = houseLines(now);
  const { ev, pump, slow } = made;
  const garage = made.lines.find(l => l.feed)?.id ?? '';
  const low = levelOf(HOUSE_LOW);
  const top = levelOf(HOUSE_TOP);
  let site = { levels: [low, top] };
  site = putPanel(site, 0, '', ...spotOf(HOUSE_LOW, 7000, 4720));
  site = putPanel(site, 0, garage, ...spotOf(HOUSE_LOW, 8900, 4600));
  site = setRiser(setRiser(site, 0, ...spotOf(HOUSE_LOW, 5600, 6440)), 1, ...spotOf(HOUSE_TOP, 5600, 6440));
  const { plan, lines } = drawn(site.levels, made.lines);
  const net = cfg();
  const plain = { ...net, vr: 'off' as const };
  const sentLines = lines.filter(l => l.id !== ev.id).map(l => (l.id === pump.id ? { ...l, len: 25 } : l));
  const was = calcAll(sentLines, net);
  const a = calcAll(lines, net);
  const rows = new Map(allCalcs(a).flatMap(c => c.rows.map(x => [x.l.id, { x, mates: x.r.uzo === null ? 1 : c.uzos[x.r.uzo]?.groups.length ?? 1 }] as const)));
  const full = lines.map((l, k): Line => {
    const r = rows.get(l.id);
    if (!r || l.id === ev.id) return l;
    const meas = measured(r.x, k, r.mates, Number(net.zs));
    return { ...l, meas: l.id === slow.id ? { ...meas, zs: Math.round(230 / r.x.r.ik * 180) / 100 } : meas };
  });
  const walk = Object.fromEntries(walkPoints(full).map(x => [x.key, x.name === 'Телевизор' && x.zone === '2 этаж' ? { s: 'move' as const, note: 'к окну, высота 1,1 м' } : { s: 'ok' as const }]));
  const task = (text: string, who: string, due: number, kind?: 'build' | 'walk' | 'meas' | 'check') => ({ id: nid(), text, who, due: dayAt(now, due), ...(kind ? { kind } : {}) });
  const tasks = [
    task('Собрать главный щиток', CREW.ivan, -9, 'build'),
    task('Черновой обход с заказчиком', CREW.ivan, -16, 'walk'),
    task('Замерить петлю и изоляцию', CREW.olga, -2, 'meas'),
    task('Перемерить розетки на террасе после ремонта коробки', CREW.olga, 1, 'meas'),
    task('Передать схему и протокол заказчику', CREW.ivan, 3, 'check')
  ];
  const base = {
    id: nid(),
    name: HOUSE_NAME,
    address: 'Минский р-н, д. Примерная, ул. Учебная, 14',
    client: 'Примеров Пётр Петрович',
    author: 'ИП Образцов О. О.',
    created: at(-45),
    updated: now - 3_600_000,
    sample: true,
    demo: 'house' as const,
    market: { ref: true as const, region: 'town' as const },
    cfg: net,
    stage: 3,
    opt: [workOpt('weak'), workOpt('weakCable'), workOpt('floor')],
    floor: [{ id: nid(), name: 'Ванная', use: 'bath' as const, sys: 'mat' as const, area: 4.5, wpm: 150, app: 'Тёплый пол в ванной' }],
    weak: {
      ont: true,
      pts: [
        { id: nid(), room: 'Гостиная', kind: 'lan' as const, n: 2, len: 16 },
        { id: nid(), room: 'Кабинет', kind: 'lan' as const, n: 2, len: 14 },
        { id: nid(), room: 'Спальня', kind: 'tv' as const, n: 1, len: 22 },
        { id: nid(), room: 'Двор', kind: 'cam' as const, n: 2, len: 30 },
        { id: nid(), room: 'Калитка', kind: 'door' as const, n: 1, len: 35 }
      ]
    }
  };
  const offer = normProject({ ...base, lines: sentLines }, true) as Project;
  const sent = snapshot(allRows(was), at(-35), moneyOf({ ...offer, cfg: plain }), { c: was.c });
  const agreed: Deal = { tier: 'safe', drop: [workOpt('weak'), workOpt('weakCable')], total: 0, at: at(-33), added: ['vr'] };
  const deal: Deal = { ...agreed, total: moneyOf({ ...offer, deal: agreed }) };
  const built = normProject({ ...base, lines: full, plan, sent, deal }, true) as Project;
  const extra = { id: nid(), name: 'Перенос телевизионной розетки в спальне', qty: 1, unit: 'шт', price: 35 };
  const changed = { ...built, extras: [extra] };
  const sum = moneyOf(changed);
  const order = { ...makeOrder(changed, allRows(a), sum, at(-14), { c: a.c }), signs: { client: CLIENT_SIGN, at: at(-13) } };
  const after: Project = { ...built, orders: [order], sent: { ...snapshot(allRows(a), at(-14), sum), cfg: factsOf(a.c) }, extras: [{ id: nid(), name: 'Светильник на крыльце', qty: 1, unit: 'шт', price: 60 }] };
  return normProject({
    ...after,
    pay: paidBy(after, moneyOf(after), [
      { name: 'Аванс', share: 30, due: dayAt(now, -32), got: { at: dayAt(now, -32), note: 'на карту' } },
      { name: 'После черновых работ', share: 40, due: dayAt(now, -13), got: { at: dayAt(now, -12), note: 'наличными' } },
      { name: 'После сдачи', share: 30, due: dayAt(now, 3) }
    ]),
    checks: { marks: true, terminals: true, pe: true, ins: true, rcdtest: true, rcdtime: true, leak: true, phases: true },
    proto: { date: dayAt(now, -2), device: 'Sonel MPI-540, зав. № 000000', by: 'Образцов О. О.' },
    acts: { start: dayAt(now, -28), end: dayAt(now, -2), warranty: 24, recheck: 3 },
    signs: { master: MASTER_SIGN, at: at(-2) },
    call: {
      sym: 'rcd',
      date: dayAt(now, -1),
      lines: Object.fromEntries(lines.filter(l => l.zone === 'Улица').map(l => [l.id, l.id === slow.id ? { m: 'trip' as const, ins: '0.3', leak: '12' } : { m: 'hold' as const }])),
      causes: ['wet'],
      done: 'После дождя вода в коробке на террасе. Линия отключена до замены коробки.'
    },
    grid: { res: 'Учебный РЭС', tuNo: '00-0/000', tuDate: dayAt(now, -70), tuKw: '28', cat: 'III', done: { ask: true, proj: true, bal: true } },
    walk: { pts: walk, adds: ['Розетка у входной двери'], checks: { tags: true, ins: true, photos: true }, signs: { client: CLIENT_SIGN, at: at(-16) } },
    visits: [
      { id: nid(), kind: 'measure', day: dayAt(now, -44), time: '10:00', done: true },
      { id: nid(), kind: 'rough', day: dayAt(now, -28), time: '09:00', done: true },
      { id: nid(), kind: 'panel', day: dayAt(now, -9), time: '09:30', done: true },
      { id: nid(), kind: 'own', name: 'Проверить коробку на террасе', line: slow.id, day: dayAt(now, -1), time: '16:00', note: 'Петля выше расчётной' },
      { id: nid(), kind: 'own', name: 'Снять показания счётчика', zone: 'Котельная', day: dayAt(now, 0), time: '18:00', repeat: 'month' },
      { id: nid(), kind: 'handover', day: dayAt(now, 3), time: '11:00', note: 'Взять схему, протокол и акт' }
    ],
    team: {
      who: [CREW.ivan, CREW.olga],
      names: { [CREW.ivan]: 'Иван Учебный', [CREW.olga]: 'Ольга Учебная' },
      note: 'Ключ у соседа, въезд с улицы Учебной',
      tasks,
      says: [
        { id: nid(), by: CREW.ivan, at: at(-10), text: 'Какой высоты ставить подщиток в гараже?', re: '1,5 м от пола до середины' },
        { id: nid(), by: CREW.olga, at: at(-1), text: 'На террасе петля 1,8 Ом. Перетянуть контакты и перемерить?' }
      ],
      marks: Object.fromEntries(tasks.slice(0, 3).map((t, k) => ['task:' + t.id, { v: 'done', at: at([-9, -16, -2][k]), by: t.who }]))
    },
    log: [{ id: nid(), date: dayAt(now, -20), text: 'Подключён ввод СИП от опоры' }],
    show3d: true
  }, true) as Project;
}
