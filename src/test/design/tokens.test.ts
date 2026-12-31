import { PAINTS } from '../../core/flatpen';
import { describe, expect, it } from 'vitest';

const files = import.meta.glob<string>(['../../**/*.{ts,tsx,css}', '!../../test/**'], { query: '?raw', import: 'default', eager: true });
const tokens = files['../../styles/tokens.css'];
const core = new Set(['../../styles/app.css', '../../styles/print.css', ...[...files['../../styles/app.css'].matchAll(/@import '\.\/([\w-]+\.css)'/g)].map(m => '../../styles/' + m[1])]);
const app = [...core].filter(f => !f.endsWith('/tokens.css')).map(f => files[f]).join('\n');
const runtime = new Set(['--rc', '--z', '--i', '--cols', '--arrow', '--at', '--room', '--n', '--o', '--u', '--h', '--pop', '--sh', '--sy', '--kz-safe', '--toast-top', '--toast-lift']);

const decls = (css: string): Map<string, string> => {
  const out = new Map<string, string>();
  for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;}]+)/g)) out.set(m[1], m[2].trim());
  return out;
};

const blockAfter = (css: string, start: string): string => {
  const i = css.indexOf(start);
  expect(i).toBeGreaterThanOrEqual(0);
  const from = css.indexOf('{', i + start.length - 1) + 1;
  let depth = 1;
  let j = from;
  while (depth > 0 && j < css.length) {
    if (css[j] === '{') depth++;
    if (css[j] === '}') depth--;
    j++;
  }
  return css.slice(from, j - 1);
};

const sheetsAll = Object.entries(files).filter(([f]) => f.endsWith('.css'));

const dropBlocks = (css: string, head: string): string => {
  let out = css;
  for (let i = out.indexOf(head); i >= 0; i = out.indexOf(head)) {
    let j = out.indexOf('{', i) + 1;
    for (let depth = 1; depth > 0 && j < out.length; j++) {
      if (out[j] === '{') depth++;
      if (out[j] === '}') depth--;
    }
    out = out.slice(0, i) + out.slice(j);
  }
  return out;
};

describe('design tokens', () => {
  const light = decls(blockAfter(tokens, ':root{'));
  const darkMedia = decls(blockAfter(tokens, ':root:not([data-theme="light"]){'));
  const darkAttr = decls(blockAfter(tokens, ':root[data-theme="dark"]{'));

  it('keeps the system dark theme and the forced dark theme identical', () => {
    expect([...darkMedia.entries()]).toEqual([...darkAttr.entries()]);
    expect(darkMedia.size).toBeGreaterThan(20);
  });

  it('only overrides tokens that exist in the light theme', () => {
    for (const k of darkMedia.keys()) expect(light.has(k), k).toBe(true);
  });

  it('lifts the selected segment above its track in both themes', () => {
    const lum = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).reduce((a, v) => a + v, 0);
    expect(lum(light.get('--seg-on') as string)).toBeGreaterThan(lum(light.get('--surface-2') as string));
    expect(lum(darkMedia.get('--seg-on') as string)).toBeGreaterThan(lum(darkMedia.get('--surface-2') as string));
    expect(app).toContain('.seg input:checked+span{background:var(--seg-on)');
  });

  it('defines every custom property the app uses', () => {
    const defined = new Set([...light.keys(), ...decls(app).keys(), ...runtime]);
    const missing = new Set<string>();
    for (const [f, text] of Object.entries(files)) {
      for (const m of text.matchAll(/var\(\s*(--[a-z0-9-]+)/g)) if (!defined.has(m[1])) missing.add(`${m[1]} in ${f}`);
    }
    expect(Object.keys(files).length).toBeGreaterThan(50);
    expect([...missing]).toEqual([]);
  });

  it('declares no token that nothing uses', () => {
    const own = tokens.replace(/(--[a-z0-9-]+)\s*:/g, ':');
    const others = Object.entries(files).filter(([f]) => !f.endsWith('/tokens.css')).map(([, t]) => t).join('\n') + own + PAINTS.map(p => '--v3-' + p).join('\n') + ' --v3-furn --v3-sky --v3-dusk --v3-ground';
    const unused = [...light.keys()].filter(k => !new RegExp(k + '(?![a-z0-9-])').test(others));
    expect(unused).toEqual([]);
  });

  it('gives every type size and radius one name', () => {
    for (const prefix of ['--t-', '--r-']) {
      const vals = [...light.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => v);
      expect(new Set(vals).size, prefix).toBe(vals.length);
    }
  });

  it('keeps warning marks apart from the brown phase L1 in both themes', () => {
    const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const gap = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
    expect(gap(light.get('--warn-mark') as string, light.get('--l1') as string)).toBeGreaterThan(60);
    expect(gap(darkMedia.get('--warn-mark') as string, darkMedia.get('--l1') as string)).toBeGreaterThan(60);
    for (const sel of ['.tile-b i.warn', '.meter i.warn', '.gl-bar i.warn']) expect(app).toContain(sel + '{background:var(--warn-mark)');
  });

  it('keeps every z-index on the token scale in the right order', () => {
    const css = Object.entries(files).filter(([f]) => f.endsWith('.css') && !f.endsWith('/tokens.css')).map(([, t]) => t).join('\n');
    expect([...css.matchAll(/z-index:\s*([^;}]+)/g)].map(m => m[1].trim()).filter(v => !/^var\(--z-[a-z0-9-]+\)$/.test(v))).toEqual([]);
    const z = (k: string) => Number(light.get('--z-' + k));
    const order = ['local-3', 'page', 'bar', 'tabs', 'fab', 'peek', 'open', 'sheet', 'tip', 'hint', 'toast', 'skip', 'tour', 'lock'];
    for (let i = 1; i < order.length; i++) expect(z(order[i]), order[i]).toBeGreaterThan(z(order[i - 1]));
  });

  it('keeps raw colors out of component styles', () => {
    expect(app.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
  });

  it('keeps raw colors and own tokens out of every feature stylesheet', () => {
    const sheets = Object.entries(files).filter(([f]) => f.endsWith('.css') && !core.has(f));
    expect(sheets.map(([f]) => f)).toContain('../../styles/onboarding.css');
    for (const [f, css] of sheets) {
      expect(css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [], f).toEqual([]);
      expect([...decls(css).keys()].filter(k => !runtime.has(k)), f).toEqual([]);
    }
  });

  it('declares no token in component styles', () => {
    expect([...decls(app).keys()].filter(k => !runtime.has(k))).toEqual([]);
  });
  it('shows hover states only to a mouse or a trackpad', () => {
    expect(files['../../styles/media.css']).toContain('@custom-media --mouse (hover:hover) and (pointer:fine);');
    for (const [f, css] of sheetsAll.filter(([n]) => !n.endsWith('/media.css'))) expect(dropBlocks(css, '@media (--mouse)').match(/[^\n{}]*:hover[^{]*/g) ?? [], f).toEqual([]);
  });

  it('takes every transition and animation time from the duration tokens', () => {
    for (const [f, css] of sheetsAll) {
      if (f.endsWith('/tokens.css') || f.endsWith('/base.css')) continue;
      const raw = [...css.matchAll(/(?:transition|animation)(?:-duration)?\s*:\s*([^;}]+)/g)]
        .map(m => m[1])
        .filter(v => !/infinite/.test(v))
        .filter(v => /(?:^|[\s,(])\.?\d[\d.]*m?s\b/.test(v.replace(/var\([^)]*\)/g, '')));
      expect(raw, f).toEqual([]);
    }
  });

  it('presses every button with the same scale', () => {
    for (const [f, css] of sheetsAll) {
      const presses = [...css.matchAll(/:active[^{]*\{[^}]*transform\s*:\s*scale\(([^)]*\)?)\)/g)].map(m => m[1]);
      expect(presses.filter(v => v !== 'var(--press)'), f).toEqual([]);
    }
  });

  it('stops every animation and transition when the system asks for less motion', () => {
    const base = files['../../styles/base.css'];
    const rule = blockAfter(base, '@media (prefers-reduced-motion:reduce){');
    for (const p of ['animation-duration', 'animation-iteration-count', 'transition-duration']) expect(rule).toContain(p);
  });
});
