import { describe, expect, it } from 'vitest';
import type { Action, State } from '../../store/reducer';
import { cur, init, reducer } from '../../store/reducer';
import { removedLine } from '../../store/removed';
import { newProject } from '../../core/project';
import { blank, mkLine } from '../../core/templates';
import { blankLevel, planLens } from '../../core/floorplan';
import { placeNew, toPlan } from '../../core/furnish';
import { flatFor } from '../../core/flat3d';
import type { PlanRun, SitePlan } from '../../core/planpoints';

const RUN: PlanRun = { far: 3, br: [3, 1.2], s: 2, w: 0, l: 0, o: 0, box: true };

const start = (): State => {
  const p = newProject(blank(), 'Квартира');
  const lines = [{ ...mkLine('Розетки кухни', 'socket', 15, [['Чайник', 2000, 1]]), id: 'a', lenTyp: true as const }, { ...mkLine('Свет', 'light', 12, [['Люстра', 60, 2]]), id: 'b' }];
  return init({ list: [{ ...p, lines }], cur: p.id } as State);
};
const run = (s: State, ...as: Action[]): State => as.reduce(reducer, s);
const line = (s: State, id: string) => cur(s).lines.find(l => l.id === id)!;
const drawn = (): SitePlan => ({
  levels: [{ ...blankLevel('lv', 'Квартира', 10, 8), panels: [{ board: '', x: 0, y: 0 }], pts: [{ id: 'p1', k: 's', line: 'a', x: 500, y: 200 }, { id: 'p2', k: 's', line: 'a', x: 700, y: 200 }] }]
});
const place = (s: State, plan: SitePlan): State => run(s, { t: 'sitePlan', plan, lens: planLens(cur(s).plan, plan, cur(s).lines) });

describe('план в проекте', () => {
  it('перестановка мебели не трогает группы, поэтому стены 3D не строятся заново', () => {
    const plan = drawn();
    plan.levels[0].rooms = [{ id: 'r', name: 'Кухня', at: [0, 0, 600, 0, 600, 600, 0, 600] }];
    const s = place(start(), plan);
    const first = flatFor(cur(s).plan!, 0, cur(s).lines)!;
    const lv = cur(s).plan!.levels[0];
    const n = place(s, { levels: [{ ...lv, items: [toPlan(first, placeNew(first, 0, 'seat'))] }] });
    expect(cur(n).lines).toBe(cur(s).lines);
    const next = flatFor(cur(n).plan!, 0, cur(n).lines)!;
    expect(next.items).toHaveLength(1);
    expect(next.walls).toBe(first.walls);
  });

  it('точки на плане задают длину и отводы, длина перестаёт быть типовой', () => {
    const s = place(start(), drawn());
    expect(cur(s).plan?.levels[0].pts).toHaveLength(2);
    expect(line(s, 'a').len).toBeGreaterThan(5);
    expect(line(s, 'a').byPlan?.br).toHaveLength(2);
    expect(line(s, 'a').lenTyp).toBeUndefined();
    expect(line(s, 'b')).toMatchObject({ len: 12, name: 'Свет' });
    expect(line(s, 'b').byPlan).toBeUndefined();
  });

  it('когда трасса пропала, длина остаётся числом и снова считается типовой', () => {
    const s = place(start(), drawn());
    const len = line(s, 'a').len;
    const none = drawn();
    none.levels[0].pts = [];
    const n = place(s, none);
    expect(line(n, 'a').byPlan).toBeUndefined();
    expect(line(n, 'a').lenTyp).toBe(true);
    expect(line(n, 'a').len).toBe(len);
  });

  it('длина, вписанная вручную, важнее плана', () => {
    const s = run(place(start(), drawn()), { t: 'lineField', id: 'a', field: 'len', value: '21' });
    expect(line(s, 'a').len).toBe('21');
    expect(line(s, 'a').byPlan).toBeUndefined();
    const moved = drawn();
    moved.levels[0].pts[0].x = 300;
    expect(line(place(s, moved), 'a').len).toBe('21');
  });

  it('подтверждение длины не отвязывает группу от плана', () => {
    const s = run(place(start(), drawn()), { t: 'lineLenOk', id: 'a' });
    expect(line(s, 'a').byPlan).toBeDefined();
  });

  it('перенос в другой щиток отвязывает длину от плана', () => {
    const s = run(place(start(), drawn()), { t: 'addBoard' });
    const feed = cur(s).lines.find(l => l.feed)!;
    const n = run(s, { t: 'lineBoard', id: 'a', board: feed.id });
    expect(line(n, 'a').byPlan).toBeUndefined();
    expect(line(n, 'a').lenTyp).toBe(true);
  });

  it('удалённая группа возвращается вместе со своими точками', () => {
    const s = place(start(), drawn());
    const was = removedLine(s, 'a')!;
    const n = run(s, { t: 'delLine', id: 'a' }, { t: 'restoreLine', was });
    expect(cur(n).plan?.levels[0].pts).toHaveLength(2);
    expect(line(n, 'a').byPlan).toEqual(line(s, 'a').byPlan);
  });

  it('план удаляется целиком, посчитанные длины остаются как типовые', () => {
    const s = place(start(), drawn());
    const n = run(s, { t: 'sitePlan', lens: planLens(cur(s).plan, undefined, cur(s).lines) });
    expect(cur(n).plan).toBeUndefined();
    expect('plan' in cur(n)).toBe(false);
    expect(line(n, 'a').lenTyp).toBe(true);
  });

  it('чужие и неизвестные группы в плане отбрасываются', () => {
    const p = drawn();
    p.levels[0].pts.push({ id: 'x', k: 's', line: 'нет такой', x: 10, y: 10 });
    const s = run(start(), { t: 'sitePlan', plan: p, lens: { 'нет такой': { len: 5, run: RUN } } });
    expect(cur(s).plan?.levels[0].pts).toHaveLength(2);
    expect(cur(s).lines).toHaveLength(2);
  });

  it('группа, отделённая от посчитанной по плану, получает типовую длину', () => {
    const s0 = start();
    const two = { ...s0, list: s0.list.map(p => ({ ...p, lines: p.lines.map(l => (l.id === 'a' ? { ...l, apps: [...l.apps, { id: 'q', name: 'Духовой шкаф', w: 3000, n: 1 }] } : l)) })) };
    const s = run(place(two, drawn()), { t: 'splitLine', id: 'a', mode: 'largest' });
    const moved = cur(s).lines[1];
    expect(moved.byPlan).toBeUndefined();
    expect(moved.lenTyp).toBe(true);
  });

  it('возврат плана восстанавливает прежние длины, а не считает их заново', () => {
    const was = start();
    const p = cur(was);
    const s = run(place(was, drawn()), { t: 'planBack', project: p.id, plan: p.plan, lines: p.lines });
    expect(cur(s).plan).toBeUndefined();
    expect(line(s, 'a')).toMatchObject({ len: 15, lenTyp: true });
    expect(line(s, 'a').byPlan).toBeUndefined();
  });

  it('возврат плана не трогает длину, вписанную после правки, и новые группы', () => {
    const was = place(start(), drawn());
    const p = cur(was);
    const none = drawn();
    none.levels[0].pts = [];
    const s = run(place(was, none), { t: 'lineField', id: 'a', field: 'len', value: '21' }, { t: 'addLine', type: 'light' }, { t: 'planBack', project: p.id, plan: p.plan, lines: p.lines });
    expect(cur(s).plan?.levels[0].pts).toHaveLength(2);
    expect(line(s, 'a').len).toBe('21');
    expect(cur(s).lines).toHaveLength(3);
  });

  it('возврат плана после смены проекта меняет свой проект, а не открытый', () => {
    const was = place(start(), drawn());
    const p = cur(was);
    const other = { ...newProject(blank(), 'Другой'), id: 'other' };
    const s = run({ ...was, list: [...was.list, other] }, { t: 'sitePlan', plan: undefined, lens: { a: null } }, { t: 'openProject', id: 'other' }, { t: 'planBack', project: p.id, plan: p.plan, lines: p.lines });
    expect(cur(s).id).toBe('other');
    expect(cur(s).plan).toBeUndefined();
    const back = s.list.find(q => q.id === p.id);
    expect(back?.plan?.levels[0].pts).toHaveLength(2);
    expect(back?.lines[0].byPlan).toBeDefined();
  });

  describe('группы, созданные с плана', () => {
    const added = () => [{ ...mkLine('Розетки: Спальня', 'socket', 15, [['Телевизор', 150, 1]]), id: 'c', lenTyp: true as const }];
    const withNew = (s: State): { s: State; back: Action } => {
      const plan = drawn();
      plan.levels[0].pts.push({ id: 'p3', k: 's', line: 'c', x: 300, y: 300 });
      const add = added();
      const p = cur(s);
      return {
        s: run(s, { t: 'sitePlan', plan, add, lens: planLens(p.plan, plan, [...p.lines, ...add]) }),
        back: { t: 'planBack', project: p.id, plan: p.plan, lines: p.lines, drop: add }
      };
    };

    it('появляются вместе с точками и сразу получают длину с плана', () => {
      const { s } = withNew(start());
      expect(cur(s).lines.map(l => l.id)).toEqual(['a', 'b', 'c']);
      expect(cur(s).plan?.levels[0].pts.map(p => p.line)).toContain('c');
      expect(line(s, 'c').byPlan?.s).toBe(1);
    });

    it('в пустом проекте первая новая группа становится выбранной', () => {
      const p = newProject(blank(), 'Пусто');
      const s = init({ list: [{ ...p, lines: [] }], cur: p.id, sel: null } as State);
      expect(withNew(s).s.sel).toBe('c');
    });

    it('на трёх фазах новая группа встаёт на свободную фазу, готовые остаются на своих', () => {
      const base = start();
      const three: State = { ...base, list: base.list.map(q => ({ ...q, cfg: { ...q.cfg, supply: 3 }, lines: q.lines.map(l => ({ ...l, phase: 'L1' as const })) })) };
      const { s, back } = withNew(three);
      expect(cur(s).lines.map(l => l.phase)).toEqual(['L1', 'L1', 'L2']);
      expect(cur(run(s, back)).lines.map(l => l.phase)).toEqual(['L1', 'L1']);
    });

    it('«Вернуть» убирает новые группы вместе с точками', () => {
      const { s, back } = withNew(start());
      const n = run(s, { t: 'select', id: 'c' }, back);
      expect(cur(n).lines.map(l => l.id)).toEqual(['a', 'b']);
      expect(cur(n).plan).toBeUndefined();
      expect(n.sel).toBe('a');
    });

    it('«Вернуть» не удаляет новую группу, которую уже изменили', () => {
      const { s, back } = withNew(start());
      const n = run(s, { t: 'lineField', id: 'c', field: 'name', value: 'Розетки у кровати' }, back);
      expect(line(n, 'c')).toMatchObject({ name: 'Розетки у кровати', lenTyp: true });
    });
  });
});
