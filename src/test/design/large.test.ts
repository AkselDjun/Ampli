import { afterEach, describe, expect, it } from 'vitest';
import { SIZE_KEY, readSize, setSize } from '../../ui/textSize';

const files = import.meta.glob<string>(['../../styles/tokens.css', '../../styles/large.css', '../../../index.html', '../../../calc/*.html'], { query: '?raw', import: 'default', eager: true });
const tokens = files['../../styles/tokens.css'];

const block = (start: string): Map<string, string> => {
  const i = tokens.indexOf(start);
  expect(i, start).toBeGreaterThanOrEqual(0);
  const body = tokens.slice(i + start.length, tokens.indexOf('}', i));
  return new Map([...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;}]+)/g)].map(m => [m[1], m[2].trim()]));
};

const lum = (h: string): number => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const light = block(':root{');
const dark = block(':root[data-theme="dark"]{');
const big = block(':root[data-size="l"]{');
const bigDark = block(':root[data-size="l"][data-theme="dark"]{');
const bigAuto = block(':root[data-size="l"]:not([data-theme="light"]){');

describe('turquoise dark theme', () => {
  const c = (k: string): string => {
    const v = dark.get(k) ?? (light.get(k) as string);
    const ref = /^var\((--[a-z0-9-]+)\)$/.exec(v);
    return ref ? c(ref[1]) : v;
  };

  it('keeps the action colour readable at 4.5:1 wherever it carries text', () => {
    for (const bg of ['--bg', '--surface', '--surface-2', '--field', '--accent-soft', '--ok-soft', '--warn-soft', '--bad-soft', '--ty-light-soft', '--ty-socket-soft', '--ty-power-soft']) expect(ratio(c('--accent'), c(bg)), bg).toBeGreaterThanOrEqual(4.5);
    for (const [k, bg] of [['--accent-ink', '--accent'], ['--accent-ink', '--accent-hover'], ['--row-on-ink', '--row-on'], ['--pn-sel-ink', '--pn-sel'], ['--toast-link', '--toast'], ['--ty-light-ink', '--ty-light-soft']]) expect(ratio(c(k), c(bg)), k + ' on ' + bg).toBeGreaterThanOrEqual(4.5);
  });

  it('outlines the selected group in the dark theme and fills it in the light one', () => {
    expect(c('--row-on')).toBe(c('--accent-soft'));
    expect(c('--row-on-line')).toBe(c('--accent'));
    expect(light.get('--row-on')).toBe('var(--accent)');
    expect(light.get('--row-on-ink')).toBe('var(--accent-ink)');
  });
});

describe('large mode', () => {
  afterEach(() => setSize('m'));

  it('makes text at least 15 px and controls at least 56 px', () => {
    for (const k of ['--t-2xs', '--t-xs', '--t-sm', '--t-base', '--t-l', '--field-fs']) expect(parseInt(big.get(k) as string, 10), k).toBeGreaterThanOrEqual(15);
    for (const k of ['--tap', '--field-h', '--field-h-s']) expect(parseInt(big.get(k) as string, 10), k).toBeGreaterThanOrEqual(56);
  });

  it('keeps text at 7:1 on every page background in both themes', () => {
    const themes = [new Map([...light, ...big]), new Map([...light, ...dark, ...big, ...bigDark])];
    for (const t of themes) {
      const c = (k: string) => t.get(k) as string;
      for (const bg of ['--bg', '--surface', '--surface-2', '--field']) for (const k of ['--ink', '--ink-2', '--accent', '--ok', '--warn', '--bad']) expect(ratio(c(k), c(bg)), k + ' on ' + bg + ' ' + c(k)).toBeGreaterThanOrEqual(7);
      for (const [k, bg] of [['--ok', '--ok-soft'], ['--warn', '--warn-soft'], ['--bad', '--bad-soft'], ['--accent', '--accent-soft'], ['--accent-ink', '--accent']]) expect(ratio(c(k), c(bg)), k + ' on ' + bg).toBeGreaterThanOrEqual(7);
    }
  });

  it('uses the same colours for the system dark theme and the forced one', () => {
    expect([...bigAuto]).toEqual([...bigDark]);
  });

  it('never enlarges printed documents', () => {
    const at = tokens.indexOf(':root[data-size="l"]{');
    expect(tokens.lastIndexOf('@media screen{', at)).toBeGreaterThan(tokens.indexOf(':root[data-theme="dark"]{'));
    expect(files['../../styles/large.css'].trimStart().startsWith('@media screen{')).toBe(true);
  });

  it('is applied before the first paint on every page', () => {
    const pages = Object.entries(files).filter(([f]) => f.endsWith('.html'));
    expect(pages.length).toBeGreaterThan(5);
    for (const [f, html] of pages) expect(html, f).toContain("localStorage.getItem('" + SIZE_KEY + "')==='l'");
  });

  it('is remembered on the device and switched off without a trace', () => {
    setSize('l');
    expect(document.documentElement.dataset.size).toBe('l');
    expect(readSize()).toBe('l');
    setSize('m');
    expect(document.documentElement.dataset.size).toBeUndefined();
    expect(localStorage.getItem(SIZE_KEY)).toBeNull();
  });
});
