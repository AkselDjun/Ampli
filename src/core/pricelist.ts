import { strFromU8, unzipSync } from 'fflate';
import type { Offer } from './shop';

export const MAX_ROWS = 5000;
export const MAX_FILE = 5_000_000;
export const MAX_UNZIP = 20_000_000;
export const MAX_COLS = 256;
export const MAX_CELLS = 500_000;

export class PriceTooBig extends Error {
  constructor() { super('price list too big'); }
}

export type Grid = string[][];

export interface ParsedList {
  offers: Offer[];
  skipped: number;
  headerFound: boolean;
}

export function decodeText(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, '');
  } catch (e) {
    void e;
    return new TextDecoder('windows-1251').decode(buf);
  }
}

function delimOf(text: string): string {
  const head = text.replace(/"(?:[^"]|"")*"/g, '').split(/\r?\n/).filter(x => x.trim()).slice(0, 20);
  const inMost = (ch: string) => head.filter(x => x.includes(ch)).length * 2 > head.length;
  if (inMost('\t')) return '\t';
  if (inMost(';')) return ';';
  const count = (ch: string) => head.join('\n').split(ch).length - 1;
  return count(';') >= count('\t') && count(';') >= count(',') ? ';' : (count('\t') >= count(',') ? '\t' : ',');
}

export function parseCsv(text: string): Grid {
  const delim = delimOf(text);
  const rows: Grid = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

const colIndex = (ref: string): number => {
  const m = ref.match(/^[A-Z]+/);
  if (!m) return 0;
  let n = 0;
  for (const ch of m[0]) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

const textOf = (el: Element): string => Array.from(el.getElementsByTagName('t')).map(t => t.textContent ?? '').join('');

export function parseXlsx(buf: ArrayBuffer): Grid | null {
  try {
    let budget = MAX_UNZIP;
    const files = unzipSync(new Uint8Array(buf), {
      filter: f => {
        if (!/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(f.name)) return false;
        if (f.originalSize > budget) return false;
        budget -= f.originalSize;
        return true;
      }
    });
    const sheetName = Object.keys(files).filter(n => n.startsWith('xl/worksheets/')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0];
    if (!sheetName) return null;
    const dom = (u8: Uint8Array) => new DOMParser().parseFromString(strFromU8(u8), 'application/xml');
    const shared: string[] = files['xl/sharedStrings.xml']
      ? Array.from(dom(files['xl/sharedStrings.xml']).getElementsByTagName('si')).map(textOf)
      : [];
    const grid: Grid = [];
    let cells = 0;
    Array.from(dom(files[sheetName]).getElementsByTagName('row')).forEach(r => {
      const row: string[] = [];
      Array.from(r.getElementsByTagName('c')).forEach((c, i) => {
        const at = c.getAttribute('r');
        const col = at ? colIndex(at) : i;
        if (col >= MAX_COLS) throw new PriceTooBig();
        const t = c.getAttribute('t');
        const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
        let val = v;
        if (t === 's') val = shared[Number(v)] ?? '';
        else if (t === 'inlineStr') val = textOf(c);
        else if (/^-?\d+(?:\.\d+)?e[-+]?\d+$/i.test(val)) val = String(Number(Number(val).toFixed(6)));
        row[col] = val;
      });
      cells += row.length;
      if (cells > MAX_CELLS) throw new PriceTooBig();
      for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = '';
      if (row.some(x => x.trim() !== '')) grid.push(row);
    });
    return grid;
  } catch (e) {
    if (e instanceof PriceTooBig) throw e;
    return null;
  }
}

export function parsePrice(raw: string): number | null {
  const s = String(raw)
    .replace(/[\s\u00A0]/g, '')
    .replace(/(\d)(?:руб[а-я]*|р)\.?(\d{1,2})к[а-я]*\.?/i, (_m, last: string, coins: string) => last + ',' + coins.padStart(2, '0'))
    .replace(/[a-zа-яё]+\.?/gi, '')
    .replace(/[^\d.,]/g, '');
  if (!s) return null;
  let t = s;
  if (t.includes(',') && t.includes('.')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else t = t.replace(',', '.');
  const n = Number(t);
  return isFinite(n) && n > 0 && n < 10_000_000 ? Math.round(n * 100) / 100 : null;
}

const NAME_HEADS = [/наименован|название/i, /номенклатур(?!н)|описание|name/i, /товар|позици/i];
const NOT_NAME = /код|артикул|групп|категор|номер|№|остат|кол-?во|количеств|производител|бренд/i;
const nameHead = (row: readonly string[]): number =>
  NAME_HEADS.map(rx => row.findIndex(c => rx.test(c) && !NOT_NAME.test(c))).find(i => i >= 0) ?? -1;
const PLAIN_PRICE = /^[\d\s.,\u00a0]+(?:руб[а-я]*\.?|р\.?|byn)?$/i;
const HAS_COINS = /[.,]\d{1,2}(?!\d)/;
const PRICE_HEAD = /(цена|стоимост|price|руб|byn)/i;

export function gridToOffers(grid: Grid, src: string): ParsedList {
  let nameCol = -1;
  let priceCol = -1;
  let start = 0;
  let headerFound = false;
  for (let i = 0; i < Math.min(grid.length, 15); i++) {
    const n = nameHead(grid[i]);
    const p = grid[i].findIndex(c => PRICE_HEAD.test(c));
    if (n >= 0 && p >= 0 && n !== p) {
      nameCol = n;
      priceCol = p;
      start = i + 1;
      headerFound = true;
      break;
    }
  }
  if (!headerFound) {
    const sample = grid.slice(0, 30);
    const width = Math.max(0, ...sample.map(r => r.length));
    let bestP = -1;
    let bestN = -1;
    let bestScore = 0;
    let bestLen = 0;
    for (let c = 0; c < width; c++) {
      const len = sample.reduce((s, r) => s + (/[A-Za-zА-Яа-я]/.test(r[c] ?? '') ? (r[c] ?? '').length : 0), 0);
      if (len > bestLen) {
        bestLen = len;
        bestN = c;
      }
    }
    for (let c = 0; c < width; c++) {
      if (c === bestN) continue;
      const hits = sample.filter(r => parsePrice(r[c] ?? '') !== null && PLAIN_PRICE.test((r[c] ?? '').trim()));
      const coins = hits.filter(r => HAS_COINS.test(r[c] ?? '')).length;
      const score = hits.length && hits.length + coins + (c > bestN ? 0.5 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestP = c;
      }
    }
    nameCol = bestN;
    priceCol = bestP;
  }
  const offers: Offer[] = [];
  let skipped = 0;
  if (nameCol < 0 || priceCol < 0) return { offers, skipped: grid.length, headerFound };
  for (let i = start; i < grid.length && offers.length < MAX_ROWS; i++) {
    const name = (grid[i][nameCol] ?? '').trim();
    const price = parsePrice(grid[i][priceCol] ?? '');
    if (!name || price === null) {
      skipped++;
      continue;
    }
    offers.push({ name: name.slice(0, 200), price, src });
  }
  return { offers, skipped, headerFound };
}

export function parsePriceFile(name: string, buf: ArrayBuffer): ParsedList | null {
  if (buf.byteLength > MAX_FILE) return null;
  const lower = name.toLowerCase();
  const grid = lower.endsWith('.xlsx') ? parseXlsx(buf) : (lower.endsWith('.xls') ? null : parseCsv(decodeText(buf)));
  if (!grid) return null;
  const out = gridToOffers(grid, name.replace(/\.[^.]+$/, '').slice(0, 60));
  return out.offers.length ? out : null;
}
