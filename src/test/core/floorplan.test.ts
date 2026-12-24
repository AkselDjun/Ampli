import { describe, expect, it } from 'vitest';
import type { Line } from '../../core/types';
import type { PlanLevel, PlanPoint, SitePlan } from '../../core/planpoints';
import { normPlan, normRun } from '../../core/planpoints';
import { autoBox, blankLevel, planLens, routeOf, unitMm } from '../../core/floorplan';
import { calcAll } from '../../core/calc';
import { cutPieces } from '../../core/coils';
import { autoQty } from '../../core/labor';
import { buildSpec } from '../../core/spec';
import { defaultCfg, mkLine } from '../../core/templates';

const pt = (id: string, k: PlanPoint['k'], x: number, y: number, more: Partial<PlanPoint> = {}): PlanPoint => ({ id, k, line: 'g', x, y, ...more });

const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({
  id: 'lv', name: 'Квартира', ratio: 0.8, cal: [0, 0, 1000, 0, 10000], ceil: 2700, panels: [{ board: '', x: 100, y: 100, h: 1500 }], pts: [], boxes: [], ...more
});

const plan = (...levels: PlanLevel[]): SitePlan => ({ levels });

const line = (more: Partial<Line> = {}): Line => ({ ...mkLine('Розетки', 'socket', 15, [['Чайник', 2000, 1]]), id: 'g', ...more });

const ok = (p: SitePlan, l: Line = line(), lines: Line[] = [l]) => {
  const r = routeOf(p, lines, l);
  if ('gap' in r) throw new Error('gap ' + r.gap);
  return r;
};

describe('scale of the plan', () => {
  it('takes millimetres per unit from a stretch of known length', () => {
    expect(unitMm(level())).toBeCloseTo(10);
    expect(unitMm(level({ cal: [100, 100, 100, 400, 6000] }))).toBeCloseTo(20);
    expect(unitMm(level({ cal: [0, 0, 300, 400, 5000] }))).toBeCloseTo(10);
  });

  it('has no scale until the stretch is drawn and measured', () => {
    expect(unitMm(level({ cal: undefined }))).toBe(0);
    expect(unitMm(level({ cal: [100, 100, 100, 100, 5000] }))).toBe(0);
  });

  it('gives a blank sheet its scale from the size of the flat', () => {
    const lv = blankLevel('a', 'План', 12, 9);
    expect(lv.ratio).toBeCloseTo(0.75);
    expect(unitMm(lv)).toBeCloseTo(12);
    expect(lv.img).toBeUndefined();
  });
});

describe('route of a group', () => {
  it('goes up from the panel, along the walls under the ceiling and down to a single socket without a box', () => {
    const r = ok(plan(level({ pts: [pt('a', 's', 300, 200)] })));
    expect(r.len).toBeCloseTo(1.2 + 2 + 1 + 2.4);
    expect(r.run).toEqual({ far: 0, br: [], s: 1, w: 0, l: 0, o: 0, ch: 3.6 });
    expect(r.box).toBeNull();
  });

  it('puts the box where the cable to all points is the shortest', () => {
    const r = ok(plan(level({ pts: [pt('a', 's', 300, 100), pt('b', 's', 300, 300)] })));
    expect(r.box).toMatchObject({ lv: 0, x: 300, y: 100 });
    expect(r.len).toBeCloseTo(3.2);
    expect(r.run).toEqual({ far: 4.4, br: [2.4, 4.4], s: 2, w: 0, l: 0, o: 0, ch: 6, box: true });
  });

  it('never needs more cable than any other place of the box on the grid of points', () => {
    const pts = [pt('a', 's', 340, 150), pt('b', 's', 720, 410), pt('c', 's', 510, 90), pt('d', 's', 260, 640)];
    const best = ok(plan(level({ pts })));
    const sum = (r: ReturnType<typeof ok>) => r.len + r.run.br.reduce((s, m) => s + m, 0);
    for (let x = 100; x <= 800; x += 50) {
      for (let y = 100; y <= 700; y += 50) {
        const other = ok(plan(level({ pts, boxes: [{ line: 'g', x, y }] })));
        expect(sum(best)).toBeLessThanOrEqual(sum(other) + 0.51);
      }
    }
  });

  it('follows the box the electrician has moved', () => {
    const r = ok(plan(level({ pts: [pt('a', 's', 300, 100), pt('b', 's', 300, 300)], boxes: [{ line: 'g', x: 500, y: 100 }] })));
    expect(r.box).toMatchObject({ x: 500, y: 100, own: true });
    expect(r.len).toBeCloseTo(5.2);
    expect(r.run.br).toEqual([4.4, 6.4]);
  });

  it('ignores a moved box that was left on a floor without a way to it', () => {
    const ground = level({ pts: [pt('a', 's', 300, 100), pt('b', 's', 300, 300)] });
    const top = level({ id: 'l2', panels: [], riser: [200, 100], boxes: [{ line: 'g', x: 500, y: 100 }] });
    expect(ok(plan(ground, top)).box).toMatchObject({ lv: 0, x: 300, y: 100 });
    expect(ok(plan({ ...ground, riser: [200, 100] }, top)).box).toMatchObject({ lv: 1, x: 500, own: true });
  });

  it('counts the cable to the switch but takes the far point by the lamps', () => {
    const l = line({ type: 'light' });
    const r = ok(plan(level({ pts: [pt('a', 'l', 300, 100), pt('b', 'w', 500, 100)] })), l);
    expect(r.run).toEqual({ far: 0, br: [0, 3.8], s: 0, w: 1, l: 1, o: 0, ch: 3, box: true });
  });

  it('uses the height set for the point and counts sockets in one frame', () => {
    const r = ok(plan(level({ pts: [pt('a', 's', 300, 100, { h: 1100, n: 3 })] })));
    expect(r.len).toBeCloseTo(1.2 + 2 + 1.6);
    expect(r.run.s).toBe(3);
  });

  it('runs sockets along the floor when the plan says so, lamps still go along the ceiling', () => {
    const p: SitePlan = { ...plan(level({ pts: [pt('a', 's', 300, 100)] })), way: 'floor' };
    expect(ok(p).len).toBeCloseTo(1.5 + 2 + 0.3);
    const lamp: SitePlan = { ...plan(level({ pts: [pt('a', 'l', 300, 100)] })), way: 'floor' };
    expect(ok(lamp, line({ type: 'light' })).len).toBeCloseTo(1.2 + 2);
  });

  it('rounds every piece up to 0.1 m', () => {
    expect(ok(plan(level({ pts: [pt('a', 's', 301, 100)] }))).len).toBeCloseTo(5.7);
  });

  it('goes to another floor through the riser', () => {
    const up = level({ id: 'l2', ceil: 2500, panels: [], riser: [200, 100], pts: [pt('a', 's', 400, 100)] });
    const down = level({ riser: [200, 100] });
    expect(ok(plan(down, up)).len).toBeCloseTo(1.2 + 1 + 2.8 + 2 + 2.2);
    expect(ok({ ...plan(down, up), way: 'floor' }).len).toBeCloseTo(1.5 + 1 + 3 + 2 + 0.3);
  });

  it('leads the feeder from the main panel to the sub-panel and its groups from the sub-panel', () => {
    const bath = line({ id: 'bath', type: 'power', feed: {}, apps: [] });
    const g = line({ board: 'bath' });
    const p = plan(level({ panels: [{ board: '', x: 100, y: 100, h: 1500 }, { board: 'bath', x: 500, y: 100, h: 1500 }], pts: [pt('a', 's', 600, 100)] }));
    const feeder = ok(p, bath, [bath, g]);
    expect(feeder.len).toBeCloseTo(6.4);
    expect(feeder.run).toEqual({ far: 0, br: [], s: 0, w: 0, l: 0, o: 0, ch: 2.4 });
    expect(ok(p, g, [bath, g]).len).toBeCloseTo(1.2 + 1 + 2.4);
  });

  it('leads a daisy chain from point to point without a box', () => {
    const p = { ...plan(level({ pts: [pt('b', 's', 500, 100), pt('a', 's', 300, 100)] })), loops: ['g'] };
    const r = ok(p);
    expect(r.box).toBeNull();
    expect(r.run).toEqual({ far: 0, br: [], s: 2, w: 0, l: 0, o: 0, ch: 6 });
    expect(r.len).toBeCloseTo(1.2 + 2 + 2.4 + 2.4 + 2 + 2.4);
    expect(r.legs.map(g => g.pts[0])).toEqual([100, 300]);
  });

  it('finds the shortest order of a daisy chain', () => {
    const spots: [number, number][] = [[340, 150], [720, 410], [510, 90], [260, 640], [880, 700], [610, 300]];
    const pts = spots.map(([x, y], i) => pt('p' + i, 's', x, y));
    const got = ok({ ...plan(level({ pts })), loops: ['g'] }).len;
    const drops = 1.2 + 2.4 * (2 * spots.length - 1);
    const all = (left: [number, number][], x: number, y: number): number => (left.length ? Math.min(...left.map((q, i) => (Math.abs(q[0] - x) + Math.abs(q[1] - y)) / 100 + all(left.filter((_v, k) => k !== i), q[0], q[1]))) : 0);
    expect(got).toBeLessThanOrEqual(drops + all(spots, 100, 100) + 0.11);
  });

  it('ignores the daisy chain mark of a group with one point', () => {
    expect(ok({ ...plan(level({ pts: [pt('a', 's', 300, 200)] })), loops: ['g'] }).run.br).toEqual([]);
  });

  it('names what is missing instead of a wrong length', () => {
    const gap = (p: SitePlan, l = line()) => {
      const r = routeOf(p, [l], l);
      return 'gap' in r ? r.gap : null;
    };
    const pts = [pt('a', 's', 300, 100)];
    expect(gap(plan(level()))).toBe('points');
    expect(gap(plan(level({ pts, cal: undefined })))).toBe('scale');
    expect(gap(plan(level({ pts, panels: [] })))).toBe('panel');
    expect(gap(plan(level({ pts }), level({ id: 'l2', panels: [] })))).toBeNull();
    expect(gap(plan(level(), level({ id: 'l2', panels: [], pts })))).toBe('riser');
  });

  it('draws the route by right angles', () => {
    const r = ok(plan(level({ pts: [pt('a', 's', 300, 200), pt('b', 's', 500, 400)] })));
    r.legs.forEach(g => {
      for (let i = 2; i < g.pts.length; i += 2) expect(g.pts[i] === g.pts[i - 2] || g.pts[i + 1] === g.pts[i - 1]).toBe(true);
    });
    expect(r.legs.filter(g => g.k === 'main')).toHaveLength(1);
    expect(r.legs.filter(g => g.k === 'br')).toHaveLength(2);
  });

  it('finds the middle of an even number of points', () => {
    expect(autoBox([[0, 0], [100, 40], [200, 80], [300, 500]])).toEqual([150, 60]);
  });
});

describe('which lengths follow the plan', () => {
  const at = (x: number) => plan(level({ pts: [pt('a', 's', x, 100)] }));

  it('takes the length when the group gets its first points', () => {
    const out = planLens(undefined, at(300), [line({ lenTyp: true })]);
    expect(out.g?.len).toBeCloseTo(5.6);
    expect(out.g?.run.s).toBe(1);
  });

  it('keeps the length the electrician entered before the first points appeared', () => {
    expect(planLens(undefined, at(300), [line({ len: 22 })])).toEqual({});
  });

  it('sees no change after the plan was saved and loaded again', () => {
    const p = plan(level({ pts: [pt('a', 's', 300, 100), pt('b', 's', 500, 300)] }));
    const x = planLens(undefined, p, [line({ lenTyp: true })]).g!;
    expect(planLens(p, p, [line({ len: x.len, byPlan: normRun(JSON.parse(JSON.stringify(x.run))) })])).toEqual({});
  });

  it('keeps following a group that already follows the plan and says nothing when nothing changed', () => {
    const first = planLens(undefined, at(300), [line({ lenTyp: true })]).g!;
    const l = line({ len: first.len, byPlan: first.run });
    expect(planLens(at(300), at(400), [l]).g?.len).toBeCloseTo(6.6);
    expect(planLens(at(300), at(300), [l])).toEqual({});
  });

  it('does not touch a length the electrician entered over the plan', () => {
    expect(planLens(at(300), at(400), [line({ len: 18 })])).toEqual({});
  });

  it('takes the plan again for a typical length', () => {
    expect(planLens(at(300), at(400), [line({ len: 15, lenTyp: true })]).g?.len).toBeCloseTo(6.6);
  });

  it('lets the length go when the points are gone', () => {
    const first = planLens(undefined, at(300), [line({ lenTyp: true })]).g!;
    expect(planLens(at(300), plan(level()), [line({ len: first.len, byPlan: first.run })])).toEqual({ g: null });
  });
});

describe('the plan in the calculation', () => {
  const run = { far: 4.4, br: [2.4, 4.4], s: 2, w: 1, l: 0, o: 0, box: true as const };
  const withPlan = line({ len: 3.2, byPlan: run, apps: [{ id: 'x', name: 'Чайник', w: 2000, n: 1, br: 9 }] });

  it('takes the far point, the cable and the box from the plan, not from the branches of appliances', () => {
    const a = calcAll([withPlan], defaultCfg());
    expect(a.rows[0].r.len).toBeCloseTo(7.6);
    expect(a.rows[0].r.cable).toBeCloseTo(10);
    expect(a.boxes).toBe(1);
  });

  it('cuts the cable by the pieces of the plan', () => {
    const [c] = cutPieces(calcAll([withPlan], defaultCfg()));
    expect(c.pieces.map(p => p.m)).toEqual([4, 3, 5]);
  });

  it('counts sockets, switches, lamps and boxes for the works', () => {
    const lamps = line({ id: 'q', type: 'light', len: 5, byPlan: { far: 3, br: [3, 2, 4], s: 0, w: 2, l: 3, o: 0, box: true }, apps: [{ id: 'y', name: 'Люстра', w: 60, n: 1 }] });
    const q = autoQty(calcAll([withPlan, lamps], defaultCfg()));
    expect(q).toMatchObject({ socket: 2, switch: 3, light: 3, box: 2 });
    expect(buildSpec(calcAll([withPlan, lamps], defaultCfg())).find(x => x.name.startsWith('Коробка распределительная'))?.n).toBe(2);
  });

  it('leaves the works of a project without a plan as they were', () => {
    const q = autoQty(calcAll([line()], defaultCfg()));
    expect(q).toMatchObject({ socket: 1, switch: 0, box: 0 });
  });
});

describe('reading a saved plan', () => {
  const same = (id: unknown) => (id === 'g' ? 'g' : undefined);

  it('keeps a good plan as it is', () => {
    const p: SitePlan = { levels: [level({ img: 'ph1', riser: [10, 20], pts: [pt('a', 's', 300, 100, { h: 300, n: 2, t: 'Чайник' })], boxes: [{ line: 'g', x: 1, y: 2 }] })], way: 'floor' };
    expect(normPlan(JSON.parse(JSON.stringify(p)), same)).toEqual(p);
  });

  it('drops points of unknown groups and puts everything inside the sheet', () => {
    const p = normPlan({ levels: [{ ...level(), ratio: 0.5, pts: [pt('a', 's', -5, 900), { ...pt('b', 's', 1, 1), line: 'zzz' }, { ...pt('c', 's', 1, 1), k: 'x' }], panels: [{ board: 'zzz', x: 1, y: 1 }, { board: '', x: 2000, y: 1 }] }] }, same);
    expect(p?.levels[0].pts).toEqual([pt('a', 's', 0, 500)]);
    expect(p?.levels[0].panels).toEqual([{ board: '', x: 1000, y: 1 }]);
  });

  it('keeps up to fifty lamps in one point and five sockets in one frame', () => {
    const p = normPlan(plan(level({ pts: [pt('a', 'l', 1, 1, { n: 80 }), pt('b', 's', 1, 1, { n: 80 })] })), id => (id === 'g' ? 'g' : undefined));
    expect(p?.levels[0].pts.map(x => x.n)).toEqual([50, 5]);
  });

  it('keeps daisy chains of known groups only', () => {
    const p = normPlan({ ...plan(level()), loops: ['g', 'x', 'g', 5] }, id => (id === 'g' ? 'new' : undefined));
    expect(p?.loops).toEqual(['new']);
    expect(normPlan({ ...plan(level()), loops: ['x'] }, () => undefined)).not.toHaveProperty('loops');
  });

  it('is empty for rubbish', () => {
    expect(normPlan(null, same)).toBeUndefined();
    expect(normPlan({ levels: 'x' }, same)).toBeUndefined();
    expect(normPlan({ levels: [] }, same)).toBeUndefined();
    expect(normRun({ far: 'x' })).toBeUndefined();
    expect(normRun({ far: 4.44, br: [1, -2, 'q', 9999], s: 2.6, w: -1, l: 0, o: 0, box: 'yes' })).toEqual({ far: 4.4, br: [1, 0, 0, 200], s: 3, w: 0, l: 0, o: 0 });
  });
});
