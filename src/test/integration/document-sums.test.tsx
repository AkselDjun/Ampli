import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { isRoute, planRoutes } from '../../core/floorplan';
import { fmt } from '../../core/format';
import { gridLoad } from '../../core/grid';
import { oldVerdict } from '../../core/oldwire';
import type { SitePlan } from '../../core/planpoints';
import { rectAt } from '../../core/roomplan';
import type { Project } from '../../core/types';
import { roomViews } from '../../core/wallview';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { PrintDoc } from '../../ui/PrintDoc';
import type { PrintMode } from '../../ui/WorkSheet';
import { PROJECTS, cfg, line, project } from './flats';

const plain = (s: string | null | undefined): string => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');
const calc = (p: Project) => calcAll(p.lines, p.cfg, p);

function print(p: Project, mode: PrintMode): string {
  cleanup();
  render(<LibContext.Provider value={{ lib: emptyLib(), dispatch: () => undefined }}><PrintDoc p={p} a={calc(p)} mode={mode} /></LibContext.Provider>);
  return plain(document.querySelector('.printdoc')?.textContent);
}

afterEach(cleanup);


describe('документы проекта', () => {
  it('отопление и пищеприготовление в обращении в РЭС не больше расчётной нагрузки, частью которой названы', () => {
    const p = PROJECTS.house();
    const g = gridLoad(calc(p));
    expect(print(p, 'gegn')).toContain('расчётная нагрузка ' + plain(fmt(g.P, 1)) + ' кВт, из неё отопление');
    expect(g.heat + g.cook).toBeLessThanOrEqual(g.P);
  });

  it('трёхфазной группе не подходит старая двухпроводная линия', () => {
    const p = project({
      cfg: cfg({ supply: 3 }),
      lines: [{ ...line('a', 'Плита трёхфазная', 'power', 9, [['Электроплита', 7000, 1]]), phase: '3' }],
      old: { metal: 'al', sec: 2.5, pe: 'no', net: 'tnc', panel: 'fuse', ins: '', age: '', signs: [], obs: [] }
    });
    const a = calc(p);
    expect(a.rows[0].r.three).toBe(true);
    expect(oldVerdict(p.old, a).groups[0].fit).toBe(false);
  });

  it('в отчёте одна строка итога по смете, и доп. работы в неё входят', () => {
    const p = project({ market: undefined, lines: [line('a', 'Розетки', 'socket', 12, [['Чайник', 2000, 1]])], extras: [{ id: 'x', name: 'Вынос мусора', qty: 1, unit: 'шт', price: 100 }] });
    cleanup();
    render(<LibContext.Provider value={{ lib: { ...emptyLib(), prices: { 'Шина PE (заземления)': 4.45 } }, dispatch: () => undefined }}><PrintDoc p={p} a={calc(p)} mode="report" /></LibContext.Provider>);
    const totals = [...document.querySelectorAll('tfoot tr')].map(r => plain(r.textContent)).filter(t => t.startsWith('Итого'));
    expect(totals).toHaveLength(1);
  });

  it('штроба вдоль стен есть на чертежах обеих комнат, через которые идёт кабель', () => {
    const lines = [line('a', 'Стиральная машина', 'power', 9, [['Стиральная машина', 2100, 1]])];
    const plan: SitePlan = {
      way: 'wall',
      levels: [{
        id: 'lv', name: 'Квартира', ratio: 0.7, cal: [0, 0, 1000, 0, 10000], ceil: 2700, boxes: [], panels: [{ board: '', x: 105, y: 101 }],
        rooms: [{ id: 'h', name: 'Прихожая', at: rectAt([100, 100, 500, 300]) }, { id: 'w', name: 'Ванная', at: rectAt([512, 100, 800, 300]) }],
        gaps: [],
        pts: [{ id: 'p', k: 'o', line: 'a', x: 700, y: 101 }]
      }]
    };
    const r = planRoutes(plan, lines).get('a');
    expect(isRoute(r) && r.run.ch).toBeGreaterThan(7);
    const drawn = roomViews(plan, 0, lines).rooms.map(q => q.walls.some(w => w.cuts.some(c => c.h1 === c.h2 && c.x2 - c.x1 > 1000)));
    expect(drawn).toEqual([true, true]);
  });
});
