import { describe, expect, it } from 'vitest';

const code = import.meta.glob<string>(['../../**/*.{ts,tsx}', '!../../test/**'], { query: '?raw', import: 'default', eager: true });
const css = import.meta.glob<string>('../../styles/*.css', { query: '?raw', import: 'default', eager: true });
const styles = new Map(Object.entries(css).map(([f, t]) => [f.replace('../../', 'src/'), t]));
const src = new Map(Object.entries(code).map(([f, t]) => [f.replace('../../', 'src/'), t]));

const join = (from: string, spec: string): string => {
  const parts = from.split('/').slice(0, -1);
  for (const seg of spec.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
};
const resolve = (from: string, spec: string): string | null => {
  if (!spec.startsWith('.')) return null;
  const base = join(from, spec);
  return base.endsWith('.css') ? base : [base + '.ts', base + '.tsx'].find(f => src.has(f)) ?? null;
};

const classes = (text: string): string[] => [...text.matchAll(/\.([a-zA-Z][\w-]*-[\w-]*)/g)].map(m => m[1]);
const sheets = new Map<string, Set<string>>();
const sheet = (file: string): Set<string> => {
  const known = sheets.get(file);
  if (known) return known;
  const text = styles.get(file) ?? '';
  const own = new Set(classes(text));
  sheets.set(file, own);
  for (const m of text.matchAll(/@import '([^']+)'/g)) sheet(join(file, m[1])).forEach(c => own.add(c));
  return own;
};

function reach(entry: string): { files: Set<string>; css: Set<string> } {
  const files = new Set<string>();
  const css = new Set<string>();
  const go = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    for (const m of (src.get(file) ?? '').matchAll(/^import\s+(?!type\b)(?:[^;'"]*?from\s+)?['"]([^'"]+)['"]/gm)) {
      const next = resolve(file, m[1]);
      if (next?.endsWith('.css')) sheet(next).forEach(c => css.add(c));
      else if (next) go(next);
    }
  };
  go(entry);
  return { files, css };
}

const used = (text: string): string[] => [...text.matchAll(/className=(?:"([^"]+)"|\{((?:[^{}]|\{[^{}]*\})*)\})/g)]
  .flatMap(m => (m[1] ? [m[1]] : [...m[2].matchAll(/'([^']*)'/g)].map(x => x[1])))
  .flatMap(x => x.split(/\s+/));

const DRAWN_BY_HOST = 'src/ui/DevFace.tsx';
const OPTIONAL = new Set(['sc-hit', 'sc-box', 'pl-move', 'pl-mk-act', 'pl-split']);

describe('styles of lazy screens', () => {
  it('every lazy screen brings the styles of the classes it draws', () => {
    const first = reach('src/main.tsx');
    const styled = new Set([...styles].filter(([f]) => !f.endsWith('/print.css')).flatMap(([, t]) => classes(t)));
    const entries = new Set([...src].filter(([f]) => !/^src\/(account|calc)\//.test(f)).flatMap(([f, t]) => [...t.matchAll(/import\('([^']+)'\)/g)].map(m => resolve(f, m[1]))).filter((f): f is string => !!f?.endsWith('.tsx')));
    expect(entries.size).toBeGreaterThan(40);
    const lost = [...entries].flatMap(entry => {
      const own = reach(entry);
      return [...own.files].filter(f => f.endsWith('.tsx') && f !== DRAWN_BY_HOST && !first.files.has(f)).flatMap(f =>
        used(src.get(f) ?? '').filter(c => styled.has(c) && !OPTIONAL.has(c) && !own.css.has(c) && !first.css.has(c)).map(c => entry + ': ' + c + ' in ' + f));
    });
    expect([...new Set(lost)]).toEqual([]);
  });
});
