import { describe, expect, it } from 'vitest';
import { normApproval, normDeal, normNames, tierCfg, toggleName, workOpt } from '../../core/deal';
import { APPROVE_PREFIX, approvalUrl, hasLink, packApproval, readApprovalHash, unpackApproval } from '../../core/links';
import { estimateUrl, packEstimate, unpackEstimate } from '../../core/share';
import { sampleProject } from '../../core/project';
import { estimate, buildSpec } from '../../core/spec';
import { calcAll } from '../../core/calc';
import { laborEstimate } from '../../core/labor';
import { defaultCfg } from '../../core/templates';

const ok = { ref: 'p-abc', name: 'Квартира на Притыцкого', tier: 'safe' as const, drop: ['УЗДП 1P+N 16 А', 'w:switch'], total: 3850.4, at: 1765000000000 };

describe('client approval link', () => {
  it('round-trips the choice through a short link without compression', () => {
    const u = approvalUrl(ok, 'https://akseldjun.github.io/Ampli/#e=v1.xxx');
    expect(u.startsWith('https://akseldjun.github.io/Ampli/' + APPROVE_PREFIX)).toBe(true);
    const data = readApprovalHash(u.slice(u.indexOf('#')));
    expect(data).not.toBeNull();
    expect(hasLink(u.slice(u.indexOf('#')))).toBe(true);
    expect(unpackApproval(data as string)).toEqual(ok);
  });

  it('keeps Cyrillic names intact', () => {
    expect(unpackApproval(packApproval({ ...ok, name: 'Дом в Ждановичах, ёлка' }))?.name).toBe('Дом в Ждановичах, ёлка');
  });

  it('rejects broken, oversized and hostile data', () => {
    expect(unpackApproval('')).toBeNull();
    expect(unpackApproval('не base64')).toBeNull();
    expect(unpackApproval('a'.repeat(7000))).toBeNull();
    expect(unpackApproval(btoa('{"ref":"x"}'))).toBeNull();
    expect(unpackApproval(packApproval({ ...ok, tier: 'gold' } as never))).toBeNull();
    expect(unpackApproval(packApproval({ ...ok, ref: '' }))).toBeNull();
    const bad = normApproval({ ...ok, total: -5, drop: [1, '', 'x'.repeat(500), 'a', 'a'] });
    expect(bad?.total).toBe(0);
    expect(bad?.drop).toEqual(['x'.repeat(120), 'a']);
  });

  it('normalises the stored deal', () => {
    expect(normDeal(null)).toBeUndefined();
    expect(normDeal({ tier: 'base', at: 0 })).toBeUndefined();
    expect(normDeal({ tier: 'max', at: 5, total: 1.234, drop: 'x' })).toEqual({ tier: 'max', at: 5, total: 1.23, drop: [] });
  });

  it('toggles optional positions without duplicates and with a cap', () => {
    expect(toggleName(undefined, 'Кабель', true)).toEqual(['Кабель']);
    expect(toggleName(['Кабель'], 'Кабель', true)).toEqual(['Кабель']);
    expect(toggleName(['Кабель', workOpt('switch')], 'Кабель', false)).toEqual(['w:switch']);
    expect(normNames(Array.from({ length: 80 }, (_, i) => 'п' + i))).toHaveLength(60);
  });

  it('applies the tier protection to the project configuration', () => {
    const c = defaultCfg();
    expect(tierCfg(c, 'base')).toBe(c);
    expect(tierCfg(c, 'safe')).toMatchObject({ vr: 'on', spd: 'on' });
    expect(tierCfg(c, 'max')).toMatchObject({ vr: 'on', spd: 'on', afdd: 'sock' });
    expect(tierCfg({ ...c, afdd: 'all' }, 'max').afdd).toBe('all');
  });
});

describe('estimate link carries optional positions and the project reference', () => {
  it('keeps opt and ref', () => {
    const p = { ...sampleProject(), opt: ['Шина PE (заземления)'] };
    const e = unpackEstimate(packEstimate({ p, prices: {}, labor: {}, company: '', contacts: '', at: 1, ref: p.id }));
    expect(e?.ref).toBe(p.id);
    expect(e?.p.opt).toEqual(['Шина PE (заземления)']);
    expect(estimateUrl({ p, prices: {}, labor: {}, company: '', contacts: '', at: 1 }, 'https://x/').includes('#e=')).toBe(true);
  });
});

describe('estimate without the dropped positions', () => {
  it('leaves dropped materials out of the total but keeps the row', () => {
    const a = calcAll(sampleProject().lines, sampleProject().cfg);
    const items = buildSpec(a);
    const prices = Object.fromEntries(items.map(i => [i.name, 10]));
    const full = estimate(items, prices);
    const cut = estimate(items, prices, new Set([items[0].name]));
    expect(cut.rows).toHaveLength(full.rows.length);
    expect(cut.rows[0].off).toBe(true);
    expect(cut.total).toBeCloseTo(full.total - (full.rows[0].sum ?? 0), 2);
  });

  it('sets a dropped work to zero quantity', () => {
    const a = calcAll(sampleProject().lines, sampleProject().cfg);
    const all = laborEstimate(a, { switch: 10 }, { switch: 5 });
    const cut = laborEstimate(a, { switch: 10 }, { switch: 5 }, new Set([workOpt('switch')]));
    expect(all.total - cut.total).toBe(50);
    expect(cut.rows.find(r => r.def.key === 'switch')?.qty).toBe(0);
  });
});
