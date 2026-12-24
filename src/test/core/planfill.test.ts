import { describe, expect, it } from 'vitest';
import { canFill, fillPlan, fitScore } from '../../core/planfill';
import type { PlanLevel, PlanPoint, SitePlan } from '../../core/planpoints';
import { PLAN_POINTS } from '../../core/planpoints';
import type { Rect } from '../../core/roomplan';
import { insideRoom, rectAt } from '../../core/roomplan';
import { roomLine, sample, tplLines } from '../../core/templates';
import type { Line } from '../../core/types';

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
