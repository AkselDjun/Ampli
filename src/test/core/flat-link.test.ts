import { describe, expect, it } from 'vitest';
import type { Project } from '../../core/types';
import type { PlanGap, PlanLevel } from '../../core/planpoints';
import { flatOf } from '../../core/flat3d';
import { blankLevel } from '../../core/floorplan';
import { newProject, normProject } from '../../core/project';
import { addGap, gapSpan, isTall, moveGap, rectAt, setGap } from '../../core/roomplan';
import { packEstimate, packProject, slimPlan, unpackEstimate, unpackProject } from '../../core/share';
import { sample } from '../../core/templates';
import { fullProject } from '../integration/full';

const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({ ...blankLevel('lv', 'Квартира', 10, 10), rooms: [{ id: 'k', name: 'Кухня', at: rectAt([100, 100, 500, 400]) }], ...more });
const project = (): Project => {
  const p = newProject(sample(), 'Кирова 5');
  const [a, b] = p.lines;
  return { ...p, show3d: true, plan: {
    levels: [level({ img: 'ph-secret', panels: [{ board: '', x: 100, y: 200 }], pts: [{ id: 'p', k: 's', line: b.id, x: 300, y: 100, h: 1100, t: 'Чайник' }, { id: 'l', k: 'l', line: a.id, x: 300, y: 250 }], boxes: [{ line: b.id, x: 250, y: 150 }], gaps: [{ id: 'd', k: 'door', x: 500, y: 250, w: 80, v: true, h: 2000 }] })],
    way: 'wall', ways: { [b.id]: 'floor' }, loops: [b.id]
  } };
};
const packed = (p: Project) => packEstimate({ p, prices: {}, labor: {}, company: '', contacts: '', at: 1 });

describe('квартира в 3D в ссылке для заказчика', () => {
  it('без согласия мастера плана в ссылке нет', () => {
    const p = project();
    expect(slimPlan({ ...p, show3d: undefined })).toBeUndefined();
    expect(unpackEstimate(packed({ ...p, show3d: undefined }))?.p.plan).toBeUndefined();
    expect(unpackProject(packProject(p))?.plan).toBeUndefined();
  });

  it('без обведённых комнат показывать нечего', () => {
    const p = project();
    expect(slimPlan({ ...p, plan: { levels: [level({ rooms: undefined })] } })).toBeUndefined();
    expect(slimPlan({ ...p, plan: undefined })).toBeUndefined();
  });

  it('заказчик видит ту же квартиру: стены, точки, кабель, а снимка плана в ссылке нет', () => {
    const p = project();
    const q = unpackEstimate(packed(p))?.p as Project;
    expect(q.plan?.levels[0].img).toBeUndefined();
    const [mine, his] = [flatOf(p.plan!, 0, p.lines)!, flatOf(q.plan!, 0, q.lines)!];
    expect(his.walls).toEqual(mine.walls.map(w => ({ ...w, cuts: w.cuts.map(c => ({ ...c, lines: c.lines.map(id => q.lines[p.lines.findIndex(l => l.id === id)].id) })) })));
    expect(his.marks.map(m => [m.k, m.at, m.t, q.lines.findIndex(l => l.id === m.line)])).toEqual(mine.marks.map(m => [m.k, m.at, m.t, p.lines.findIndex(l => l.id === m.line)]));
    expect(his.cables.map(c => c.pts)).toEqual(mine.cables.map(c => c.pts));
    expect(q.plan?.ways).toEqual({ [q.lines[1].id]: 'floor' });
    expect(q.plan?.loops).toEqual([q.lines[1].id]);
  });

  it('проект с подщитком сохраняет его место, удалённые группы не уходят', () => {
    const p = { ...fullProject(), show3d: true as const };
    const q = unpackEstimate(packed(p))?.p as Project;
    const board = q.lines.findIndex(l => l.feed);
    expect(q.plan?.levels[0].panels.map(x => x.board)).toEqual(['', q.lines[board].id]);
    const gone = { ...project() };
    gone.plan = { ...gone.plan!, levels: [{ ...gone.plan!.levels[0], pts: [{ id: 'z', k: 's', line: 'gone', x: 1, y: 1 }], panels: [{ board: 'gone', x: 1, y: 1 }] }], ways: { gone: 'floor' }, loops: ['gone'] };
    expect(slimPlan(gone)).toMatchObject({ levels: [{ pts: [], panels: [] }], ways: {}, loops: [] });
  });

  it('флажок хранится в проекте', () => {
    const p = normProject(JSON.parse(JSON.stringify(project())), true);
    expect(p?.show3d).toBe(true);
    expect(normProject({ ...JSON.parse(JSON.stringify(project())), show3d: 'да' }, true)?.show3d).toBeUndefined();
  });
});

describe('высота дверей и окон', () => {
  const door: PlanGap = { id: 'd', k: 'door', x: 500, y: 250, w: 80, v: true };
  const win: PlanGap = { id: 'w', k: 'win', x: 300, y: 100, w: 140 };

  it('типовая, пока не вписана, и не выше потолка', () => {
    expect(gapSpan(door, 2700)).toEqual([0, 2100]);
    expect(gapSpan(win, 2700)).toEqual([900, 2300]);
    expect(gapSpan({ ...win, h: 2000, b: 0 }, 2700)).toEqual([0, 2000]);
    expect(gapSpan({ ...win, h: 9000, b: 5000 }, 2500)).toEqual([2200, 2500]);
    expect([isTall(door), isTall({ ...door, h: 2000 }), isTall({ ...win, h: 1500 }), isTall({ ...win, h: 1500, b: 800 })]).toEqual([false, true, false, true]);
  });

  it('остаётся при переносе и смене ширины, сбрасывается при смене вида', () => {
    let lv = addGap(addGap(level(), win), door);
    const get = (id: string) => lv.gaps?.find(g => g.id === id);
    lv = setGap(setGap(lv, 'w', { h: 1600 }), 'w', { b: 700 });
    expect(get('w')).toMatchObject({ h: 1600, b: 700 });
    lv = moveGap(setGap(lv, 'w', { w: 100 }), 'w', 250, 100);
    expect(get('w')).toMatchObject({ h: 1600, b: 700, w: 100 });
    lv = setGap(lv, 'w', { b: null });
    expect(get('w')?.b).toBeUndefined();
    expect(get('w')?.h).toBe(1600);
    lv = setGap(lv, 'w', { k: 'door' });
    expect(get('w')).toMatchObject({ k: 'door' });
    expect(get('w')?.h).toBeUndefined();
  });
});
