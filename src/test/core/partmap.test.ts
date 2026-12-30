import { describe, expect, it } from 'vitest';
import type { Part, PartPoint } from '../../core/partdata';
import type { SitePlan } from '../../core/planpoints';
import { newPart } from '../../core/partdata';
import { blankLevel, isRoute, planRoutes } from '../../core/floorplan';
import { flatOf } from '../../core/flat3d';
import { expandPart } from '../../core/partedit';
import { partSteps } from '../../core/partsteps';
import { normProject } from '../../core/project';
import { turnLevel } from '../../core/planedit';
import { addSpot, dropSpot, leftOf, moveSpot, putSpot, setSpot, spotsOf, stepLooks, viewPlan, wholePlan } from '../../core/partmap';

const pt = (v: Partial<PartPoint> & { id: string }): PartPoint => ({ zone: 'Кухня', k: 's', act: 'keep', sure: 'yes', n: 1, ...v });

const part = (v: Partial<Part> = {}): Part => ({
  ...newPart('room'),
  rooms: [{ id: 'r1', name: 'Кухня', on: true }],
  lines: [
    { id: 'old', name: 'Розетки', type: 'socket', zone: 'Кухня', sure: 'yes', act: 'keep', cable: { metal: 'cu', sec: 2.5, pe: 'yes' }, apps: [] },
    { id: 'fresh', name: 'Плита', type: 'power', zone: 'Кухня', sure: 'yes', act: 'new', cable: {}, len: 9, apps: [{ name: 'Электроплита', w: 7000, n: 1 }] }
  ],
  devs: [
    { id: 'din', kind: 'in', act: 'keep', sure: 'yes', In: 40, mod: 2 },
    { id: 'dold', kind: 'mcb', act: 'keep', sure: 'yes', In: 16, curve: 'C', mod: 1, line: 'old' }
  ],
  points: [
    pt({ id: 'a', n: 2, line: 'old' }),
    pt({ id: 'b', act: 'move', line: 'old' }),
    pt({ id: 'c', act: 'off', line: 'old' }),
    pt({ id: 'd', act: 'new', k: 'o', line: 'fresh', name: 'Плита' }),
    pt({ id: 'e', act: 'keep', k: 'l' })
  ],
  ...v
});

const plan = (): SitePlan => ({ levels: [{ ...blankLevel('lv', 'Квартира', 10, 10), rooms: [{ id: 'k', name: 'Кухня', at: [100, 100, 600, 100, 600, 600, 100, 600] }], panels: [{ board: '', x: 50, y: 50 }] }] });

const full = (p = part()): SitePlan => {
  let s = plan();
  for (const [id, x, y, to] of [['a', 200, 100], ['a', 300, 100], ['b', 400, 100], ['b', 600, 300, true], ['c', 100, 300], ['d', 100, 500], ['e', 350, 350]] as [string, number, number, boolean?][]) s = putSpot(p, s, 0, id, x, y, !!to) ?? s;
  return s;
};

const ids = (v: { plan: SitePlan }): string[] => v.plan.levels[0].pts.map(q => q.x + ':' + q.y);

describe('points of partial works on the plan', () => {
  it('tells how many points are not on the plan yet', () => {
    const p = part();
    expect(leftOf(p, plan()).map(r => [r.q.id, r.n, r.to])).toEqual([['a', 2, false], ['b', 1, false], ['c', 1, false], ['d', 1, false], ['e', 1, false]]);
    const one = putSpot(p, plan(), 0, 'a', 200, 100) as SitePlan;
    expect(leftOf(p, one)[0].n).toBe(1);
  });

  it('asks for the new place after the old one of a moved point', () => {
    const p = part();
    const one = putSpot(p, plan(), 0, 'b', 400, 100) as SitePlan;
    expect(leftOf(p, one).filter(r => r.q.id === 'b')).toMatchObject([{ n: 1, to: true }]);
    expect(leftOf(p, full())).toEqual([]);
  });

  it('does not place more points than the project has', () => {
    const p = part();
    expect(putSpot(p, full(), 0, 'a', 500, 100)).toBeNull();
    expect(putSpot(p, plan(), 0, 'nope', 500, 100)).toBeNull();
    expect(putSpot(p, plan(), 0, 'b', 500, 100, true)).toBeNull();
  });

  it('ignores places of points that were removed or reduced later', () => {
    const p = part();
    const s = full();
    expect(spotsOf({ ...p, points: p.points.filter(q => q.id !== 'b') }, s).some(x => x.q.id === 'b')).toBe(false);
    expect(spotsOf({ ...p, points: p.points.map(q => (q.id === 'a' ? { ...q, n: 1 } : q)) }, s).filter(x => x.q.id === 'a')).toHaveLength(1);
  });

  it('removes a moved point together with its new place', () => {
    const p = part();
    const s = full();
    const from = spotsOf(p, s).find(x => x.q.id === 'b');
    const next = dropSpot(p, s, from?.id ?? '');
    expect(spotsOf(p, next).some(x => x.q.id === 'b')).toBe(false);
    expect(next.levels[0].pts).toHaveLength(5);
    const only = dropSpot(p, s, from?.to?.id ?? '');
    expect(leftOf(p, only)).toMatchObject([{ q: { id: 'b' }, to: true }]);
  });

  it('moves one place and keeps it on the sheet', () => {
    const p = part();
    const s = full();
    const id = spotsOf(p, s)[0].id;
    expect(spotsOf(p, moveSpot(s, id, 2000, -5))[0]).toMatchObject({ x: 1000, y: 0 });
  });

  it('changes the status of one point out of several', () => {
    const p = part();
    const s = full();
    const id = spotsOf(p, s)[1].id;
    const r = setSpot(p, s, id, { act: 'swap' });
    expect(r.part.points.filter(q => q.k === 's' && q.zone === 'Кухня' && q.line === 'old').map(q => [q.act, q.n])).toEqual([['keep', 1], ['swap', 1], ['move', 1], ['off', 1]]);
    expect(spotsOf(r.part, r.plan).find(x => x.id === id)?.q.act).toBe('swap');
    expect(leftOf(r.part, r.plan)).toEqual([]);
  });

  it('forgets the new place when a point is no longer moved', () => {
    const p = part();
    const s = full();
    const r = setSpot(p, s, spotsOf(p, s).find(x => x.q.id === 'b')?.id ?? '', { act: 'keep' });
    expect(r.plan.levels[0].pts).toHaveLength(6);
  });

  it('puts one point out of several on another line', () => {
    const p = part();
    const s = full();
    const r = setSpot(p, s, spotsOf(p, s)[0].id, { line: 'fresh' });
    expect(r.part.points.filter(q => q.act === 'keep' && q.k === 's').map(q => [q.line, q.n])).toEqual([['old', 1], ['fresh', 1]]);
    expect(leftOf(r.part, r.plan)).toEqual([]);
  });

  it('adds a point in the room that was tapped', () => {
    const p = part();
    const r = addSpot(p, plan(), 0, 's', 'new', 300, 300);
    const q = r?.part.points[r.part.points.length - 1];
    expect(q).toMatchObject({ zone: 'Кухня', k: 's', act: 'new', n: 1, line: 'old' });
    expect(spotsOf(r?.part as Part, r?.plan as SitePlan)).toMatchObject([{ x: 300, y: 300 }]);
    expect(addSpot(p, plan(), 0, 's', 'new', 900, 900)?.part.points[5]?.zone).toBe('Кухня');
  });

  it('keeps the places when the sheet is turned and when the project is loaded again', () => {
    const s = full();
    const turned = { ...s, levels: s.levels.map(turnLevel) };
    expect(spotsOf(part(), turned)).toHaveLength(6);
    const back = normProject({ id: 'x', name: 'Кухня', cfg: {}, lines: [], part: part(), plan: s }, true);
    expect(leftOf(back?.part as Part, back?.plan)).toEqual([]);
  });
});

describe('was, now and changes on the plan', () => {
  it('shows old places before the work', () => {
    expect(ids(viewPlan(part(), full(), 'was'))).toEqual(['200:100', '300:100', '400:100', '100:300', '350:350']);
  });

  it('shows new places after the work', () => {
    expect(ids(viewPlan(part(), full(), 'now'))).toEqual(['200:100', '300:100', '600:300', '100:500', '350:350']);
  });

  it('splits the sheet: old on the left, new on the right', () => {
    const v = viewPlan(part(), full(), 'now', 350);
    expect(ids(v)).toEqual(['200:100', '300:100', '600:300', '100:300', '350:350']);
  });

  it('leaves only the changes with an arrow for a moved point', () => {
    const v = viewPlan(part(), full(), 'diff');
    expect(ids(v)).toEqual(['400:100', '600:300', '100:300', '100:500']);
    expect(v.moves).toEqual([[[400, 100, 600, 300]]]);
    expect([...v.marks.values()].map(m => [m.act, m.end])).toEqual([['move', 'from'], ['move', 'to'], ['off', undefined], ['new', undefined]]);
  });

  it('never draws a cable for old wiring, on the plan or in 3D', () => {
    const v = viewPlan(part(), full(), 'now');
    expect(v.wires.map(w => w.id)).toEqual(['fresh']);
    const routes = planRoutes(v.plan, v.lines);
    expect([...routes].filter(([, r]) => isRoute(r)).map(([id]) => id)).toEqual(['fresh']);
    const flat = flatOf(v.plan, 0, v.lines);
    expect(flat?.marks.filter(m => m.k !== 'panel' && m.k !== 'box')).toHaveLength(5);
    expect(new Set(flat?.cables.map(c => c.line))).toEqual(new Set(['fresh']));
    expect(viewPlan(part(), full(), 'was').wires).toEqual([]);
  });

  it('shows a point whose line is unknown', () => {
    const v = viewPlan(part(), full(), 'was');
    const e = v.plan.levels[0].pts.find(q => q.k === 'l');
    expect(v.lines.find(l => l.id === e?.line)?.type).toBe('light');
    expect(v.marks.get(e?.id ?? '')?.line).toBe('');
  });
});

describe('the plan of the whole object', () => {
  it('takes the points as they are after the work', () => {
    const p = part();
    const content = expandPart(p);
    const next = normProject({ id: 'y', name: 'Весь объект', ...content, plan: wholePlan(p, full(p)) }, true);
    const names = new Map(next?.lines.map(l => [l.id, l.name]));
    expect(next?.plan?.levels[0].rooms).toHaveLength(1);
    expect(next?.plan?.levels[0].pts.map(q => [names.get(q.line), q.x, q.y])).toEqual([['Розетки', 200, 100], ['Розетки', 300, 100], ['Розетки', 600, 300], ['Плита', 100, 500]]);
  });
});

describe('a step of the work on the plan', () => {
  const step = (p: Part, k: string) => partSteps(p).find(s => s.k === k);

  it('shows which points are off and which stay live', () => {
    const p = part({ points: part().points.map(q => (q.id === 'e' ? { ...q, line: 'lamp' } : q)), lines: [...part().lines, { id: 'lamp', name: 'Свет', type: 'light', zone: 'Кухня', sure: 'yes', act: 'keep', cable: {}, apps: [] }] });
    const s = step(p, 'cut');
    expect(s?.dead).toEqual(['dold']);
    const v = stepLooks(p, full(p), s!);
    const by = (line: string) => [...v.marks.values()].filter(m => m.line === line).map(m => m.power);
    expect(new Set(by('old'))).toEqual(new Set(['off']));
    expect(by('lamp')).toEqual(['on']);
  });

  it('marks a point of an unknown line as not checked', () => {
    const p = part();
    const v = stepLooks(p, full(p), { ...step(p, 'cut')!, dead: ['dold'] });
    expect([...v.marks.values()].find(m => m.line === '')?.power).toBe('ask');
  });

  it('turns everything off when the input is off', () => {
    const p = part();
    const v = stepLooks(p, full(p), { ...step(p, 'cut')!, dead: 'all' });
    expect(new Set([...v.marks.values()].map(m => m.power))).toEqual(new Set(['off']));
  });

  it('lights the points and the cable of the step', () => {
    const p = part();
    const s = full(p);
    const off = stepLooks(p, s, step(p, 'off')!);
    expect([...off.marks.values()].filter(m => m.hot).map(m => m.act).sort()).toEqual(['move', 'off']);
    const route = partSteps(p).find(x => x.id === 'route:fresh')!;
    const v = stepLooks(p, s, route);
    expect(v.wires).toMatchObject([{ id: 'fresh', hot: true }]);
    expect([...v.marks.values()].filter(m => m.hot).map(m => m.act)).toEqual(['new']);
    const put = stepLooks(p, s, step(p, 'put')!);
    expect(put.moves).toEqual([[[400, 100, 600, 300]]]);
  });

  it('lights the panel when the work is in it', () => {
    const p = part();
    expect(stepLooks(p, full(p), step(p, 'board')!).panel).toBe(true);
    expect(stepLooks(p, full(p), step(p, 'put')!).panel).toBe(false);
  });

  it('counts a point under power until its line is cut, even on the last steps', () => {
    const p = part();
    const v = stepLooks(p, full(p), step(p, 'on')!);
    expect([...v.marks.values()].every(m => m.power === undefined)).toBe(true);
  });
});
