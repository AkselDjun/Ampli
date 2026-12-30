import { describe, expect, it } from 'vitest';
import { calcAll, cfgN } from '../../core/calc';
import { WORKS, WALLS, wallK, laborEstimate } from '../../core/labor';
import { REF_LABOR } from '../../core/refprices';
import { QUOTE_AREA, quote, quoteText, quoteTpl } from '../../core/quote';
import type { QuoteIn } from '../../core/quote';
import { defaultCfg } from '../../core/templates';
import { sample } from '../demo';

const base: QuoteIn = { house: false, rooms: 2, area: 60, elec: true, walls: 'brick', demolish: false, region: 'minsk' };

describe('new works', () => {
  it.each(['demolish', 'box', 'visit'])('has «%s» with a reference price and no automatic quantity', key => {
    expect(WORKS.some(w => w.key === key)).toBe(true);
    expect(REF_LABOR[key as keyof typeof REF_LABOR]).toBeGreaterThan(0);
    const a = calcAll(sample().lines, sample().cfg);
    expect(laborEstimate(a, undefined, {}).rows.find(r => r.def.key === key)?.auto).toBe(0);
  });
});

describe('wall material', () => {
  it('takes brick by default so saved estimates keep their sums', () => {
    expect(cfgN(defaultCfg()).walls).toBe('brick');
    expect(cfgN({ ...defaultCfg(), box: 'gkl' }).walls).toBe('brick');
    expect(cfgN({ ...defaultCfg(), box: 'gkl', walls: 'concrete' }).walls).toBe('concrete');
    expect(cfgN({ ...defaultCfg(), walls: 'mud' }).walls).toBe('brick');
  });

  it('lists four materials, brick being the base', () => {
    expect(WALLS.map(w => w.id)).toEqual(['gas', 'brick', 'concrete', 'gkl']);
    expect(wallK('brick')).toBe(1);
    expect(wallK('concrete')).toBeGreaterThan(wallK('brick'));
    expect(wallK('gas')).toBeLessThan(wallK('brick'));
    expect(wallK('gkl')).toBeLessThan(wallK('gas'));
  });

  it('multiplies chasing and mounting boxes for sockets and switches, not cable laying', () => {
    const s = sample();
    const prices = { chase: 10, socket: 20, switch: 10, cable: 3 };
    const brick = laborEstimate(calcAll(s.lines, s.cfg), { switch: 4 }, prices);
    const conc = laborEstimate(calcAll(s.lines, { ...s.cfg, walls: 'concrete' }), { switch: 4 }, prices);
    const row = (e: typeof brick, k: string) => e.rows.find(r => r.def.key === k)!;
    for (const k of ['chase', 'socket', 'switch']) {
      expect(row(conc, k).k).toBe(wallK('concrete'));
      expect(row(conc, k).sum).toBeCloseTo((row(brick, k).sum as number) * wallK('concrete'), 2);
    }
    expect(row(conc, 'cable').k).toBe(1);
    expect(row(conc, 'cable').sum).toBe(row(brick, 'cable').sum);
    expect(conc.total).toBeGreaterThan(brick.total);
  });
});

describe('quick quote', () => {
  it('picks the template by object and rooms', () => {
    expect(quoteTpl(false, 0)).toBe('studio');
    expect(quoteTpl(false, 1)).toBe('k1');
    expect(quoteTpl(false, 2)).toBe('k2');
    expect(quoteTpl(false, 5)).toBe('k3');
    expect(quoteTpl(true, 1)).toBe('house');
    expect(QUOTE_AREA.k2).toBe(60);
  });

  it('gives a range around materials and works at reference prices', () => {
    const q = quote(base);
    expect(q.tpl).toBe('k2');
    expect(q.materials).toBeGreaterThan(0);
    expect(q.works).toBeGreaterThan(0);
    expect(q.total).toBeCloseTo(q.materials + q.works, 2);
    expect(q.lo).toBeLessThan(q.total);
    expect(q.hi).toBeGreaterThan(q.total);
    expect(q.lo % 50).toBe(0);
    expect(q.hi % 50).toBe(0);
    expect(q.points).toBeGreaterThan(0);
  });

  it('grows with area, harder walls and demolition', () => {
    const q = quote(base);
    expect(quote({ ...base, area: 90 }).total).toBeGreaterThan(q.total);
    expect(quote({ ...base, walls: 'concrete' }).works).toBeGreaterThan(q.works);
    expect(quote({ ...base, walls: 'gas' }).works).toBeLessThan(q.works);
    expect(quote({ ...base, demolish: true }).works).toBeGreaterThan(q.works);
  });

  it('counts works cheaper outside Minsk and keeps materials', () => {
    const q = quote(base);
    const v = quote({ ...base, region: 'village' });
    expect(v.works).toBeLessThan(q.works);
    expect(v.materials).toBe(q.materials);
  });

  it('survives nonsense input', () => {
    const q = quote({ ...base, area: -5, rooms: Number.NaN });
    expect(Number.isFinite(q.total)).toBe(true);
    expect(q.total).toBeGreaterThan(0);
  });

  it('writes a message for the client that says it is preliminary', () => {
    const t = quoteText(base, quote(base));
    expect(t).toMatch(/BYN/);
    expect(t).toMatch(/2-комнатная квартира/);
    expect(t).toMatch(/60 м²/);
    expect(t).toMatch(/[Пп]редварительн/);
    expect(t).not.toMatch(/undefined|NaN/);
  });
});
