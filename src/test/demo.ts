import type { Cfg, Content, Line, Meas, Project, Row } from '../core/types';
import { ALT, defaultCfg, roomLine } from '../core/templates';
import { calcAll } from '../core/calc';
import { generalSockets } from '../core/gensock';
import { snapshot } from '../core/sent';
import { workOpt } from '../core/deal';
import type { Deal } from '../core/deal';
import { buildSpec } from '../core/spec';
import { priceBook } from '../core/refprices';
import { projectTotals } from '../core/totals';
import { nid } from '../core/ids';
import { newProject, normProject } from '../core/project';
import { ZS_RURAL } from '../core/house';

export const SAMPLE_NAME = 'Пример: двухкомнатная квартира';
export const HOUSE_SAMPLE_NAME = 'Пример: частный дом';

export function sample(): Content {
  return {
    sample: true,
    cfg: { ...defaultCfg(), ko: 0.4, alloc: 12 },
    lines: [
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
    ]
  };
}

export const sampleProject = (): Project => newProject(sample(), SAMPLE_NAME);

const DAY = 86_400_000;

const houseCfg = (): Cfg => ({
  ...defaultCfg(),
  supply: 3,
  ko: 0.45,
  alloc: 25,
  zs: ZS_RURAL,
  obj: 'house',
  sip: 28,
  rz: 14,
  spd: 'on',
  vr: 'on',
  uzoSet: { Ванная: { rt: 'A', brand: 'ABB' } }
});

const note = (t: string, at: number, done = false) => ({ id: nid(), t, at, ...(done ? { done: true } : {}) });

function houseLines(now: number): { lines: Line[]; ev: Line; pump: Line } {
  const pump = roomLine('Насос скважины', 'power', 32, 'Улица', [['Насос скважины', 1100, 1]], { phase: 'L1', out: true, have: ['cab'], notes: [note('Кабель до скважины остался от прежней проводки: изоляцию проверили мегаомметром, оставили', now - 12 * DAY, true)] });
  const ev = roomLine('Зарядка электромобиля', 'power', 14, 'Гараж', [['Зарядная станция электромобиля 11 кВт', 11000, 1]], { phase: '3', prot: 'rcbo', prio: 's', dev: { curve: 'C', In: 20, rt: 'A' }, notes: [note('Заказчик купил электромобиль во время монтажа. Станцию ставит поставщик, замеры после её подключения', now - 6 * DAY)] });
  const lines: Line[] = [
    roomLine('Свет: комнаты', 'light', 32, 'Комнаты', [['Люстра в гостиной', 60, 1], ['Люстры в спальнях', 45, 2], ['Точечные светильники в коридоре', 7, 10], ['Бра у кровати', 10, 2]], { phase: 'L1' }),
    roomLine('Розетки: гостиная', 'socket', 22, 'Комнаты', [['Телевизор', 150, 1], ['Саундбар', 60, 1], ['Роутер', 15, 1], ['Пылесос', 1600, 1]], { phase: 'L1', sockets: 8, notes: [note('Две розетки за телевизором на высоте 1,1 м', now - 20 * DAY, true)] }),
    roomLine('Розетки: спальни', 'socket', 30, 'Комнаты', [['Утюг', 2200, 1], ['Телевизор', 100, 1], ['Зарядки телефонов', 20, 4]], { phase: 'L1', sockets: 10 }),
    roomLine('Кондиционер', 'power', 14, 'Комнаты', [['Кондиционер в гостиной', 1000, 1]], { phase: 'L1', prot: 'rcbo' }),
    roomLine('Свет: кухня', 'light', 10, 'Кухня', [['Светильник на кухне', 36, 2], ['LED-лента над столешницей', 9.6, 1, { m: 4 }]], { phase: 'L2' }),
    roomLine('Розетки: кухня', 'socket', 10, 'Кухня', [['Чайник', 2200, 1, ALT], ['Кофемашина', 1450, 1, ALT], ['Тостер', 850, 1, ALT], ['Вытяжка', 150, 1]], { phase: 'L2', sockets: 5 }),
    roomLine('Холодильник и СВЧ', 'socket', 9, 'Кухня', [['Микроволновая печь', 1250, 1], ['Холодильник', 150, 1]], { phase: 'L2', sockets: 3 }),
    roomLine('Варочная панель', 'power', 9, 'Кухня', [['Индукционная варочная панель', 7200, 1]], { phase: '3', prot: 'rcbo', prio: 'p', dev: { icu: 6, rt: 'A', brand: 'ABB' } }),
    roomLine('Духовой шкаф', 'power', 10, 'Кухня', [['Духовой шкаф', 3000, 1]], { phase: 'L2' }),
    roomLine('Посудомоечная машина', 'power', 11, 'Кухня', [['Посудомоечная машина', 1900, 1]], { phase: 'L2' }),
    roomLine('Стиральная машина', 'power', 12, 'Ванная', [['Стиральная машина', 2200, 1]], { phase: 'L3', wet: true }),
    roomLine('Розетки в ванной', 'socket', 12, 'Ванная', [['Фен', 1800, 1]], { phase: 'L3', wet: true, sockets: 2 }),
    roomLine('Водонагреватель', 'power', 13, 'Ванная', [['Водонагреватель 100 л', 2000, 1]], { phase: 'L3', wet: true }),
    roomLine('Тёплый пол: ванная', 'power', 12, 'Ванная', [['Тёплый пол в ванной', 675, 1]], { phase: 'L3', wet: true }),
    roomLine('Электрокотёл', 'power', 6, 'Котельная', [['Электрокотёл 9 кВт', 9000, 1]], { phase: '3', prio: 's' }),
    { ...generalSockets('Гараж'), phase: 'L3', len: 18 },
    ev,
    pump,
    roomLine('Свет: двор', 'light', 45, 'Улица', [['Прожектор с датчиком движения', 50, 2], ['Светильники у дорожки', 10, 6]], { phase: 'L1', out: true }),
    roomLine('Розетки: терраса и двор', 'socket', 25, 'Улица', [['Газонокосилка', 1600, 1, ALT], ['Мойка высокого давления', 1800, 1, ALT]], { phase: 'L1', out: true, sockets: 3 }),
    roomLine('Привод ворот', 'power', 30, 'Улица', [['Привод откатных ворот', 450, 1]], { phase: 'L1', out: true })
  ];
  return { lines, ev, pump };
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

function measOf(x: Row, k: number, share: number): Meas {
  const zs = x.r.ik > 0 ? r2(230 / x.r.ik * (0.92 + (k % 4) * 0.03)) : 0.6;
  const lim = x.r.ma / 3;
  return { zs, ins: 180 + (k * 37) % 320, leak: r2(lim * share * (0.5 + (k % 3) * 0.1)), rcd: 16 + (k * 5) % 14 };
}

const day = (now: number, n: number): string => new Date(now - n * DAY).toISOString().slice(0, 10);

function sumOf(p: Project): number {
  const a = calcAll(p.lines, p.cfg, p);
  const b = priceBook(buildSpec(a).map(i => i.name), {}, {}, p.market, p.address);
  return projectTotals(a, p, b.prices, b.labor).total;
}

export function houseSample(now = Date.now()): Project {
  const cfg = houseCfg();
  const { lines, ev, pump } = houseLines(now);
  const sentLines = lines.filter(l => l.id !== ev.id).map(l => (l.id === pump.id ? { ...l, len: 25 } : l));
  const was = calcAll(sentLines, cfg);
  const a = calcAll(lines, cfg);
  const share = (x: Row): number => (x.r.uzo === null ? 1 : 1 / Math.max(1, a.uzos[x.r.uzo]?.groups.length ?? 1));
  const measured = lines.map((l, k) => (l.id === ev.id ? l : { ...l, meas: measOf(a.rows[k], k, share(a.rows[k])) }));
  const body = {
    name: HOUSE_SAMPLE_NAME,
    address: 'Минский р-н, аг. Лесной, ул. Садовая, 14',
    client: 'Ковалёв А. С.',
    author: 'ИП Новик Д. В.',
    created: now - 40 * DAY,
    updated: now,
    sample: true,
    market: { ref: true },
    cfg,
    stage: 3,
    opt: [workOpt('weak'), workOpt('weakCable'), workOpt('floor')],
    work: { switch: 16 },
    checks: { marks: true, terminals: true, pe: true, zs: true, ins: true, rcdtest: true, rcdtime: true, leak: true, phases: true },
    proto: { date: day(now, 2), device: 'Sonel MPI-540, зав. № 418237, поверка до 03.2027', by: 'Новик Д. В.' },
    acts: { start: day(now, 24), end: day(now, 3), warranty: 24, recheck: 3 },
    grid: { res: 'Минский РЭС', tuNo: '15-2/318', tuDate: day(now, 60), tuKw: '25', done: { ask: true, proj: true, bal: true } },
    floor: [{ id: nid(), name: 'Ванная', use: 'bath', sys: 'mat', area: 4.5, wpm: 150 }],
    weak: {
      ont: true,
      pts: [
        { id: nid(), room: 'Гостиная', kind: 'lan', n: 2, len: 16 },
        { id: nid(), room: 'Спальня', kind: 'lan', n: 1, len: 22 },
        { id: nid(), room: 'Гостиная', kind: 'tv', n: 1, len: 16 },
        { id: nid(), room: 'Двор', kind: 'cam', n: 2, len: 30 },
        { id: nid(), room: 'Калитка', kind: 'door', n: 1, len: 35 }
      ]
    },
    old: {
      metal: 'al',
      sec: 2.5,
      pe: 'no',
      net: 'tnc',
      panel: 'fuse',
      ins: '0.4',
      age: '45',
      signs: ['heat', 'twist'],
      obs: [
        { id: nid(), where: 'Ввод на фасаде', text: 'Алюминиевый ввод без трубы, изоляция потрескалась', lvl: 'now' },
        { id: nid(), where: 'Кухня', text: 'Скрутка меди с алюминием в распаечной коробке без клеммы', lvl: 'fix' },
        { id: nid(), where: 'Ванная', text: 'Розетка без заземляющего контакта рядом с ванной', lvl: 'fix' },
        { id: nid(), where: 'Щиток', text: 'Пробки вместо автоматов, УЗО нет', lvl: 'adv' },
        { id: nid(), where: 'Чердак', text: 'Провод по деревянным балкам без трубы: осмотреть по всей длине', lvl: 'check' }
      ]
    }
  };
  const offer = normProject({ ...body, lines: sentLines }, true) as Project;
  const sentSum = sumOf(offer);
  const sent = snapshot(was.rows, now - 30 * DAY, sentSum, { c: was.c, work: { switch: 16 } });
  const agreed: Deal = { tier: 'safe', drop: [workOpt('weak'), workOpt('weakCable')], total: 0, at: now - 28 * DAY, added: [] };
  const deal: Deal = { ...agreed, total: sumOf({ ...offer, deal: agreed }) };
  return normProject({ ...body, lines: measured, sent, deal }, true) as Project;
}
