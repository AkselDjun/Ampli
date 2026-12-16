import { describe, expect, it } from 'vitest';
import { WALK_ADD_MAX, WALK_CHECKS, normWalk, setWalkPoint, walkExtras, walkPoints, walkStats } from '../../core/walk';
import { roomLine } from '../../core/templates';

const lines = [
  roomLine('Розетки: кухня', 'socket', 8, 'Кухня', [['Чайник', 2200, 1], ['Холодильник', 150, 1], ['Выключено', 0, 1]]),
  roomLine('Свет', 'light', 10, 'Комнаты', [['Точечные светильники', 7, 6]]),
  roomLine('Без помещения', 'power', 5, '', [['Бойлер', 2000, 1]])
];

describe('points of the rough-in walk-through', () => {
  it('lists every live appliance with its room and count', () => {
    const pts = walkPoints(lines);
    expect(pts.map(p => [p.zone, p.name, p.n])).toEqual([
      ['Кухня', 'Чайник', 1],
      ['Кухня', 'Холодильник', 1],
      ['Комнаты', 'Точечные светильники', 6],
      ['Без помещения', 'Бойлер', 1]
    ]);
    expect(new Set(pts.map(p => p.key)).size).toBe(4);
  });

  it('counts confirmed and moved points', () => {
    const pts = walkPoints(lines);
    let w = setWalkPoint(undefined, pts[0].key, 'ok');
    w = setWalkPoint(w, pts[1].key, 'move', 'на 30 см левее');
    expect(walkStats(w, pts)).toEqual({ total: 4, done: 2, move: 1, adds: 0 });
    w = setWalkPoint(w, pts[0].key, null);
    expect(walkStats(w, pts).done).toBe(1);
  });

  it('turns moved and added points into extra works', () => {
    const pts = walkPoints(lines);
    const w = { ...setWalkPoint(undefined, pts[1].key, 'move', 'на 30 см левее'), adds: ['Розетка у дивана'] };
    expect(walkExtras(w, pts).map(e => [e.name, e.qty, e.unit, e.price])).toEqual([
      ['Перенос точки: Холодильник, Кухня (на 30 см левее)', 1, 'шт', null],
      ['Дополнительная точка: Розетка у дивана', 1, 'шт', null]
    ]);
  });

  it('has the three checks before closing the walls', () => {
    expect(WALK_CHECKS.map(c => c.key)).toEqual(['tags', 'ins', 'photos']);
  });

  it('cleans the walk-through from a file', () => {
    expect(normWalk(null)).toBeUndefined();
    expect(normWalk({})).toBeUndefined();
    const w = normWalk({
      pts: { 'a:b': { s: 'move', note: 'x'.repeat(500) }, 'c:d': { s: 'bad' }, 'e:f': { s: 'ok' } },
      adds: ['Розетка', 5, '', ...Array.from({ length: 40 }, (_, i) => 'Точка ' + i)],
      checks: { tags: true, ins: 'yes', photos: false, other: true },
      signs: { client: 'nope' }
    });
    expect(w?.pts).toEqual({ 'a:b': { s: 'move', note: 'x'.repeat(200) }, 'e:f': { s: 'ok' } });
    expect(w?.adds?.[0]).toBe('Розетка');
    expect(w?.adds).toHaveLength(WALK_ADD_MAX);
    expect(w?.checks).toEqual({ tags: true });
    expect(w?.signs).toBeUndefined();
  });

  it('drops point keys that are not group points, including __proto__', () => {
    const w = normWalk(JSON.parse('{"pts":{"__proto__":{"s":"ok"},"constructor":{"s":"ok"},"l1:0:лампа":{"s":"ok"}}}'));
    expect(Object.keys(w?.pts ?? {})).toEqual(['l1:0:лампа']);
    expect(Object.getPrototypeOf(w?.pts)).toBe(Object.prototype);
  });
});

describe('schema 5', () => {
  it('keeps change orders and the walk-through in the project file', async () => {
    const { normProject, newProject } = await import('../../core/project');
    const { sample } = await import('../../core/templates');
    const { SCHEMA } = await import('../../core/migrate');
    const p = newProject(sample(), 'Объект');
    const key = walkPoints(p.lines)[0].key;
    const full = {
      ...p,
      extras: [{ id: 'x1', name: 'Перенос розетки', qty: 1, unit: 'шт', price: 20 }],
      orders: [{ n: 1, at: 5, base: 1000, total: 1020, lines: ['01 Свет: длина 9 → 12 м'], extras: [] }],
      walk: { pts: { [key]: { s: 'ok' as const } }, adds: ['Розетка у дивана'], checks: { ins: true } }
    };
    const back = normProject(JSON.parse(JSON.stringify(full)), true)!;
    expect(SCHEMA).toBeGreaterThanOrEqual(5);
    expect(back.extras).toEqual(full.extras);
    expect(back.orders).toEqual(full.orders);
    expect(back.walk).toEqual(full.walk);
    expect(walkPoints(back.lines)[0].key).toBe(key);
  });
});
