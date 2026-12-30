import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { calcAll } from '../../core/calc';
import { exportTables } from '../../core/export';
import { fmtQty } from '../../core/format';
import { autoQty, laborEstimate, unitQty } from '../../core/labor';
import { normProject } from '../../core/project';
import { refPrice } from '../../core/refprices';
import { packEstimate, unpackEstimate } from '../../core/share';
import type { EstimateShare } from '../../core/share';
import { buildSpec } from '../../core/spec';
import { mkLine } from '../../core/templates';
import type { Cfg, Line, Project } from '../../core/types';
import { weakCalc } from '../../core/weak';
import { LibContext } from '../../store/LibContext';
import { emptyLib } from '../../store/lib';
import { EstimateView } from '../../ui/EstimateView';
import { PrintDoc } from '../../ui/PrintDoc';
import { sampleProject } from '../demo';

const START = sampleProject();
const base = (o: Partial<Project> = {}): Project => normProject({ ...START, sample: false, market: { ref: true, region: 'minsk' }, ...o }, true) as Project;
const calc = (p: Project) => calcAll(p.lines, p.cfg, p);
const plain = (s: string | null | undefined): string => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');
const light = (len: number, o: Partial<Line> = {}): Line => ({ ...mkLine('Свет', 'light', len, [['Лампа', 100, 1]]), ...o });
const cfg = (o: Partial<Cfg>): Cfg => ({ ...START.cfg, ...o });
const print = (p: Project, mode: 'accept' | 'report', labor = {}) => render(<LibContext.Provider value={{ lib: { ...emptyLib(), labor }, dispatch: () => undefined }}><PrintDoc p={p} a={calc(p)} mode={mode} /></LibContext.Provider>);
const client = (o: Partial<EstimateShare>) => render(<EstimateView data={unpackEstimate(packEstimate({ p: base(), prices: {}, labor: {}, company: '', contacts: '', at: 1, ...o })) as EstimateShare} onClose={() => undefined} />);
const cells = (name: string): string[] => {
  const tr = Array.from(document.querySelectorAll('tbody tr')).find(r => Array.from(r.children).some(c => plain(c.textContent) === name));
  return Array.from(tr?.children ?? []).map(c => plain(c.textContent));
};
const num = (s: string): number => parseFloat(s.replace(/[^\d,]/g, '').replace(',', '.'));

afterEach(cleanup);

describe('price of a work on hard walls', () => {
  const p = base({ cfg: cfg({ walls: 'concrete' }) });
  const own = { chase: 3.33, socket: 7.77 };

  it('multiplies to the printed sum in every document', () => {
    laborEstimate(calc(p), undefined, own).rows.filter(r => r.sum !== null).forEach(r => expect(r.sum).toBeCloseTo((r.rate as number) * r.qty, 2));
    for (const mode of ['accept', 'report'] as const) {
      print({ ...p, market: undefined }, mode, own);
      const c = cells('Штроба').slice(-3);
      expect(num(c[0]) * num(c[1])).toBeCloseTo(num(c[2]), 2);
      cleanup();
    }
    const row = exportTables(calc(p), {}, own).find(t => t.name === 'Работы')?.rows.find(r => r[1] === 'Штроба') as number[];
    expect(row[2] * row[4]).toBeCloseTo(row[5], 2);
    client({ p, labor: own });
    const c = cells('Штроба').slice(-3);
    expect(num(c[0]) * num(c[1])).toBeCloseTo(num(c[2]), 2);
  });
});

describe('quantities', () => {
  it('keeps two decimals', () => {
    expect([2, 2.5, 2.25, 1200].map(q => plain(fmtQty(q)))).toEqual(['2', '2,5', '2,25', '1 200']);
    expect(unitQty(2.25, 'м')).toBe('2,25 м');
    const p = base({ extras: [{ id: 'x', name: 'Перенос', qty: 2.25, unit: 'шт', price: 100 }], work: { switch: 1.75 } });
    for (const mode of ['accept', 'report'] as const) {
      print(p, mode);
      expect(cells('Перенос').join()).toContain('2,25');
      expect(cells('Установка выключателя').join()).toContain('1,75');
      cleanup();
    }
  });

  it('adds exactly ten percent of spare length', () => {
    for (const [len, want] of [[50, 55], [60, 66], [100, 110], [110, 121]]) {
      const spec = buildSpec(calc(base({ lines: [light(len)] })));
      expect(spec.find(i => i.name.startsWith('ВВГ') && i.n !== null)?.n).toBe(want);
      expect(spec.find(i => i.name.startsWith('Труба'))?.n).toBe(want);
    }
    const w = weakCalc({ pts: [{ id: 'a', kind: 'lan', name: '', n: 1, len: 100 }], ont: false } as never);
    expect(buildSpec({ ...calc(base()), weak: w }).find(i => i.name.startsWith('Кабель UTP'))?.n).toBe(110);
  });
});

describe('what is already installed', () => {
  it('does not buy tube or duct for an existing cable', () => {
    for (const method of ['wall', 'open']) {
      const names = buildSpec(calc(base({ lines: [light(20, { have: ['cab'] })], cfg: cfg({ method }) }))).map(i => i.name);
      expect(names.filter(n => /^(Труба|Короб )/.test(n))).toEqual([]);
    }
  });

  it('buys ferrules for a new device on an existing cable but not for an untouched group', () => {
    const fer = (have: Line['have']) => buildSpec(calc(base({ lines: [light(20, { have })] }))).find(i => i.name === 'Наконечник НШВИ 1,5 мм²')?.n;
    expect(fer(['cab'])).toBe(4);
    expect(fer(['cab', 'dev'])).toBeUndefined();
  });

  it('does not charge for assembling existing devices', () => {
    const all = autoQty(calc(base({ lines: [light(20)] }))).module;
    expect(autoQty(calc(base({ lines: [light(20, { have: ['dev'] })] }))).module).toBe(all - 1);
    expect(autoQty(calc(base({ lines: [light(20)], cfg: cfg({ haveIn: 'on' }) }))).module).toBe(all - 2);
  });
});

describe('several shields and reference prices', () => {
  it('installs as many shields as it buys', () => {
    const lines = Array.from({ length: 80 }, (_, i) => light(10, { id: 'l' + i, prot: 'rcbo' }));
    const a = calc(base({ lines }));
    const n = buildSpec(a).find(i => i.name.startsWith('Щиток на'))?.n as number;
    expect(n).toBeGreaterThan(1);
    expect(autoQty(a).panel).toBe(n);
  });

  it('knows the price of plastic ducts', () => {
    const p = ['16×16', '25×16', '40×25'].map(s => refPrice('Короб пластиковый ' + s + ' мм'));
    expect(p.every(v => v !== null && v > 0)).toBe(true);
    expect([...p].sort((x, y) => (x as number) - (y as number))).toEqual(p);
  });
});

describe('works without a price', () => {
  it('stay visible to the client and in the report', () => {
    client({ labor: { chase: 5 } });
    expect(cells('Сборка щитка').join()).toContain('нет цены');
    expect(plain(document.body.textContent)).toMatch(/Для \d+ работы? не задана цена, они не входят в итог\./);
    cleanup();
    print({ ...base(), market: undefined }, 'report', { chase: 5 });
    expect(cells('Сборка щитка').slice(-1)).toEqual(['—']);
    expect(plain(document.body.textContent)).toMatch(/Для \d+ работы? не задана цена, они не входят в итог\./);
  });

  it('are not listed when the master gave no rates at all', () => {
    client({});
    expect(cells('Сборка щитка')).toEqual([]);
  });
});
