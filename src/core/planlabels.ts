import { KIND_RULES, KITCHEN_LIVING, isLivingKind, kindTitle, plainText, saidTitle } from './roomkinds';
import type { RoomKind } from './roomkinds';

export const PLAN_WORDS_MAX = 4000;
export const PHOTO_ROOMS_MAX = 40;
const AREA_MIN = 0.5;
const AREA_MAX = 300;
const TABLE_ROWS = 3;
const SIDE_LETTERS = 4;
const TOTAL_MIN = 15;
const TOTAL_NEAR = 0.8;
const SUM_SPOTS = 4;
const SUM_SPOTS_MAX = 16;
const SUM_MISSED = 1;
const GLUED_MIN = 100;

export interface PlanWord {
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlanPass {
  turn: 0 | 90 | 180 | 270;
  w: number;
  h: number;
  lines: PlanWord[][];
}

export interface PhotoRoom {
  name: string;
  kind: RoomKind;
  area?: number;
  guess?: boolean;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Seg extends Box {
  words: PlanWord[];
  text: string;
}

interface Hit extends Box {
  kind: RoomKind;
  area?: number;
  row: boolean;
  len: number;
  said: string;
}

interface Area extends Box {
  v: number;
  unit: boolean;
  one: boolean;
}

const UPPER: Record<string, string> = { A: 'а', B: 'в', C: 'с', E: 'е', H: 'н', K: 'к', M: 'м', O: 'о', P: 'р', T: 'т', X: 'х', Y: 'у' };
const LOWER: Record<string, string> = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у' };

const normal = (text: string): string => plainText(text
  .replace(/(?<![a-z])wc(?![a-z])/gi, 'туалет')
  .replace(/[A-Za-z]/g, ch => UPPER[ch] ?? LOWER[ch] ?? ch));

const STOP: readonly RegExp[] = [
  /(?:общая|полезная|жилая|всего|итого)?[ \t]*площад[^\n]*/g,
  /(?:итого|всего|общая)[^\n]*/g,
  /жил(?:ой|ого|ые)[ \t]+(?:дом|фонд|комплекс|квартал)[а-я]*/g,
  /(?:\d+|одно|двух?|трех|четырех|пяти)[ \t]*[-–]?[ \t]*(?:х[ \t]*)?комнатн[а-я]*/g,
  /количеств[а-я]*[ \t]+комнат[а-я]*/g,
  /(?:\d[-–](?:х[ \t-]?)?|одно|двух|трех|четырех|пяти)спальн(?!я)[а-я]*/g,
  /\(?(?<![а-я])на[ \t]+(?:балкон|лоджи)[^\n]*/g
];
const LEGEND = /условн[а-я]*[ \t]+обознач/;
const LEGEND_ITEM = /^\W*[-–—]/;
const HEADLINE = /\d[-–](?:х[ \t-]?)?спальн(?!я)/;
const HEAD_TAB = /^\W*спальная\W*$/;

const RULES = KIND_RULES.map(([kind, , rx]): [RoomKind, RegExp] => [kind, new RegExp(rx, 'g')]);

const FUZZY: readonly [string, RoomKind][] = [
  ['гостиная', 'living'], ['спальня', 'bedroom'], ['детская', 'child'], ['кабинет', 'study'], ['столовая', 'dining'],
  ['ванная', 'bath'], ['туалет', 'wc'], ['санузел', 'toilet'], ['постирочная', 'laundry'], ['коридор', 'hall'], ['прихожая', 'hall'],
  ['гардеробная', 'wardrobe'], ['гардероб', 'wardrobe'], ['кладовая', 'storage'], ['балкон', 'balcony'], ['лоджия', 'balcony'],
  ['терраса', 'terrace'], ['котельная', 'boiler'], ['мастерская', 'workshop'], ['лестница', 'stairs']
];

function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row.push(Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    prev = row;
  }
  return prev[b.length] <= max;
}

const likely = (word: string): readonly [string, RoomKind] | undefined => {
  if (word.length < 6) return undefined;
  return FUZZY.find(([w]) => within(word, w, w.length >= 8 ? 2 : 1));
};

const cents = (v: number): number => Math.round(v * 100);
const cx = (b: Box): number => b.x + b.w / 2;
const cy = (b: Box): number => b.y + b.h / 2;

const bound = (list: Box[]): Box => {
  const x = Math.min(...list.map(b => b.x));
  const y = Math.min(...list.map(b => b.y));
  return { x, y, w: Math.max(...list.map(b => b.x + b.w)) - x, h: Math.max(...list.map(b => b.y + b.h)) - y };
};

const segOf = (words: PlanWord[]): Seg => ({ ...bound(words), words, text: words.map(w => normal(w.t)).join(' ') });

function segments(lines: PlanWord[][]): Seg[] {
  const out: Seg[] = [];
  let left = PLAN_WORDS_MAX;
  for (const line of lines) {
    const words = line.filter(w => w.t.trim()).slice(0, left).sort((a, b) => a.x - b.x);
    left -= words.length;
    let cur: PlanWord[] = [];
    for (const w of words) {
      const last = cur[cur.length - 1];
      if (last && w.x - (last.x + last.w) > 1.3 * Math.max(last.h, w.h)) {
        out.push(segOf(cur));
        cur = [];
      }
      cur.push(w);
    }
    if (cur.length) out.push(segOf(cur));
  }
  return out;
}

const under = (a: Seg, b: Seg): boolean => {
  const h = Math.max(a.h, b.h);
  const gap = b.y - (a.y + a.h);
  return b.y > a.y && gap > -0.4 * h && gap < 0.9 * h && Math.abs(cx(a) - cx(b)) < Math.max(a.w, b.w) / 2;
};

const HALF = /(?:жил[а-я]*|совмещ[а-я]*|кухн[а-я]*[ \t]*[-–—/]|(?:ванн|детск|гардероб)[а-я]*|лестн[а-я]*|хоз[а-я]*\.?|сан[а-я]*\.?)$/;
const TAIL = /^(?:комнат|сануз|гостин|столов|клетк|узел|помещ|с[/.]у)/;

function joined(segs: Seg[]): Seg[] {
  const gone = new Set<Seg>();
  const out: Seg[] = [];
  for (const s of segs) {
    if (gone.has(s)) continue;
    const next = HALF.test(s.text) ? segs.find(n => n !== s && !gone.has(n) && TAIL.test(n.text) && under(s, n)) : undefined;
    if (!next) {
      out.push(s);
      continue;
    }
    gone.add(next);
    const at = out.indexOf(next);
    if (at >= 0) out.splice(at, 1);
    out.push({ ...bound([s, next]), h: Math.max(s.h, next.h), y: next.y, words: [...s.words, ...next.words], text: s.text + '\n' + next.text });
  }
  return out;
}

const AREA_RX = /(?<![\d.,]|[abd-rt-zа-рт-я][ \t]*=[ \t]*|\d[ \t]*м?[ \t]*[хx×*][ \t]*)(\d{1,3})[ \t]?[.,][ \t]?(\d{1,2})(?![\d.,]*\d|[ \t]*[хx×*])[ \t]*(кв|м[гз]?(?![а-я]))?/g;

function areasOf(s: Seg, text: string): Area[] {
  const out: Area[] = [];
  for (const m of text.matchAll(AREA_RX)) {
    const all = Number(m[1] + '.' + m[2]);
    const v = all > AREA_MAX ? cents(all % GLUED_MIN) / 100 : all;
    if (v < AREA_MIN || v > AREA_MAX) continue;
    const k = s.w / Math.max(1, s.text.length);
    out.push({ v, unit: !!m[3], one: m[2].length === 1, x: s.x + k * m.index, y: s.y, w: k * m[0].length, h: s.h });
  }
  return out;
}

interface Found {
  hits: Hit[];
  areas: Area[];
}

function withoutCaptions(segs: Seg[]): Seg[] {
  const legend = segs.find(s => LEGEND.test(s.text));
  const headline = segs.some(s => HEADLINE.test(s.text));
  return segs.filter(s => !(legend && s.y > legend.y && LEGEND_ITEM.test(s.text)) && !(headline && HEAD_TAB.test(s.text)));
}

function readPass(p: PlanPass): Found {
  const hits: Hit[] = [];
  const free: Area[] = [];
  for (const s of withoutCaptions(joined(segments(p.lines)))) {
    let t = s.text;
    STOP.forEach(rx => { t = t.replace(rx, m => ' '.repeat(m.length)); });
    const own: (Hit & { at: number })[] = [];
    const k = s.w / Math.max(1, s.text.length);
    const put = (kind: RoomKind, at: number, len: number, said: string) => own.push({ kind, at, len, said, row: false, x: s.x + k * at, y: s.y, w: k * len, h: s.h });
    for (const [kind, rx] of RULES) {
      t = t.replace(rx, (m: string, ...rest: unknown[]) => {
        put(kind, rest.find(x => typeof x === 'number') as number, m.length, m.trim());
        return m.replace(/[^\n]/g, ' ');
      });
    }
    if (!own.length && s.words.length <= 4) {
      for (const m of t.matchAll(/[а-я]{6,}/g)) {
        const hit = likely(m[0]);
        if (hit) put(hit[1], m.index, m[0].length, hit[0]);
      }
    }
    own.sort((a, b) => a.at - b.at);
    const areas = areasOf(s, t);
    own.forEach((h, i) => {
      const end = own[i + 1]?.x ?? Infinity;
      const a = areas.findIndex(q => q.x > h.x && q.x < end);
      if (a >= 0) h.area = areas.splice(a, 1)[0].v;
    });
    hits.push(...own);
    free.push(...areas);
  }
  const pairs = hits.flatMap(h => (h.area !== undefined ? [] : free.map(a => {
    const dy = cy(a) - cy(h);
    const dx = Math.abs(cx(a) - cx(h));
    const size = Math.max(h.h, a.h);
    const below = dy > 0.3 * size && dy < 4 * size && dx < Math.max(h.w, a.w) / 2 + size;
    return { h, a, d: below ? dy + dx : Infinity };
  }))).filter(x => x.d < Infinity).sort((x, y) => x.d - y.d);
  const taken = byRows(hits, free);
  for (const x of pairs) {
    if (x.h.area !== undefined || taken.has(x.a)) continue;
    x.h.area = x.a.v;
    taken.add(x.a);
  }
  return { hits, areas: free.filter(a => !taken.has(a)) };
}

function byRows(hits: Hit[], areas: Area[]): Set<Area> {
  const taken = new Set<Area>();
  hits.forEach(h => { h.row = inColumn(h, hits); });
  const names = hits.filter(h => h.row).sort((a, b) => a.y - b.y);
  if (names.length < TABLE_ROWS) return taken;
  const right = Math.max(...names.map(h => h.x + h.w / 2));
  const column = areas.filter(a => a.x > right && inColumn(a, areas)).sort((a, b) => a.y - b.y);
  if (column.length < names.length || column.length > names.length + 2) return taken;
  const shift = names.map((h, i) => cy(column[i]) - cy(h));
  const step = (names[names.length - 1].y - names[0].y) / (names.length - 1);
  if (Math.max(...shift) - Math.min(...shift) > 0.6 * step || Math.max(...shift.map(Math.abs)) > 1.5 * step) return taken;
  names.forEach((h, i) => {
    if (h.area !== undefined) return;
    h.area = column[i].v;
    taken.add(column[i]);
  });
  return taken;
}

function inColumn(b: Box, all: Box[]): boolean {
  const same = all.filter(o => Math.abs(o.x - b.x) < 1.2 * b.h || Math.abs(o.x + o.w - b.x - b.w) < 1.2 * b.h).sort((p, q) => p.y - q.y);
  let run = 1;
  let has = same[0] === b;
  for (let i = 1; i < same.length; i++) {
    const step = same[i].y - same[i - 1].y;
    if (step < 0.3 * b.h) {
      has ||= same[i] === b;
      continue;
    }
    if (step > 4 * b.h) {
      if (has && run >= TABLE_ROWS) return true;
      run = 1;
      has = same[i] === b;
      continue;
    }
    run++;
    has ||= same[i] === b;
  }
  return has && run >= TABLE_ROWS;
}

function onMain<T extends Box>(b: T, p: PlanPass, base: number): T {
  const turn = (p.turn - base + 360) % 360;
  const x = cx(b);
  const y = cy(b);
  const [ux, uy] = turn === 90 ? [y, p.w - x] : turn === 270 ? [p.h - y, x] : turn === 180 ? [p.w - x, p.h - y] : [x, y];
  const [w, h] = turn % 180 ? [b.h, b.w] : [b.w, b.h];
  return { ...b, x: ux - w / 2, y: uy - h / 2, w, h };
}

const near = (a: Box, b: Box): boolean => {
  const line = Math.min(a.w, a.h, b.w, b.h);
  const tall = a.h > a.w || b.h > b.w;
  const dx = tall && Math.max(a.w, b.w) < 3 * line ? line : Math.max(line, Math.max(a.w, b.w) / 2);
  const dy = tall ? Math.max(line, Math.max(a.h, b.h) / 2) : 0.8 * line;
  return Math.abs(cx(a) - cx(b)) < dx && Math.abs(cy(a) - cy(b)) < dy;
};

function rooms(list: Hit[]): Hit[] {
  const out: Hit[] = [];
  for (const h of list) {
    const same = out.find(o => near(o, h));
    if (!same) out.push({ ...h });
    else if (same.area === undefined && same.kind === h.kind) same.area = h.area;
  }
  return out;
}

function withoutTable(hits: Hit[]): Hit[] {
  const table = hits.filter(h => h.row);
  if (table.length < TABLE_ROWS) return hits;
  const rest = hits.filter(h => !h.row);
  const out = [...table];
  for (const h of rest) {
    const have = table.filter(o => o.kind === h.kind).length;
    if (rest.filter(o => o.kind === h.kind).indexOf(h) >= have) out.push(h);
  }
  return out;
}

const close = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(0.15, 0.015 * b);

function sumsTo(list: number[], v: number): boolean {
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (Math.abs(list[i] + list[j] - v) < 0.06) return true;
      for (let k = j + 1; k < list.length; k++) if (Math.abs(list[i] + list[j] + list[k] - v) < 0.06) return true;
    }
  }
  return false;
}

export function dropTotals(values: number[]): number[] {
  const list = [...values].sort((a, b) => b - a);
  if (list.length < 4) return values;
  const sum = list.reduce((s, v) => s + v, 0);
  const out = [...values];
  const cut = (v: number) => out.splice(out.indexOf(v), 1);
  const top = list[0];
  if (close(sum - top, top)) {
    cut(top);
    return out;
  }
  const part = list.slice(1).find(v => close(sum - top - v, top));
  if (part !== undefined) {
    cut(top);
    cut(part);
    return out;
  }
  const living = list[1];
  const rest = list.slice(2);
  const left = sum - top - living;
  if (left > 0.7 * top && left < 1.02 * top && living > 0.35 * top && sumsTo(rest, living)) {
    cut(top);
    cut(living);
    return out;
  }
  return values;
}

function sumOf(spots: number[][], total: number): number[] | null {
  let ways = new Map<number, { got: number[]; missed: number }>([[0, { got: [], missed: 0 }]]);
  for (const spot of spots) {
    const next = new Map<number, { got: number[]; missed: number }>();
    const put = (sum: number, way: { got: number[]; missed: number }) => {
      const was = next.get(sum);
      if (sum <= total && way.missed <= SUM_MISSED && (!was || was.missed > way.missed)) next.set(sum, way);
    };
    for (const [sum, { got, missed }] of ways) {
      put(sum, { got, missed: missed + 1 });
      for (const v of new Set(spot)) put(sum + v, { got: [...got, v], missed });
    }
    ways = next;
  }
  return ways.get(total)?.got ?? null;
}

function provenAreas(all: Area[]): number[] {
  const spots = all.filter(a => !a.unit && !a.one).reduce<Area[][]>((out, a) => {
    const same = out.find(q => near(q[0], a));
    if (same) same.push(a);
    else out.push([a]);
    return out;
  }, []).map(q => q.map(a => cents(a.v)));
  const totals = [...new Set(spots.flat())].filter(v => v >= TOTAL_MIN * 100).sort((a, b) => a - b);
  for (const total of totals) {
    const rest = spots.filter(q => Math.max(...q) < total * TOTAL_NEAR);
    if (rest.length < SUM_SPOTS || rest.length > SUM_SPOTS_MAX) continue;
    const got = sumOf(rest, total);
    if (got && got.length >= SUM_SPOTS) return got.map(v => v / 100);
  }
  return [];
}

function unglued(list: number[]): number[] {
  const rest = list.reduce((s, v) => s + v, 0);
  return list.map(v => {
    if (list.length < TABLE_ROWS || v < GLUED_MIN || v <= rest - v) return v;
    const own = cents(v % GLUED_MIN) / 100;
    return own >= AREA_MIN ? own : v;
  });
}

export function guessRooms(areas: number[], have: RoomKind[] = []): PhotoRoom[] {
  const named = (...k: RoomKind[]): boolean => have.some(x => k.includes(x));
  const left = areas.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const got: { i: number; kind: RoomKind; v: number }[] = [];
  const take = (kind: RoomKind, fit: (v: number) => boolean) => {
    const at = left.findIndex(x => fit(x.v));
    if (at >= 0) got.push({ ...left.splice(at, 1)[0], kind });
  };
  const small = (v: number): boolean => v <= 1.7;
  if (!named('wc', 'toilet')) take('wc', small);
  if (!named('bath', 'toilet')) take(got.length || named('wc') ? 'bath' : 'toilet', v => !small(v) && v <= 6);
  if (!named('hall')) take('hall', v => v > 1.7 && v <= 16 && left.length + have.length > 1);
  if (!named('kitchen', 'kl')) take(left.filter(x => x.v > 5).length === 1 && !have.some(isLivingKind) ? 'kl' : 'kitchen', v => v > 5);
  while (left[0]?.v <= 5) take('storage', () => true);
  const big = left.pop();
  if (big) got.push({ ...big, kind: named('living', 'kl') || got.some(g => g.kind === 'kl') ? 'bedroom' : 'living' });
  left.forEach(x => got.push({ ...x, kind: 'bedroom' }));
  return got.sort((a, b) => a.i - b.i).map(g => ({ name: kindTitle(g.kind), kind: g.kind, area: g.v, guess: true }));
}

const ORDER: readonly RoomKind[] = [...new Set<RoomKind>(['kl', 'living', 'bedroom', 'child', 'study', 'room', 'dining', 'kitchen', 'bath', 'toilet', 'wc', 'laundry', ...KIND_RULES.map(r => r[0])])];

export function mainTurn(passes: PlanPass[]): PlanPass['turn'] {
  const score = new Map<PlanPass['turn'], number>();
  passes.forEach(p => {
    const f = readPass(p);
    const s = f.hits.filter(h => h.len >= SIDE_LETTERS).reduce((n, h) => n + h.len, 0) + 3 * (f.areas.length + f.hits.filter(h => h.area !== undefined).length);
    score.set(p.turn, Math.max(score.get(p.turn) ?? 0, s));
  });
  return [...score.entries()].reduce((best, x) => (x[1] > best[1] ? x : best), [0, 0] as [PlanPass['turn'], number])[0];
}

export function readPlanPage(passes: PlanPass[], house = false): PhotoRoom[] {
  const base = mainTurn(passes);
  const found = passes.map(p => {
    const f = readPass(p);
    const side = p.turn !== base;
    return {
      hits: f.hits.filter(h => !side || h.len >= SIDE_LETTERS).map(h => onMain(h, p, base)),
      areas: side ? [] : f.areas.map(a => onMain(a, p, base))
    };
  });
  const hits = withoutTable(rooms(found.flatMap(f => f.hits)))
    .filter(h => house || h.kind !== 'stairs')
    .slice(0, PHOTO_ROOMS_MAX);
  const named = hits.map((h): PhotoRoom => ({ name: kindTitle(h.kind), kind: h.kind, ...(h.area !== undefined ? { area: h.area } : {}) }));
  const seen = found.flatMap(f => f.areas);
  const all = seen.reduce<Area[]>((out, a) => (out.some(o => near(o, a)) ? out : [...out, a]), []);
  const units = all.filter(a => a.unit).length;
  const plain = all.filter(a => (units >= 2 ? a.unit : a.unit || a.one) && !hits.some(h => h.area !== undefined && close(h.area, a.v)));
  const known = named.flatMap(r => (r.area !== undefined ? [r.area] : []));
  const read = plain.length < TABLE_ROWS && !known.length ? provenAreas(seen) : [];
  const loose = dropTotals([...known, ...(read.length ? read : unglued(plain.map(a => a.v)))]);
  known.forEach(v => { const i = loose.indexOf(v); if (i >= 0) loose.splice(i, 1); });
  const table = hits.filter(h => h.row).length >= TABLE_ROWS;
  const guessed = table ? [] : loose.length >= TABLE_ROWS || (named.length >= TABLE_ROWS && loose.length)
    ? guessRooms(loose.slice(0, PHOTO_ROOMS_MAX - named.length), named.map(r => r.kind))
    : [];
  return [...named, ...guessed].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

export function roomNames(passes: PlanPass[]): string[] {
  const seen = passes.map(p => readPass(p).hits);
  const got = new Map<RoomKind, string>();
  for (const h of seen.flat()) {
    if (h.len < SIDE_LETTERS && seen.filter(list => list.some(o => o.kind === h.kind)).length < 2) continue;
    if (!got.has(h.kind)) got.set(h.kind, saidTitle(h.said, h.kind));
  }
  if (got.size > 1) got.delete('room');
  if (got.has('kl') || (got.has('kitchen') && (got.has('living') || got.has('dining')))) {
    (['kl', 'kitchen', 'living', 'dining'] as const).forEach(k => got.delete(k));
    return [KITCHEN_LIVING, ...got.values()];
  }
  return [...got.values()];
}

export const enoughRooms = (list: PhotoRoom[]): boolean => list.length >= TABLE_ROWS;
