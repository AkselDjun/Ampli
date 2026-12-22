import { describe, expect, it } from 'vitest';
import { PLACE_ERR_MAX, orderCorners, refProblem, segText, traceSegs, wallPlane, wallSnap } from '../../core/wallsize';
import { normRef } from '../../core/traces';
import { normPhotos } from '../../core/photos';
import { sampleProject } from '../../core/project';
import { cur, init, reducer } from '../../store/reducer';
import type { Photo, WallRef } from '../../core/types';

type Pt = [number, number];
const view = (yaw: number, pitch = 0, dist = 3000) => ([x, y]: Pt): Pt => {
  const X = x - 1200;
  const Y = y - 1250;
  const x1 = Math.cos(yaw) * X;
  const z1 = -Math.sin(yaw) * X;
  const y2 = Math.cos(pitch) * Y - Math.sin(pitch) * z1;
  const z2 = Math.sin(pitch) * Y + Math.cos(pitch) * z1 + dist;
  return [500 + 750 * x1 / z2, 500 - 1000 * y2 / z2];
};
const door = (see: (p: Pt) => Pt, o: Partial<WallRef> = {}): WallRef => ({
  pts: ([[1000, 2000], [1800, 2000], [1800, 0], [1000, 0]] as Pt[]).flatMap(see), w: 800, h: 2000, up: 0, ...o
});
const near = (a: number, b: number, d: number) => expect(Math.abs(a - b)).toBeLessThan(d);

describe('Wall plane from a rectangle of known size', () => {
  it('returns true wall coordinates for a photo taken at an angle', () => {
    for (const [yaw, pitch] of [[0, 0], [0.35, 0.1], [-0.4, -0.15]]) {
      const see = view(yaw, pitch);
      const plane = wallPlane(door(see))!;
      for (const p of [[300, 300], [2200, 2400], [1400, 1000]] as Pt[]) {
        const q = plane.toWall(...see(p))!;
        near(q[0], p[0] - 1000, 0.01);
        near(q[1], p[1], 0.01);
        const back = plane.toPhoto(q[0], q[1])!;
        near(back[0], see(p)[0], 0.01);
        near(back[1], see(p)[1], 0.01);
      }
    }
  });

  it('puts corners in order whichever way they were marked', () => {
    const ok = [100, 100, 300, 120, 310, 800, 90, 780];
    expect(orderCorners([310, 800, 100, 100, 90, 780, 300, 120])).toEqual(ok);
    expect(orderCorners([90, 780, 310, 800, 300, 120, 100, 100])).toEqual(ok);
  });

  it('explains what is missing or wrong in the reference', () => {
    const see = view(0);
    expect(refProblem(door(see))).toBe('');
    expect(refProblem({ pts: [1, 2], w: 800, h: 2000 })).toContain('Отметьте ещё 3 угла');
    expect(refProblem({ ...door(see), w: 0 })).toContain('ширину и высоту');
    expect(refProblem({ ...door(see), pts: [100, 100, 200, 200, 300, 300, 400, 400] })).toContain('не похожи на прямоугольник');
    expect(refProblem({ ...door(see), pts: [100, 100, 900, 100, 480, 150, 100, 900] })).toContain('не похожи на прямоугольник');
    expect(wallPlane({ ...door(see), pts: [100, 100, 200, 200, 300, 300, 400, 400] })).toBeNull();
  });
});

describe('Trace sizes', () => {
  const see = view(0.3, 0.05);
  const trace = (...pts: Pt[]) => ({ pts: pts.flatMap(see), note: '' });

  it('gives the height of a horizontal run and the offset of a vertical one', () => {
    const [h, v] = traceSegs(trace([2000, 2300], [600, 2300], [600, 900]), door(see, { side: 1000 }));
    expect(h).toMatchObject({ dir: 'h' });
    near(h.len, 1400, 1);
    near(h.at!, 2300, 1);
    expect(v).toMatchObject({ dir: 'v' });
    near(v.len, 1400, 1);
    near(v.at!, 600, 1);
    expect(segText(h, door(see, { side: 1000 }))).toMatch(/^по горизонтали 1,40 м ±\d+ см, от пола 2,30 м ±\d см$/);
    expect(segText(v, door(see, { side: 1000 }))).toMatch(/^по вертикали 1,40 м ±\d+ см, от левого угла стены 0,60 м ±\d см$/);
  });

  it('measures from the reference when the floor and the corner are unknown', () => {
    const ref = door(see, { up: undefined });
    const [h, v] = traceSegs(trace([2000, 2300], [600, 2300], [600, 900]), ref);
    expect(segText(h, ref)).toContain('выше низа эталона на 2,30 м');
    expect(segText(v, ref)).toContain('левее левого края эталона на 0,40 м');
    const [r] = traceSegs(trace([2100, 2300], [2100, 900]), ref);
    expect(segText(r, ref)).toContain('правее правого края эталона на 0,30 м');
  });

  it('gives only the length of a slanted run', () => {
    const [s] = traceSegs(trace([600, 900], [1000, 1200]), door(see));
    expect(s).toMatchObject({ dir: 'o' });
    expect(segText(s, door(see))).toMatch(/^наклонно 0,50 м ±\d+ см$/);
  });

  it('refuses to give a number far away from a small sheet of paper', () => {
    const a4: WallRef = { pts: ([[1050, 1355], [1347, 1355], [1347, 1145], [1050, 1145]] as Pt[]).flatMap(see), w: 297, h: 210 };
    const [far] = traceSegs(trace([200, 2400], [200, 300]), a4);
    expect(far.atErr).toBeGreaterThan(PLACE_ERR_MAX);
    expect(segText(far, a4)).toBe('далеко от эталона, измерьте рулеткой');
    const [ok] = traceSegs(trace([200, 2400], [200, 300]), door(see));
    expect(ok.atErr).toBeLessThanOrEqual(PLACE_ERR_MAX);
  });

  it('leaves out only the length when the place is still certain', () => {
    const ref = door(see);
    expect(segText({ dir: 'h', len: 4000, lenErr: 120, at: 2300, atErr: 40 }, ref)).toBe('по горизонтали, от пола 2,30 м ±4 см');
    expect(segText({ dir: 'o', len: 0, lenErr: Infinity }, ref)).toBe('далеко от эталона, измерьте рулеткой');
  });

  it('states an error that covers real misses of the finger', () => {
    let seed = 7;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const miss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()) * 1.5;
    let inside = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      const ref = door(see);
      const shaken = { ...ref, pts: ref.pts.map(v => v + miss()) };
      const t = trace([300, 2300], [2200, 2300]);
      const [s] = traceSegs({ ...t, pts: t.pts.map(v => v + miss()) }, shaken);
      if (Math.abs(s.len - 1900) <= s.lenErr) inside++;
    }
    expect(inside / N).toBeGreaterThan(0.9);
  });

  it('keeps right angles on the wall, not on the photo', () => {
    const plane = wallPlane(door(see))!;
    const from = see([600, 2300]);
    const [x, y] = wallSnap(plane, from, ...see([2000, 2360]));
    const q = plane.toWall(x, y)!;
    near(q[0], 1000, 1);
    near(q[1], 2300, 1);
  });
});

describe('Reference storage', () => {
  const ref: WallRef = { pts: [100, 100, 300, 100, 300, 800, 100, 800], w: 800, h: 2000, up: 0 };
  const wall = (o: Partial<Photo> = {}): Photo => ({ id: 'w', tag: 'wall', line: 'l1', note: '', at: 1, ...o });

  it('drops broken references and limits numbers', () => {
    expect(normRef(ref)).toEqual(ref);
    expect(normRef({ ...ref, side: 1200 })).toEqual({ ...ref, side: 1200 });
    expect(normRef({ ...ref, up: -5, side: 'x' })).toEqual({ pts: ref.pts, w: 800, h: 2000 });
    expect(normRef({ ...ref, pts: ref.pts.slice(0, 6) })).toBeUndefined();
    expect(normRef({ ...ref, w: 0 })).toBeUndefined();
    expect(normRef({ ...ref, w: Infinity })).toBeUndefined();
    expect(normRef(null)).toBeUndefined();
    expect(normRef({ ...ref, pts: [-4, 100.26, 3000, 100, 300, 800, 100, 800] })!.pts.slice(0, 3)).toEqual([0, 100.3, 1000]);
  });

  it('keeps the reference only on wall photos and removes it when saved without one', () => {
    expect(normPhotos([wall({ ref })])[0].ref).toEqual(ref);
    expect(normPhotos([wall({ tag: 'before', ref })])[0]).not.toHaveProperty('ref');
    const p = { ...sampleProject(), photos: [wall()] };
    const s = reducer(init({ list: [p], cur: p.id }), { t: 'photoTraces', id: 'w', traces: [], ref });
    expect(cur(s).photos![0].ref).toEqual(ref);
    expect(cur(reducer(s, { t: 'photoTraces', id: 'w', traces: [] })).photos![0]).not.toHaveProperty('ref');
  });
});
