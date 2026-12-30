import { existsSync, readdirSync, readFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const dir = 'dist/assets';
const budget = { js: 100 * 1024, scene: 145 * 1024, css: 28 * 1024, initial: 227 * 1024, total: 1254 * 1024, fonts: 60 * 1024, calc: 20 * 1024, account: 64 * 1024 };

const html = readFileSync('dist/index.html', 'utf8');
const initialFiles = new Set(
  [...html.matchAll(/<(?:script[^>]+src|link[^>]+href)="\.\/assets\/([^"]+\.(?:js|css))"/g)].map(m => m[1])
);

const calcDir = 'dist/calc';
const calcRefs = existsSync(calcDir)
  ? new Set(readdirSync(calcDir).filter(f => f.endsWith('.html')).flatMap(f => [...readFileSync(join(calcDir, f), 'utf8').matchAll(/(?:src|href)="\.\.\/assets\/([^"]+\.(?:js|css))"/g)].map(m => m[1])))
  : new Set();
const appRefs = new Set([...html.matchAll(/(?:src|href)="\.\/assets\/([^"]+\.(?:js|css))"/g)].map(m => m[1]));
const calcOnly = new Set([...calcRefs].filter(f => !appRefs.has(f)));

const refsOf = file => (existsSync(file) ? [...readFileSync(file, 'utf8').matchAll(/(?:src|href)="\.\/assets\/([^"]+\.(?:js|css))"/g)].map(m => m[1]) : []);
const accountOnly = new Set(['dist/account.html', 'dist/privacy.html', 'dist/sync.html'].flatMap(refsOf).filter(f => !appRefs.has(f) && !calcRefs.has(f)));

const kb = n => `${(n / 1024).toFixed(1)} kB`;
const rows = readdirSync(dir)
  .filter(f => /\.(js|css)$/.test(f))
  .map(f => {
    const buf = readFileSync(join(dir, f));
    return { f, ext: f.endsWith('.css') ? 'css' : 'js', raw: buf.length, gz: gzipSync(buf, { level: 9 }).length, initial: initialFiles.has(f), calc: calcOnly.has(f), account: accountOnly.has(f) };
  })
  .sort((a, b) => Number(b.initial) - Number(a.initial) || b.gz - a.gz);

const sum = list => list.reduce((s, r) => s + r.gz, 0);
const initial = sum(rows.filter(r => r.initial));
const lazy = sum(rows.filter(r => !r.initial && !r.calc && !r.account));
const total = initial + lazy;
const calc = sum(rows.filter(r => r.calc));
const account = sum(rows.filter(r => r.account));

const fonts = readdirSync(dir)
  .filter(f => f.endsWith('.woff2'))
  .map(f => ({ f, size: readFileSync(join(dir, f)).length }));
const fontTotal = fonts.reduce((s, r) => s + r.size, 0);

const fails = [];
if (fontTotal > budget.fonts) fails.push(`fonts: ${kb(fontTotal)} > ${kb(budget.fonts)}`);
if (!initialFiles.size) fails.push('no entry assets found in dist/index.html');
const limitOf = r => (/^painter-/.test(r.f) && !r.initial ? budget.scene : budget[r.ext]);
for (const r of rows) if (r.gz > limitOf(r)) fails.push(`${r.f}: ${kb(r.gz)} > ${kb(limitOf(r))}`);
if (initial > budget.initial) fails.push(`first screen: ${kb(initial)} > ${kb(budget.initial)}`);
if (total > budget.total) fails.push(`total: ${kb(total)} > ${kb(budget.total)}`);
if (calc > budget.calc) fails.push(`calculator pages: ${kb(calc)} > ${kb(budget.calc)}`);
if (account > budget.account) fails.push(`account pages: ${kb(account)} > ${kb(budget.account)}`);

const lines = [
  '| File | Load | Size | Gzip |',
  '| --- | --- | ---: | ---: |',
  ...rows.map(r => `| ${r.f} | ${r.initial ? 'first screen' : r.calc ? 'calculator pages' : r.account ? 'account pages' : 'lazy'} | ${kb(r.raw)} | ${kb(r.gz)} |`),
  `| **First screen** | | | **${kb(initial)} / ${kb(budget.initial)}** |`,
  `| **Lazy** | | | **${kb(lazy)}** |`,
  `| **Total** | | | **${kb(total)} / ${kb(budget.total)}** |`,
  `| **Calculator pages** | | | **${kb(calc)} / ${kb(budget.calc)}** |`,
  `| **Account pages** | | | **${kb(account)} / ${kb(budget.account)}** |`,
  ...fonts.map(r => `| ${r.f} | font | ${kb(r.size)} | woff2 |`),
  `| **Fonts** | | | **${kb(fontTotal)} / ${kb(budget.fonts)}** |`
];
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Bundle size\n\n${lines.join('\n')}\n`);

if (fails.length) {
  console.error(`\nBundle size budget exceeded:\n${fails.join('\n')}`);
  process.exit(1);
}
