import type { CfgN, Line, LineResult } from './types';
import { appW, calcLine } from './calc';
import { pn } from './format';
import { LINE_MAX } from './limits';
import { isWetRoom } from './wet';
import { INRUSH_RX } from './norms';

export const WET_REF = 'ТКП 339-2022 с изм. № 1, п. 4.3.18.5; СН 4.04.01-2019, п. 16.3.13';

export type FixAct = { k: 'len'; len: number } | { k: 'largest' } | { k: 'half' } | { k: 'wet' } | { k: 'curve'; curve: 'C' };

export interface Fix {
  text: string;
  label: string | null;
  act: FixAct | null;
}

export function canSplit(l: Line): boolean {
  const live = l.apps.filter(a => appW(a) > 0);
  return live.length >= 2 || (live.length === 1 && pn(live[0].n, 0) >= 2);
}

export function maxLenFor(l: Line, c: CfgN): number | null {
  const len = Math.min(LINE_MAX.len + 1, Math.max(0, pn(l.len, 0)));
  const ok = (L: number): boolean => {
    const r = calcLine({ ...l, len: L }, c);
    return r.status !== 'bad' && !!r.In;
  };
  let hi = Math.floor(len) - 1;
  if (hi < 1 || !ok(1)) return null;
  let lo = 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function fixFor(l: Line, r: LineResult, c: CfgN): Fix | null {
  if (r.empty || l.feed) return null;
  if (r.In === null) {
    if (canSplit(l)) return { text: 'Нагрузка слишком велика для одной группы: разделите её на две.', label: 'Разделить', act: { k: 'half' } };
    return { text: 'Нагрузка слишком велика для одной группы: уменьшите мощность прибора.', label: null, act: null };
  }
  if (r.insMeas !== null && r.insMeas < 0.5) {
    return { text: 'Изоляция ниже нормы: найдите повреждённый участок и повторите замер.', label: null, act: null };
  }
  if (r.zsMeas !== null && r.ik < r.ikNeed) {
    return { text: 'По замеру петля велика: проверьте контакты и затяжку клемм, при необходимости сократите линию.', label: null, act: null };
  }
  if (r.leakMeas !== null && r.leakMeas > r.leakLim) {
    return { text: 'Утечка больше трети уставки УЗО: отключайте приборы по одному и найдите источник.', label: null, act: null };
  }
  if (r.rcdMeas !== null && r.rcdMeas > r.rcdLim) {
    return { text: 'Замените УЗО или дифавтомат и повторите замер: аппарат отключается медленнее нормы.', label: null, act: null };
  }
  if (r.zsMeas === null && 230 / c.zs < r.ikNeed) {
    return { text: 'Петля сети велика: замерьте её на вводе, оставьте УЗО или дифавтомат и возьмите автомат с кривой B или меньший номинал.', label: null, act: null };
  }
  if (r.status === 'bad') {
    const own = calcLine(l, c);
    if (own.drop <= own.limit + 1e-9 && own.ik >= own.ikNeed) return null;
    if (own.limit < 0.5) return { text: 'Почти весь предел потери напряжения уходит на линию до щитка: увеличьте её сечение и уточните «Потерю до щитка» в «Параметрах сети».', label: null, act: null };
    const L = maxLenFor(l, c);
    if (L !== null) return { text: 'Сократите линию до ' + L + ' м.', label: 'Сократить до ' + L + ' м', act: { k: 'len', len: L } };
    if (canSplit(l)) return { text: 'Линия слишком длинная для такой нагрузки: разделите её на две.', label: 'Разделить', act: { k: 'half' } };
    return { text: 'Линия слишком длинная для этой нагрузки: уменьшите длину или мощность.', label: null, act: null };
  }
  if (r.rcd && r.ma > 10 && !l.wet && !l.out && (c.house || l.type !== 'light') && isWetRoom(l.zone)) {
    return { text: 'Помещение похоже на мокрое: УЗО 10 мА (' + WET_REF + '), а сейчас ' + r.ma + ' мА.', label: 'Отметить как мокрое', act: { k: 'wet' } };
  }
  if (r.curve === 'B' && l.apps.some(a => appW(a) > 0 && INRUSH_RX.test(a.name)) && calcLine({ ...l, dev: { ...l.dev, curve: 'C' } }, c).status !== 'bad') {
    return { text: 'Пусковой ток может отключить автомат с кривой B: возьмите кривую C.', label: 'Поставить кривую C', act: { k: 'curve', curve: 'C' } };
  }
  if (l.type === 'socket' && r.In > 16 && canSplit(l)) {
    const big = [...l.apps].sort((x, y) => appW(y) - appW(x))[0];
    return { text: 'Вынесите «' + (big.name || 'прибор') + '» в отдельную линию.', label: 'Вынести', act: { k: 'largest' } };
  }
  return null;
}

export function splitApps(l: Line, mode: 'largest' | 'half'): { keep: Line['apps']; move: Line['apps'] } | null {
  const live = l.apps.filter(a => appW(a) > 0);
  if (!live.length) return null;
  if (mode === 'largest') {
    if (live.length < 2) return null;
    const big = [...live].sort((x, y) => appW(y) - appW(x))[0];
    return { keep: l.apps.filter(a => a.id !== big.id), move: [big] };
  }
  if (live.length === 1) {
    const one = live[0];
    const n = Math.floor(pn(one.n, 0));
    if (n < 2) return null;
    const keepN = Math.ceil(n / 2);
    return {
      keep: l.apps.map(a => (a.id === one.id ? { ...a, n: keepN } : a)),
      move: [{ ...one, n: n - keepN }]
    };
  }
  const sorted = [...live].sort((x, y) => appW(y) - appW(x));
  const keep: Line['apps'] = [];
  const move: Line['apps'] = [];
  let pk = 0;
  let pm = 0;
  sorted.forEach(a => {
    if (pk <= pm) {
      keep.push(a);
      pk += appW(a);
    } else {
      move.push(a);
      pm += appW(a);
    }
  });
  const dead = l.apps.filter(a => appW(a) <= 0);
  return { keep: [...keep, ...dead], move };
}
