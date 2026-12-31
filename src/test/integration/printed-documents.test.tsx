import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import css from '../../styles/print.css?raw';
import { hiddenWorks } from '../../core/acts';
import { calcAll } from '../../core/calc';
import { dropSet } from '../../core/deal';
import { gridLoad } from '../../core/grid';
import { passportRows } from '../../core/passport';
import { normProject } from '../../core/project';
import { priceBook } from '../../core/refprices';
import { protocolLeaks } from '../../core/protocol';
import { reportText } from '../../core/report';
import { packEstimate, unpackEstimate } from '../../core/share';
import type { EstimateShare } from '../../core/share';
import { buildSpec } from '../../core/spec';
import { mkLine } from '../../core/templates';
import { projectTotals } from '../../core/totals';
import type { Cfg, Line, Meas, Project } from '../../core/types';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { DrawingA3 } from '../../ui/DrawingA3';
import { EstimateView } from '../../ui/EstimateView';
import { PrintDoc } from '../../ui/PrintDoc';
import { EstimateTab } from '../../ui/report/EstimateTab';
import { houseSample, sampleProject } from '../demo';

const START = sampleProject();
const base = (o: Partial<Project> = {}): Project => normProject({ ...START, sample: false, ...o }, true) as Project;
const calc = (p: Project) => calcAll(p.lines, p.cfg, p);
const cfg = (o: Partial<Cfg>): Cfg => ({ ...START.cfg, ...o });
const plain = (s: string | null | undefined): string => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');
const text = (): string => plain(document.body.textContent);
const inLib = (el: React.ReactElement) => render(<LibContext.Provider value={{ lib: emptyLib(), dispatch: () => undefined }}>{el}</LibContext.Provider>);
const print = (p: Project, mode: Parameters<typeof PrintDoc>[0]['mode']) => inLib(<PrintDoc p={p} a={calc(p)} mode={mode} />);
const sock = (name: string, o: Partial<Line> = {}): Line => ({ ...mkLine(name, 'socket', 10, [['Чайник', 2200, 1]]), ...o });

afterEach(cleanup);

describe('printed report', () => {
  it('names every shield when one is not enough', () => {
    const p = base({ lines: Array.from({ length: 70 }, (_, i) => sock('Розетки ' + i)) });
    const n = buildSpec(calc(p)).find(i => i.name.startsWith('Щиток на'))?.n as number;
    expect(n).toBeGreaterThan(1);
    print(p, 'report');
    expect(text()).toMatch(new RegExp(' ' + n + ' щит(ка|ков) на ' + calc(p).size + ' мод'));
  });

  it('keeps its captions apart from the shield dashboard styles', () => {
    print(base(), 'report');
    expect(document.querySelectorAll('.printdoc .pd-k')).toHaveLength(0);
    expect(document.querySelectorAll('.printdoc .pd-lb').length).toBeGreaterThan(0);
  });

  it('prints a table total once and the diagram with its heading on one page', () => {
    expect(css).toContain('.printdoc tfoot{display:table-row-group}');
    print(base(), 'report');
    const keep = document.querySelector('.printdoc .pd-keep') as HTMLElement;
    expect(keep.querySelector('h2')?.textContent).toBe('Схема щитка');
    expect(keep.querySelector('svg')).not.toBeNull();
    expect(css).toMatch(/\.pd-keep\{break-inside:avoid/);
  });

  it('shows the real phase of a single-phase group', () => {
    const p = base({ cfg: cfg({ supply: 3 }), lines: [sock('Розетки', { phase: '3' })] });
    expect(reportText(p, calc(p))).toContain('Г1 Розетки [L1]:');
    print(p, 'report');
    expect(Array.from(document.querySelectorAll('.printdoc td')).map(t => t.textContent)).toContain('L1');
    expect(Array.from(document.querySelectorAll('.printdoc svg text')).map(t => t.textContent)).not.toContain('3');
    cleanup();
    render(<DrawingA3 p={p} a={calc(p)} company="" />);
    expect(Array.from(document.querySelectorAll('svg text')).map(t => t.textContent)).toContain('L1');
  });
});

describe('act of hidden works', () => {
  it('names the object', () => {
    print(base(), 'hidden');
    expect(text()).toContain('электрических сетей квартиры');
    cleanup();
    print(base({ cfg: cfg({ obj: 'house' }) }), 'hidden');
    expect(text()).toContain('электрических сетей жилого дома');
  });

  it('counts points set by hand', () => {
    const p = base({ work: { socket: 30, switch: 9, light: 5 } });
    expect(hiddenWorks(calc(p), p.work).join()).toContain('выводы светильников, 44 шт');
    print(p, 'hidden');
    expect(text()).toContain('44 шт');
  });

  it('refers to the same drawing code whatever day it is printed', () => {
    const p = base({ created: new Date(2026, 10, 5).getTime() });
    print(p, 'hidden');
    expect(text()).toContain('ЭМ-20261105');
    cleanup();
    render(<DrawingA3 p={p} a={calc(p)} company="" />);
    expect(text()).toContain('ЭМ-20261105');
  });
});

describe('protocol', () => {
  const m = (name: string, meas?: Partial<Meas>) => sock(name, { zone: 'Кухня', ...(meas ? { meas: meas as Meas } : {}) });

  it('states the limits it checks', () => {
    print(base(), 'proto');
    expect(text()).toContain('20×In для кривой D');
    expect(text()).toContain('не более 300 мс');
  });

  it('sums the leakage of the groups under one RCD', () => {
    const p = base({ cfg: cfg({ prot: 'rcd' }), lines: [m('Розетки 1', { leak: 6 }), m('Розетки 2', { leak: 6 }), m('Розетки 3')] });
    expect(protocolLeaks(calc(p))).toMatchObject([{ zone: 'Кухня', sum: 12, lim: 10, n: 2, of: 3, ok: false }]);
    print(p, 'proto');
    expect(text()).toContain('УЗО «Кухня» 30 мА: 12,0 мА при допуске 10,0 мА, измерено групп 2 из 3. Не соответствует');
  });

  it('says nothing about a sum when leakage was not measured', () => {
    expect(protocolLeaks(calc(base({ lines: [m('Розетки 1'), m('Розетки 2')] })))).toEqual([]);
  });
});

describe('general sockets and passport', () => {
  const gen = sock('Розетки', { apps: [], sockets: 14, perSocket: 300 });

  it('counts the socket load in the passport and in the grid request', () => {
    const a = calc(base({ lines: [gen] }));
    expect(passportRows(a)[0].totalW).toBe(4200);
    expect(gridLoad(a).receivers).toEqual([{ name: 'Розетки общего пользования', n: 14, kw: 4.2 }]);
  });

  it('names only appliances that really overload the group together', () => {
    const three = sock('Кухня', { apps: mkLine('', 'socket', 1, [['Чайник', 1500, 1], ['Утюг', 1400, 1], ['Фен', 1300, 1]]).apps });
    const r = passportRows(calc(base({ lines: [{ ...three, dev: { In: 16 } }] })))[0];
    expect(1500 + 1400).toBeLessThan(r.capW);
    expect(r.together).toBe('Чайник, Утюг и Фен');
  });
});

describe('small things', () => {
  it('declines modules and counts only priced positions', () => {
    const lines = Array.from({ length: 40 }, (_, i) => sock('Г' + i, { id: 'l' + i, prot: 'rcbo' }));
    const p = base({ lines });
    const size = calc(p).size;
    render(<EstimateView data={unpackEstimate(packEstimate({ p, prices: {}, labor: {}, company: '', contacts: '', at: 1 })) as EstimateShare} onClose={() => undefined} />);
    expect(text()).toContain('2 щитка на ' + size + ' модуля');
    cleanup();
    inLib(<EstimateTab p={base({ market: { ref: true } })} a={calc(base())} dispatch={() => undefined} onShop={() => undefined} onCompare={() => undefined} onAdd={() => undefined} />);
    const strip = plain(screen.getByRole('region', { name: 'Итог сметы' }).textContent);
    const got = strip.match(/Цены(\d+) из (\d+) позиц\S+?ориентировочно: (\d+) поз/) as RegExpMatchArray;
    expect(got[3]).toBe(got[1]);
  });

  it('keeps the agreed sum of the house sample equal to its own estimate', () => {
    const h = houseSample();
    const a = calcAll(h.lines, h.cfg, h);
    const b = priceBook(buildSpec(a).map(i => i.name), {}, {}, h.market, h.address);
    const now = projectTotals(a, h, b.prices, b.labor).total;
    expect(dropSet(h.deal).size).toBe(2);
    expect(h.market?.ref).toBe(true);
    expect(now).toBeGreaterThan(h.deal?.total as number);
    expect(now - (h.deal?.total as number)).toBeLessThan(now * 0.15);
    expect(h.sent?.total).toBeGreaterThan(h.deal?.total as number);
  });
});
