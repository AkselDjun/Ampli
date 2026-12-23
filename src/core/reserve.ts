import { calcLine } from './calc';
import { BOUNDS } from './limits';
import { LOAD_WARN } from './norms';
import { fmt, fs, pn, round2 } from './format';
import type { CfgN, Line, LineResult } from './types';

export interface Reserve {
  len: number;
  by: 'drop' | 'kz' | null;
  w: number;
  edge?: boolean;
}

const LEN_MAX = BOUNDS.len.max;
const W_STEP = 100;
const W_MAX = 45000;

const lastOk = (from: number, to: number, ok: (n: number) => boolean): number => {
  let lo = from;
  let hi = to;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};

export function lineReserve(line: Line, r: LineResult, c: CfgN, sipDrop: number): Reserve | null {
  const main = pn(line.len, 0);
  if (line.feed || r.empty || !r.In || !r.S || main <= 0) return null;
  const l: Line = { ...line, meas: undefined };
  const at = (len: number, w = 0): LineResult =>
    calcLine({ ...l, len, apps: w ? [...l.apps, { id: 'reserve', name: '', w, n: 1 }] : l.apps }, c, r.ma);
  const same = (q: LineResult): boolean => q.In === r.In && q.S === r.S && q.status !== 'bad' && q.drop + sipDrop <= q.limit;
  const now = at(main);
  if (!same(now)) return null;
  const len = lastOk(Math.floor(main), LEN_MAX, n => n <= main || same(at(n)));
  const w = lastOk(0, W_MAX / W_STEP, n => {
    if (!n) return true;
    const q = at(main, n * W_STEP);
    return same(q) && q.load <= LOAD_WARN;
  }) * W_STEP;
  if (len >= LEN_MAX) return { len, by: null, w };
  const next = at(len + 1);
  const drop = now.drop * next.len / now.len + sipDrop;
  return { len, by: drop > next.limit ? 'drop' : 'kz', w, edge: len < main + 1 };
}

export const reserveLenText = (r: LineResult, x: Reserve): string => {
  if (!x.by || !r.S || !r.In) return '';
  const s = fs(r.S) + ' мм² ';
  return (x.edge ? 'Кабель ' + s + 'на пределе по длине. ' : 'Кабеля ' + s + 'хватит до ' + x.len + ' м. ')
    + (x.by === 'drop' ? 'Дальше потеря напряжения превысит ' + fs(round2(r.limit)) + ' %.' : 'Дальше ток КЗ станет мал для ' + r.curve + r.In + '.');
};

export const reserveWText = (x: Reserve): string =>
  x.w > 0 ? 'Запас группы ' + fmt(x.w / 1000, 1) + ' кВт: автомат и кабель останутся прежними.' : '';
