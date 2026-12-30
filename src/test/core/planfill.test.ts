import { describe, expect, it } from 'vitest';
import { canFill, fillPlan, fitScore } from '../../core/planfill';
import type { PlanLevel, PlanPoint, SitePlan } from '../../core/planpoints';
import { PLAN_POINTS } from '../../core/planpoints';
import type { Rect } from '../../core/roomplan';
import { insideRoom, rectAt } from '../../core/roomplan';
import { roomLine, tplLines } from '../../core/templates';
import type { Line } from '../../core/types';
import { sample } from '../demo';

const room = (id: string, name: string, box: Rect) => ({ id, name, at: rectAt(box) });
const door = (id: string, x: number, y: number, v = false, w = 80) => ({ id, k: 'door' as const, x, y, w, ...(v ? { v: true as const } : {}) });

const flat = (more: Partial<PlanLevel> = {}): PlanLevel => ({
  id: 'a', name: 'Квартира', ratio: 0.7, cal: [0, 0, 1000, 0, 10000], ceil: 2700, panels: [], pts: [], boxes: [],
  rooms: [
    room('k', 'Кухня', [10, 10, 360, 340]),
    room('b', 'Спальня', [372, 10, 760, 340]),
    room('h', 'Прихожая', [10, 352, 560, 480]),
    room('w', 'Ванная', [572, 352, 760, 560])
  ],
  gaps: [door('1', 300, 346), door('2', 440, 346), door('3', 566, 420, true), door('4', 100, 480), { id: '5', k: 'win', x: 560, y: 10, w: 150 }],
  ...more
});

const run = (lines: Line[], more: Partial<PlanLevel> = {}) => {
  const lv = flat(more);
  const plan: SitePlan = { levels: [lv] };
  const f = fillPlan(plan, 0, lines);
  const pts = f.plan.levels[0].pts;
  const at = (id: string, k?: PlanPoint['k']) => pts.filter(p => (!k || p.k === k) && insideRoom(lv.rooms?.find(r => r.id === id)?.at ?? [], p.x, p.y));
  return { f, pts, at, plan };
};

describe('точки по виду комнаты', () => {
  it('ставит в каждую комнату свет и выключатель, свет ровно в середине', () => {
    const { at, pts } = run(sample().lines);
    expect(at('b', 'l')).toMatchObject([{ x: 566, y: 175 }]);
    expect(pts.filter(p => p.k === 'w')).toHaveLength(4);
    expect(at('h', 'l')).toHaveLength(2);
  });

  it('выключатель ванной стоит в прихожей рядом с её дверью, остальные внутри комнат', () => {
    const { at } = run(sample().lines);
    expect(at('w', 'w')).toHaveLength(0);
    expect(at('b', 'w')).toHaveLength(1);
    expect(at('h', 'w').some(p => p.x > 550 && Math.abs(p.y - 420) < 70)).toBe(true);
  });

  it('розетки спальни не попадают на дверь, окно, углы и друг на друга', () => {
    const s = run(sample().lines).at('b', 's');
    expect(s.length).toBeGreaterThanOrEqual(3);
    for (const p of s) {
      expect(p.n).toBe(2);
      if (p.y > 330) expect(Math.abs(p.x - 440)).toBeGreaterThanOrEqual(55);
      if (p.y < 20) expect(Math.abs(p.x - 560)).toBeGreaterThanOrEqual(90);
      expect(s.filter(q => Math.hypot(q.x - p.x, q.y - p.y) < 25)).toHaveLength(1);
    }
  });

  it('на кухне приборы стоят в ряд у самой длинной свободной стены, рабочие розетки на 110 см', () => {
    const lines = sample().lines;
    const { at } = run(lines);
    const names = at('k').map(p => p.t).filter(Boolean);
    expect(names).toEqual(expect.arrayContaining(['Индукционная варочная панель', 'Духовой шкаф', 'Посудомоечная машина', 'Холодильник', 'Вытяжка']));
    const work = at('k', 's').filter(p => !p.t);
    expect(work.map(p => p.h)).toEqual([1100, 1100]);
    expect(work.reduce((n, p) => n + (p.n ?? 1), 0)).toBe(4);
    const row = at('k').filter(p => p.k === 's' || p.k === 'o');
    expect(new Set(row.map(p => p.x)).size === 1 || new Set(row.map(p => p.y)).size === 1).toBe(true);
  });

  it('в ванной одна розетка, приборы своих групп и просьба проверить место', () => {
    const { at, f } = run(sample().lines);
    expect(at('w', 's')).toHaveLength(1);
    expect(at('w', 'o').map(p => p.t)).toEqual(expect.arrayContaining(['Стиральная машина', 'Водонагреватель 80 л']));
    expect(f.wet).toEqual(['Ванная']);
  });

  it('каждая точка принадлежит группе проекта, все шаблоны квартир расставляются', () => {
    for (const key of ['k1', 'k2', 'k3'] as const) {
      const lines = tplLines(key, true);
      const { f, pts } = run(lines);
      expect(f.n).toBeGreaterThan(12);
      expect(pts.every(p => lines.some(l => l.id === p.line))).toBe(true);
      expect(new Set(pts.map(p => p.id)).size).toBe(pts.length);
    }
  });

  it('второе нажатие ничего не добавляет, а поставленное вручную не двигается', () => {
    const lines = sample().lines;
    const first = run(lines);
    const again = fillPlan(first.f.plan, 0, lines);
    expect(again.n).toBe(0);
    expect(again.plan).toBe(first.f.plan);
    const own: PlanPoint = { id: 'own', k: 's', line: lines[3].id, x: 400, y: 100 };
    const mixed = run(lines, { pts: [own] });
    expect(mixed.pts[0]).toEqual(own);
    expect(mixed.at('b', 's')).toEqual([own]);
    expect(mixed.at('b', 'l')).toHaveLength(1);
  });

  it('новую комнату рядом с готовой заполняет полностью', () => {
    const lines = sample().lines;
    const lv = flat();
    const first = fillPlan({ levels: [{ ...lv, rooms: lv.rooms?.filter(r => r.id !== 'b') }] }, 0, lines);
    const next = fillPlan({ levels: [{ ...first.plan.levels[0], rooms: lv.rooms }] }, 0, lines);
    const added = next.plan.levels[0].pts.slice(first.n).map(p => p.k);
    expect(added).toEqual(expect.arrayContaining(['l', 'w', 's']));
  });

  it('называет, чего не хватило: группу, дверь, название', () => {
    const { f } = run([roomLine('Свет', 'light', 9, 'Комнаты', [['Люстра', 60, 1]])], {
      rooms: [room('b', 'Спальня', [10, 10, 400, 340]), room('x', 'Помещение 2', [412, 10, 760, 340])], gaps: []
    });
    expect(f.miss).toEqual([{ room: 'Помещение 2', what: 'name' }, { room: 'Спальня', what: 'door' }, { room: 'Спальня', what: 'socket' }]);
    expect(run([]).f.miss.filter(m => m.what === 'light')).toHaveLength(4);
  });

  it('без масштаба и без комнат план не меняется', () => {
    const lines = sample().lines;
    for (const more of [{ cal: undefined }, { rooms: undefined }]) {
      const { f, plan } = run(lines, more);
      expect(f).toMatchObject({ n: 0, rooms: 0, full: false });
      expect(f.plan).toBe(plan);
      expect(canFill(flat(more))).toBe(false);
    }
    expect(canFill(flat())).toBe(true);
  });

  it('не выходит за предел точек на этаж и говорит об этом', () => {
    const lines = sample().lines;
    const pts = Array.from({ length: PLAN_POINTS - 2 }, (_x, i): PlanPoint => ({ id: 'p' + i, k: 'o', line: lines[i % 4].id, x: 900, y: 650 }));
    const { f } = run(lines, { pts });
    expect(f.plan.levels[0].pts).toHaveLength(PLAN_POINTS);
    expect(f.full).toBe(true);
  });

  it('берёт число розеток из группы, если она питает одну комнату', () => {
    const lines = [roomLine('Свет', 'light', 9, '', [['Люстра', 60, 1]]), roomLine('Розетки: спальня', 'socket', 9, 'Комнаты', [['Лампа', 60, 1]], { sockets: 7 })];
    const s = run(lines).at('b', 's');
    expect(s.map(p => p.n ?? 1)).toEqual([2, 2, 2, 1]);
  });
});

describe('количество точек сходится с группами', () => {
  const lamps = (lines: Line[], more: Partial<PlanLevel> = {}) => {
    const { pts } = run(lines, more);
    return lines.map(l => pts.filter(p => p.line === l.id && p.k === 'l').reduce((n, p) => n + (p.n ?? 1), 0));
  };
  const posts = (pts: PlanPoint[], l: Line) => pts.filter(p => p.line === l.id && p.k === 's').reduce((n, p) => n + (p.n ?? 1), 0);

  it('светильников столько, сколько в группе, а не по одному на комнату', () => {
    const light = roomLine('Освещение', 'light', 9, '', [['Точечные светильники', 7, 12], ['Светильник на кухне', 36, 1], ['Люстры в спальнях', 60, 2]]);
    expect(lamps([light])).toEqual([15]);
    const { at } = run([light]);
    expect(at('k', 'l').reduce((n, p) => n + (p.n ?? 1), 0)).toBeGreaterThanOrEqual(1);
    expect(at('b', 'l').reduce((n, p) => n + (p.n ?? 1), 0)).toBeGreaterThanOrEqual(2);
    const boxes: Rect[] = [[10, 10, 360, 340], [10, 352, 560, 480], [572, 352, 760, 560], [372, 10, 760, 340], [10, 490, 560, 690], [772, 10, 990, 340]];
    for (const [key, more] of [['k1', ['Комната']], ['k2', ['Спальня', 'Гостиная', 'Лоджия']], ['k3', ['Спальня', 'Гостиная', 'Детская']]] as const) {
      const lines = tplLines(key, true).filter(l => l.type === 'light');
      const want = lines.map(l => l.apps.reduce((n, a) => n + Number(a.n), 0));
      const rooms = ['Кухня', 'Прихожая', 'Ванная', ...more].map((name, k) => room('r' + k, name, boxes[k]));
      expect(lamps(lines, { rooms })).toEqual(want);
    }
  });

  it('в вытянутой комнате один светильник остаётся одним, нечётное число не растёт', () => {
    const one = roomLine('Свет', 'light', 9, 'Прихожая', [['Плафон', 60, 1]]);
    const { at } = run([one], { rooms: [room('h', 'Прихожая', [10, 352, 560, 480])] });
    expect(at('h', 'l')).toMatchObject([{ x: 285, y: 416 }]);
    const five = roomLine('Свет', 'light', 9, 'Прихожая', [['Споты', 7, 5]]);
    expect(run([five], { rooms: [room('h', 'Прихожая', [10, 352, 560, 480])] }).at('h', 'l').map(p => p.n ?? 1)).toEqual([3, 2]);
  });

  it('розетки группы делятся между её комнатами, сумма та же', () => {
    const light = roomLine('Свет', 'light', 9, '', [['Люстра', 60, 3]]);
    const sock = roomLine('Розетки', 'socket', 9, '', [['Пылесос', 1600, 1]], { sockets: 9 });
    const { pts } = run([light, sock], { rooms: [room('b', 'Спальня', [372, 10, 760, 340]), room('g', 'Гостиная', [10, 352, 560, 690]), room('d', 'Детская', [10, 10, 360, 340])] });
    expect(posts(pts, sock)).toBe(9);
    expect(new Set(pts.filter(p => p.line === sock.id).map(p => (p.y > 345 ? 'g' : p.x > 366 ? 'b' : 'd'))).size).toBe(3);
  });

  it('две общие группы розеток делят комнаты, а не чередуются внутри одной', () => {
    const a = roomLine('Розетки 1', 'socket', 9, '', [['Пылесос', 1600, 1]]);
    const b = roomLine('Розетки 2', 'socket', 9, '', [['Утюг', 2200, 1]]);
    const { at } = run([a, b], { rooms: [room('b', 'Спальня', [372, 10, 760, 340]), room('g', 'Гостиная', [10, 352, 560, 690])] });
    const of = (id: string) => [...new Set(at(id, 's').map(p => p.line))];
    expect(of('b')).toHaveLength(1);
    expect(of('g')).toHaveLength(1);
    expect(of('b')).not.toEqual(of('g'));
  });

  it('несколько одинаковых приборов получают по выводу', () => {
    const heat = roomLine('Конвекторы', 'power', 9, 'Гостиная', [['Конвектор', 1000, 3]]);
    const { pts } = run([heat], { rooms: [room('g', 'Гостиная', [10, 352, 560, 690])] });
    expect(pts.map(p => [p.k, p.t])).toEqual([['o', 'Конвектор'], ['o', 'Конвектор'], ['o', 'Конвектор']]);
    const cool = roomLine('Кондиционеры', 'power', 9, '', [['Кондиционер', 900, 2]]);
    const two = run([cool], { rooms: [room('b', 'Спальня', [372, 10, 760, 340]), room('g', 'Гостиная', [10, 352, 560, 690])] });
    expect(two.at('b', 'o')).toHaveLength(1);
    expect(two.at('g', 'o')).toHaveLength(1);
  });

  it('пятый прибор кухни не теряется, а чего не хватило места, названо', () => {
    const apps: [string, number, number][] = ['Духовой шкаф', 'Вытяжка', 'Посудомоечная машина', 'Измельчитель', 'Винный шкаф', 'Подогрев посуды'].map(n => [n, 500, 1]);
    const line = roomLine('Приборы кухни', 'power', 9, 'Кухня', apps);
    const big = run([line], { rooms: [room('k', 'Кухня', [10, 10, 360, 340])], gaps: [] });
    expect(big.at('k', 'o').map(p => p.t).sort()).toEqual(apps.map(a => a[0]).sort());
    const tiny = run([line], { rooms: [room('k', 'Кухня', [10, 10, 70, 70])], gaps: [] });
    const lost = tiny.f.miss.filter(m => m.what === 'wall');
    expect(lost).toHaveLength(1);
    expect(lost[0].room).toContain('Кухня');
    expect(tiny.at('k', 'o').length + (lost[0].n ?? 0)).toBe(6);
  });

  it('холодильник отдельной группой без помещения попадает на кухню, а не в спальню', () => {
    const cold = roomLine('Холодильник', 'socket', 9, '', [['Холодильник', 150, 1]]);
    const { at } = run([cold]);
    expect(at('b', 's')).toHaveLength(0);
    expect(at('k', 's').map(p => p.t)).toEqual(['Холодильник']);
  });

  it('в кухне-гостиной есть рабочий ряд на 110 см и обычные розетки, каждая своей группы', () => {
    const lines = [...tplLines('studio', true)];
    const by = (name: string) => lines.find(l => l.name === name)!;
    const { at, pts } = run(lines, { rooms: [room('g', 'Кухня-гостиная', [10, 10, 560, 480]), room('w', 'Санузел', [572, 10, 760, 240])], gaps: [door('1', 566, 200, true), door('2', 100, 480)] });
    const work = at('g', 's').filter(p => p.line === by('Розетки: кухня').id);
    expect(work.map(p => p.h)).toEqual([1100, 1100]);
    expect(at('g', 's').filter(p => p.line === by('Холодильник и СВЧ').id).map(p => p.t).sort()).toEqual(['Микроволновая печь', 'Холодильник']);
    const rest = at('g', 's').filter(p => p.line === by('Розетки: комната').id);
    expect(rest.every(p => p.h === undefined)).toBe(true);
    expect(posts(pts, by('Розетки: комната'))).toBe(8);
    const one = run([roomLine('Розетки', 'socket', 9, 'Кухня-гостиная', [['Чайник', 2000, 1]], { sockets: 10 })], { rooms: [room('g', 'Кухня-гостиная', [10, 10, 560, 480])], gaps: [] });
    expect(one.at('g', 's').filter(p => p.h === 1100).reduce((n, p) => n + (p.n ?? 1), 0)).toBe(4);
    expect(one.at('g', 's').reduce((n, p) => n + (p.n ?? 1), 0)).toBe(10);
  });

  it('в кухне-гостиной горит и свет кухни, и свет комнат, у каждой группы свой выключатель', () => {
    const lines = [roomLine('Свет: комнаты', 'light', 9, 'Комнаты', [['Люстра в гостиной', 60, 1]]), roomLine('Свет: кухня', 'light', 7, 'Кухня', [['Светильник на кухне', 36, 2]])];
    const { at, f } = run(lines, { rooms: [room('k', 'Кухня-гостиная', [10, 10, 360, 340])], gaps: [door('1', 300, 340)] });
    expect(at('k', 'l').map(p => [p.line, p.n ?? 1])).toEqual([[lines[0].id, 1], [lines[1].id, 2]]);
    const [a, b] = at('k', 'w');
    expect([a.line, b.line]).toEqual(lines.map(l => l.id));
    expect(Math.abs(a.x - b.x)).toBeCloseTo(8, 0);
    expect(a.y).toBe(b.y);
    expect(fillPlan(f.plan, 0, lines).n).toBe(0);
  });

  it('светильник, для которого нет комнаты на плане, назван', () => {
    const light = roomLine('Свет', 'light', 9, '', [['Люстра в спальне', 60, 1], ['Светильник на лоджии', 15, 2]]);
    const { f, pts, plan } = run([light]);
    expect(f.miss.filter(m => m.what === 'place')).toEqual([{ room: 'Светильник на лоджии', what: 'place', n: 2 }]);
    const own: PlanPoint = { id: 'l', k: 'l', line: light.id, x: 900, y: 600, n: 2 };
    const again = fillPlan({ ...plan, levels: [{ ...plan.levels[0], pts: [...pts, own] }] }, 0, [light]);
    expect(again.miss.filter(m => m.what === 'place')).toEqual([]);
  });

  it('розетка, поставленная прямо на линию стены, считается стоящей в комнате', () => {
    const lines = sample().lines;
    const own: PlanPoint = { id: 'own', k: 's', line: lines[3].id, x: 369, y: 100 };
    const { pts } = run(lines, { pts: [own] });
    expect(pts.filter(p => p.k === 's' && p.x >= 366 && p.y < 341)).toEqual([own]);
  });

  it('выключатель не выходит за край плана', () => {
    const lines = [roomLine('Свет', 'light', 9, '', [['Лампа', 60, 1]])];
    const { pts } = run(lines, { rooms: [room('w', 'Ванная', [5, 5, 200, 200])], gaps: [door('1', 100, 5)] });
    const w = pts.find(p => p.k === 'w')!;
    expect(insideRoom(rectAt([5, 5, 200, 200]), w.x, w.y)).toBe(true);
  });

  it('приборы второго этажа ставятся, даже если часть группы уже на первом', () => {
    const cool = roomLine('Кондиционеры', 'power', 9, '', [['Кондиционер в гостиной', 900, 1], ['Кондиционер в спальне', 900, 1]]);
    const light = roomLine('Освещение', 'light', 9, '', [['Люстры', 60, 6]]);
    const down = flat({ rooms: [room('g', 'Гостиная', [10, 10, 500, 400])], gaps: [] });
    const up = { ...flat({ rooms: [room('b', 'Спальня', [10, 10, 500, 400])], gaps: [] }), id: 'up' };
    const first = fillPlan({ levels: [down, up] }, 0, [cool, light]);
    const second = fillPlan(first.plan, 1, [cool, light]);
    expect(second.plan.levels.map(l => l.pts.filter(p => p.k === 'o').map(p => p.t))).toEqual([['Кондиционер в гостиной'], ['Кондиционер в спальне']]);
    expect(second.plan.levels.map(l => l.pts.filter(p => p.k === 'l').reduce((n, p) => n + (p.n ?? 1), 0))).toEqual([3, 3]);
    expect(fillPlan(second.plan, 1, [cool, light]).n).toBe(0);
  });
});

describe('какой группе принадлежит комната', () => {
  const l = (name: string, type: Line['type'], zone: string, more: Partial<Line> = {}) => roomLine(name, type, 9, zone, [], more);

  it('сначала помещение группы, затем её название, затем общая группа', () => {
    expect(fitScore(l('Розетки', 'socket', 'Спальня'), 'Спальня', 'bedroom')).toBe(5);
    expect(fitScore(l('Розетки: спальня', 'socket', 'Комнаты'), 'Спальня', 'bedroom')).toBe(4);
    expect(fitScore(l('Розетки', 'socket', ''), 'Спальня', 'bedroom')).toBe(1);
  });

  it('общие розетки не попадают в мокрые помещения и на кухню, уличный свет в комнаты', () => {
    expect(fitScore(l('Розетки', 'socket', ''), 'Ванная', 'bath')).toBe(0);
    expect(fitScore(l('Розетки', 'socket', ''), 'Кухня', 'kitchen')).toBe(0);
    expect(fitScore(l('Свет фасада', 'light', '', { out: true }), 'Спальня', 'bedroom')).toBe(0);
  });

  it('название помещения не путается с похожим', () => {
    expect(fitScore(l('Розетки: спальня 2', 'socket', 'Комнаты'), 'Спальня', 'bedroom')).toBeLessThan(4);
  });
});
