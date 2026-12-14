import { describe, expect, it } from 'vitest';
import { emptyLib, libReducer, normLib } from '../../store/lib';
import { MYDATA_KIND, libFile, libSummary, readLibFile } from '../../store/libfile';
import { defaultCfg, mkLine } from '../../core/templates';

const filled = () => {
  let l = normLib({ brand: { kind: 'ip', name: 'Ковалёв Андрей Сергеевич', phone: '+375 29 123-45-67' }, prices: { 'Автомат C16': 6.7 }, labor: { panel: 80 }, tiers: { on: true, markup: [0, 10, 20] }, shops: ['elektrika.by'], defs: { prot: 'rcbo' }, usage: { 'Чайник': { n: 3, at: 1 } } });
  l = libReducer(l, { t: 'addTpl', name: 'Однушка', cfg: defaultCfg(), lines: [mkLine('Свет', 'light', 10, [['Люстра', 100, 1]])] });
  return l;
};

describe('My data file', () => {
  it('writes everything except the appliance usage and reads it back', () => {
    const f = libFile(filled(), Date.UTC(2026, 11, 14));
    expect(f.name).toBe('ampli-moi-dannye-2026-12-14.json');
    const o = JSON.parse(f.text);
    expect(o).toMatchObject({ app: 'ampli', kind: MYDATA_KIND, version: 1 });
    expect(o.lib.usage).toBeUndefined();
    const back = readLibFile(o);
    expect(back?.brand.name).toBe('Ковалёв Андрей Сергеевич');
    expect(back?.prices).toEqual({ 'Автомат C16': 6.7 });
    expect(back?.templates[0].name).toBe('Однушка');
    expect(back?.defs).toEqual({ prot: 'rcbo' });
    expect(back?.usage).toEqual({});
    expect(back?.shops.map(x => x.site)).toEqual(['elektrika.by']);
    expect(back?.tiers.markup).toEqual([0, 10, 20]);
  });

  it('reads My data from a backup and rejects anything else', () => {
    expect(readLibFile({ app: 'ampli', kind: 'backup', version: 2, list: [], mydata: { brand: { name: 'Петров Пётр' } } })?.brand.name).toBe('Петров Пётр');
    expect(readLibFile({ app: 'ampli', kind: 'backup', version: 2, list: [] })).toBeNull();
    expect(readLibFile({ app: 'other', kind: MYDATA_KIND, lib: {} })).toBeNull();
    expect(readLibFile({ app: 'ampli', kind: MYDATA_KIND, version: 1 })).toBeNull();
    expect(readLibFile(null)).toBeNull();
    expect(readLibFile([1, 2])).toBeNull();
  });

  it('describes what the file holds', () => {
    expect(libSummary(filled())).toBe('ИП Ковалёв Андрей Сергеевич, 1 цена, 1 шаблон, 1 магазин');
    expect(libSummary(emptyLib())).toBe('пустой профиль');
  });

  it('replaces My data and keeps the usage of this device', () => {
    const here = normLib({ usage: { 'Бойлер': { n: 2, at: 1 } }, prices: { 'Старое': 1 } });
    const next = libReducer(here, { t: 'replaceLib', lib: readLibFile(JSON.parse(libFile(filled()).text)) as ReturnType<typeof emptyLib> });
    expect(next.prices).toEqual({ 'Автомат C16': 6.7 });
    expect(next.usage).toEqual(here.usage);
  });

  it('cleans a hostile file before it reaches My data', () => {
    const big = 'data:image/png;base64,' + 'A'.repeat(2_000_001);
    const prices = Object.fromEntries(Array.from({ length: 6000 }, (_, k) => ['П' + k, k]));
    const tpl = { id: 'x'.repeat(500), name: 'Т', cfg: { ...defaultCfg(), evil: '<script>' }, lines: [{ ...mkLine('Свет', 'light', 10, [['Люстра', 100, 1]]), evil: 1 }] };
    const l = readLibFile({ app: 'ampli', kind: MYDATA_KIND, lib: {
      brand: { kind: 'ip', name: 'Петров', logo: 'data:text/html,<script>alert(1)</script>', stamp: big, sign: 'javascript:alert(1)' },
      prices: { ...prices, ['К'.repeat(201)]: 1 },
      templates: [tpl, { name: 'без групп' }, null],
      shops: ['javascript:alert(1)', 'https://evil.by/path?q=1']
    } }) as ReturnType<typeof emptyLib>;
    expect(l.brand.logo).toBe('');
    expect(l.brand.stamp).toBe('');
    expect(l.brand.sign).toBe('');
    expect(Object.keys(l.prices).length).toBeLessThanOrEqual(5000);
    expect(Object.keys(l.prices).some(k => k.length > 200)).toBe(false);
    expect(l.templates).toHaveLength(1);
    expect(l.templates[0].id.length).toBeLessThanOrEqual(40);
    expect(JSON.stringify(l.templates[0])).not.toContain('evil');
    expect(l.shops.map(s => s.site)).toEqual(['evil.by']);
  });
});
