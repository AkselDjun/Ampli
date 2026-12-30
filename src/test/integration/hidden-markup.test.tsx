import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { calcAll } from '../../core/calc';
import type { Markup } from '../../core/links';
import { normProject } from '../../core/project';
import { priceBook } from '../../core/refprices';
import { SHARE_VERSION, packEstimate, unpackEstimate } from '../../core/share';
import type { EstimateShare } from '../../core/share';
import { buildSpec } from '../../core/spec';
import { PERKS, tierEstimates, tierPriceNames, tierPrices, tierSales } from '../../core/tiers';
import type { Project } from '../../core/types';
import { EstimateView } from '../../ui/EstimateView';
import { sampleProject } from '../demo';

const MARKUP: Markup = [10, 20, 30];
const p = normProject({ ...sampleProject(), sample: false, id: 'p' }, true) as Project;
const book = priceBook([...buildSpec(calcAll(p.lines, p.cfg, p)).map(i => i.name), ...tierPriceNames(p)], {}, {}, { ref: true, region: 'minsk' }, '');
const link = (mk: Markup): string => {
  const [prices, safe, max] = tierPrices(book.prices, mk);
  return packEstimate({ p, prices, labor: book.labor, company: '', contacts: '', at: 1, ref: 'p', tiers: [safe, max] });
};
const open = (text: string): EstimateShare => unpackEstimate(text) as EstimateShare;
const legacy = (o: object): string => {
  let s = '';
  deflateSync(strToU8(JSON.stringify(o))).forEach(c => { s += String.fromCharCode(c); });
  return SHARE_VERSION + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const rawOf = (text: string): Record<string, unknown> => JSON.parse(strFromU8(inflateSync(Uint8Array.from(atob(text.slice(SHARE_VERSION.length).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))));
const totals = (e: EstimateShare): number[] => tierSales(e.p, [e.prices, ...(e.tiers ?? [{}, {}])], e.labor).map(t => t.total);
const mine = (mk: Markup): number[] => tierEstimates(p, book.prices, book.labor, mk).map(t => t.total);

afterEach(cleanup);

describe('markup stays with the master', () => {
  it('puts neither the percentages nor the purchase prices in the link', () => {
    const raw = rawOf(link(MARKUP));
    expect(raw.tiers).toBeUndefined();
    expect(JSON.stringify(raw)).not.toContain('[10,20,30]');
    const name = Object.keys(book.prices).find(n => book.prices[n] > 5) as string;
    expect((raw.prices as Record<string, number>)[name]).toBeCloseTo(book.prices[name] * 1.1, 2);
  });

  it('gives the client the same sums as the master sees', () => {
    expect(totals(open(link(MARKUP)))).toEqual(mine(MARKUP));
    expect(totals(open(link([0, 0, 0])))).toEqual(mine([0, 0, 0]));
    expect(totals(open(link([30, 20, 10])))).toEqual(mine([30, 20, 10]));
  });

  it('shows the client the class of devices but not the markup', () => {
    render(<EstimateView data={open(link(MARKUP))} onClose={() => undefined} />);
    expect(document.querySelectorAll('.tier')).toHaveLength(3);
    expect(document.body.textContent).toContain(PERKS.brand);
    expect(document.body.textContent).not.toMatch(/наценк/i);
  });

  it('opens old links with percentages with the same sums and without the markup', () => {
    const e = open(legacy({ p, prices: book.prices, labor: book.labor, at: 1, tiers: MARKUP }));
    expect(totals(e)).toEqual(mine(MARKUP));
    render(<EstimateView data={e} onClose={() => undefined} />);
    expect(document.body.textContent).not.toMatch(/наценк/i);
  });

  it('opens an old agreed link with the prices of the agreed variant', () => {
    const cab = { stage: 1, deal: { tier: 'safe', drop: [], total: 1, at: 1 }, orders: [], payee: '', pay: [] };
    const e = open(legacy({ p, prices: book.prices, labor: book.labor, at: 1, tiers: MARKUP, cab }));
    expect(e.tiers).toBeUndefined();
    expect(e.prices).toEqual(tierPrices(book.prices, MARKUP)[1]);
  });

  it('ignores broken variant prices', () => {
    expect(open(legacy({ p, prices: {}, up: 'x' })).tiers).toBeUndefined();
    expect(open(legacy({ p, prices: { a: 1 }, up: [{ a: -1, b: 'x' }, null] })).tiers).toEqual([{ a: 1 }, { a: 1 }]);
  });
});
