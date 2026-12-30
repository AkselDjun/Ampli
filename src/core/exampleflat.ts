import type { Cfg, Line, Project, Room } from './types';
import type { PriceAsk } from './asks';
import { ASK_DAYS } from './asks';
import { workOpt } from './deal';
import { ALT, defaultCfg, roomLine } from './templates';
import { calcAll } from './calc';
import { snapshot } from './sent';
import { allRows } from './boards';
import { buildSpec } from './spec';
import { refPrice } from './refprices';
import { askItems } from './priceask';
import { putPanel, setRiser } from './planedit';
import { FLAT, levelOf, spotOf } from './exampleplan';
import { DAY, TEACH, dayAt, drawn, moneyOf, note, paidBy } from './examplekit';
import { round2 } from './format';
import { normProject } from './project';
import { nid } from './ids';

export const FLAT_NAME = 'Пример: трёхкомнатная квартира с нуля';
export const WALL_PHOTO = 'example-wall';
export const OLD_PHOTO = 'example-old';

const cfg = (): Cfg => ({ ...defaultCfg(), ko: 0.4, alloc: 14, zs: 0.6, walls: 'concrete' });

function flatLines(now: number): { lines: Line[]; oven: Line; kitchen: Line } {
  const at = (days: number): number => now + days * DAY;
  const oven = roomLine('Духовой шкаф', 'power', 9, 'Кухня', [['Духовой шкаф', 3400, 1]], { dev: { In: 10 }, notes: [note(TEACH + ' Автомат 10 А вписан вручную и меньше тока духового шкафа. Верните «Авто» в карточке группы', at(-5))] });
  const kitchen = roomLine('Розетки: кухня', 'socket', 8, 'Кухня', [['Чайник', 2200, 1, ALT], ['Тостер', 850, 1, ALT], ['Вытяжка', 150, 1]], { sockets: 5 });
  return {
    oven,
    kitchen,
    lines: [
      roomLine('Свет: спальня, детская, гостиная', 'light', 20, 'Комнаты', [['Люстра в спальне', 45, 1], ['Люстра в детской', 45, 1], ['Люстра в гостиной', 60, 1]]),
      roomLine('Свет: коридор, прихожая, гардеробная', 'light', 14, 'Комнаты', [['Точечные светильники в коридоре', 7, 6], ['Светильник в прихожей', 24, 1], ['Светильник в гардеробной', 12, 1], ['Светильник на балконе', 12, 1]]),
      roomLine('Розетки: гостиная', 'socket', 15, 'Комнаты', [['Телевизор', 150, 1], ['Игровая приставка', 200, 1], ['Роутер', 15, 1], ['Пылесос', 1600, 1]], { sockets: 8, notes: [note('Уточнить у заказчика высоту розеток за телевизором', at(-5))] }),
      roomLine('Розетки: спальня, детская', 'socket', 18, 'Комнаты', [['Компьютер', 450, 1], ['Утюг', 2200, 1], ['Зарядки телефонов', 20, 3]], { sockets: 9 }),
      roomLine('Розетки: коридор, прихожая, балкон', 'socket', 14, 'Комнаты', [['Сушилка для обуви', 30, 1], ['Обогреватель на балконе', 1000, 1]], { sockets: 4 }),
      roomLine('Кондиционер: гостиная', 'power', 13, 'Комнаты', [['Кондиционер в гостиной', 900, 1]], { prot: 'rcbo' }),
      roomLine('Свет: кухня', 'light', 9, 'Кухня', [['Светильник над столом', 36, 1], ['LED-лента над столешницей', 9.6, 1, { m: 3 }]]),
      kitchen,
      roomLine('Холодильник и СВЧ', 'socket', 7, 'Кухня', [['Микроволновая печь', 1250, 1], ['Холодильник', 150, 1]], { sockets: 2 }),
      roomLine('Варочная панель', 'power', 8, 'Кухня', [['Индукционная варочная панель', 7200, 1]], { prot: 'rcbo', dev: { rt: 'A' } }),
      oven,
      roomLine('Посудомоечная машина', 'power', 8, 'Кухня', [['Посудомоечная машина', 1900, 1]]),
      roomLine('Свет: ванная и туалет', 'light', 9, 'Комнаты', [['Светильник в ванной', 12, 2], ['Светильник в туалете', 12, 1], ['Вытяжной вентилятор', 20, 2]]),
      roomLine('Розетки: ванная', 'socket', 8, 'Ванная', [['Фен', 1800, 1]], { sockets: 1, notes: [note(TEACH + ' Группа в ванной не отмечена как мокрая, поэтому УЗО подобрано на 30 мА вместо 10 мА', at(-5))] }),
      roomLine('Стиральная машина', 'power', 9, 'Ванная', [['Стиральная машина', 2200, 1]], { wet: true }),
      roomLine('Тёплый пол: ванная', 'power', 9, 'Ванная', [['Тёплый пол в ванной', 375, 1]], { wet: true }),
      { ...roomLine('Розетки для кондиционеров в комнатах', 'socket', 15, 'Комнаты', [['Кондиционер в спальне', 700, 1]], { sockets: 1 }), lenTyp: true }
    ]
  };
}

const room = (name: string, apps: [string, number, number, 'l' | 's' | 'p'][], kitchen = false): Room => ({
  id: nid(), name, ...(kitchen ? { kitchen } : {}), apps: apps.map(([n, w, k, tag]) => ({ id: nid(), name: n, w, n: k, tag }))
});

const rooms = (): Room[] => [
  room('Кухня', [['Светильник', 36, 1, 'l'], ['Чайник', 2200, 1, 's'], ['Холодильник', 150, 1, 's'], ['Варочная панель', 7200, 1, 'p'], ['Духовой шкаф', 3400, 1, 'p']], true),
  room('Гостиная', [['Люстра', 60, 1, 'l'], ['Телевизор', 150, 1, 's'], ['Кондиционер', 900, 1, 'p']]),
  room('Ванная', [['Светильник', 12, 2, 'l'], ['Фен', 1800, 1, 's'], ['Стиральная машина', 2200, 1, 'p']])
];

function asksOf(p: Project, now: number): PriceAsk[] {
  const at = (days: number): number => now + days * DAY;
  const items = askItems(buildSpec(calcAll(p.lines, p.cfg, p)));
  const ask = (n: number, shop: string, sent: number, quote?: PriceAsk['quote']): PriceAsk => ({
    id: ('examplezakaz' + n).padEnd(22, '0'), key: ('exampleklyuch' + n).padEnd(22, '0'), shop, note: 'Нужны цены и сроки. Доставка на объект.', at: at(sent), till: at(sent + ASK_DAYS), mark: 'example', ...(quote ? { got: quote.at, quote } : {})
  });
  const priced = (k: number, skip: number, order: number) => items.flatMap((x, i) => {
    const ref = refPrice(x.name);
    if (!ref || i % skip === skip - 1) return [];
    return [{ name: x.name, price: round2(ref * (k + (i % 5) * 0.02)), stock: i % order === order - 1 ? 'order' as const : 'have' as const, ...(i % order === order - 1 ? { note: 'Привезём за 5 дней' } : {}) }];
  });
  return [
    ask(1, 'Учебный магазин «Фаза»', -3, { at: at(-2), who: 'Менеджер Анна', note: 'Доставка бесплатно от 500 BYN', lines: priced(0.94, 9, 7) }),
    ask(2, 'Учебный магазин «Контакт»', -3, { at: at(-1), who: 'Менеджер Виктор', note: 'Цены действуют неделю', lines: priced(0.9, 6, 4) }),
    ask(3, 'Учебный склад «Кабель»', -1)
  ];
}

export function flatExample(now = Date.now()): Project {
  const at = (days: number): number => now + days * DAY;
  const made = flatLines(now);
  let site = { levels: [levelOf(FLAT)] };
  site = putPanel(site, 0, '', ...spotOf(FLAT, 9780, 5600));
  site = setRiser(site, 0, ...spotOf(FLAT, 5200, 7600));
  const { plan, lines } = drawn(site.levels, made.lines, { way: 'wall' });
  const net = cfg();
  const base = normProject({
    id: nid(),
    name: FLAT_NAME,
    address: 'г. Минск, ул. Образцовая, 10, кв. 25',
    client: 'Примерова Анна Сергеевна',
    author: 'ИП Образцов О. О.',
    created: at(-9),
    updated: now,
    sample: true,
    demo: 'flat',
    market: { ref: true, region: 'minsk' },
    cfg: net,
    lines,
    plan,
    rooms: rooms(),
    stage: 1,
    opt: [workOpt('weak'), workOpt('weakCable')],
    floor: [{ id: nid(), name: 'Ванная', use: 'bath', sys: 'mat', area: 2.5, wpm: 150, app: 'Тёплый пол в ванной' }],
    weak: { ont: true, pts: [{ id: nid(), room: 'Гостиная', kind: 'lan', n: 2, len: 12 }, { id: nid(), room: 'Детская', kind: 'lan', n: 1, len: 15 }, { id: nid(), room: 'Прихожая', kind: 'door', n: 1, len: 4 }] },
    old: {
      metal: 'al', sec: 2.5, pe: 'no', net: 'tnc', panel: 'old', ins: '0.4', age: '42', signs: ['heat', 'twist'],
      obs: [
        { id: nid(), where: 'Кухня', text: TEACH + ' Оплавлена розетка электроплиты, линия отключена', lvl: 'now' },
        { id: nid(), where: 'Коридор', text: 'Скрутка меди с алюминием в коробке без клеммы', lvl: 'fix' },
        { id: nid(), where: 'Щиток', text: 'Нет маркировки групп', lvl: 'adv' },
        { id: nid(), where: 'Детская', text: 'Трасса скрытой проводки неизвестна', lvl: 'check' }
      ]
    },
    photos: [
      { id: WALL_PHOTO, tag: 'wall', line: made.kitchen.id, note: 'Кухня, стена с рабочей зоной. Учебный рисунок', at: at(-8), traces: [{ pts: [333, 40, 620, 40, 620, 492], note: 'Розетки над столешницей' }, { pts: [620, 40, 880, 40, 880, 780], note: 'Духовой шкаф' }], ref: { pts: [60, 75, 310, 75, 310, 950, 60, 950], w: 900, h: 2100, up: 0 } },
      { id: OLD_PHOTO, tag: 'old', line: made.oven.id, note: 'Старая розетка электроплиты. Учебный рисунок', at: at(-8) }
    ],
    visits: [
      { id: nid(), kind: 'measure', day: dayAt(now, -8), time: '18:00', done: true },
      { id: nid(), kind: 'own', name: 'Закупка материалов', day: dayAt(now, 1), time: '10:00', note: 'Забрать кабель и щит' },
      { id: nid(), kind: 'rough', day: dayAt(now, 5), time: '09:00' }
    ]
  }, true) as Project;
  const sum = moneyOf(base);
  const a = calcAll(base.lines, base.cfg, base);
  const p: Project = { ...base, sent: snapshot(allRows(a), at(-4), sum, { c: a.c }), asks: asksOf(base, now) };
  return normProject({
    ...p,
    pay: paidBy(p, sum, [
      { name: 'Аванс', share: 30, due: dayAt(now, 3) },
      { name: 'После черновых работ', share: 40, due: dayAt(now, 19) },
      { name: 'После сдачи', share: 30, due: dayAt(now, 40) }
    ])
  }, true) as Project;
}
