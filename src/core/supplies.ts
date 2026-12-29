import { COMB_AMPS } from './busbars';
import type { Calc, SpecItem } from './types';
import { fs, plusTenth } from './format';
import { has } from './calc';
import { assembly, jumperS } from './assembly';

export { jumperS };

export const JUMPER_M = 0.5;
export const FERRULE_SPARE = 1.2;

export function tubeD(cores: number, s: number): number {
  if (cores <= 3) {
    if (s <= 1.5) return 16;
    if (s <= 4) return 20;
    if (s <= 10) return 25;
    return 32;
  }
  if (s <= 1.5) return 20;
  if (s <= 4) return 25;
  return 32;
}

export function ductSize(cores: number, s: number): string {
  if (cores <= 3 && s <= 2.5) return '16×16';
  if ((cores <= 3 && s <= 6) || s <= 2.5) return '25×16';
  return '40×25';
}

const FEED_OF: Record<string, string> = {
  'Вводной автомат': 'вводного автомата',
  'Реле напряжения': 'реле напряжения',
  'Контактор ввода': 'контактора ввода'
};

const add = (m: Map<string, number>, k: string, v: number): void => {
  m.set(k, (m.get(k) ?? 0) + v);
};

export function supplySpec(a: Calc): SpecItem[] {
  const c = a.c;
  const rows = a.rows.filter(x => !x.r.empty && x.r.In && x.r.S);
  if (!rows.length) return [];
  const items: SpecItem[] = [];
  const combs = new Map<string, string[]>();
  const asm = assembly(a);
  const rails = asm.rails;
  const railsOf = new Map<string, number>();
  rails.forEach(r => r.combs.forEach(cb => railsOf.set(cb.from, (railsOf.get(cb.from) ?? 0) + 1)));
  rails.forEach(r => r.combs.forEach(cb => {
    const k = 'Шина соединительная (гребёнка) ' + cb.poles + (cb.amps > COMB_AMPS[0] ? ' ' + cb.amps + ' А' : '');
    const where = (cb.from.startsWith('УЗО') ? 'под ' + cb.from : 'питание групп от ' + (FEED_OF[cb.from] ?? cb.from)) + ((railsOf.get(cb.from) ?? 0) > 1 ? ', ряд ' + r.n : '');
    combs.set(k, [...(combs.get(k) ?? []), where]);
  }));
  combs.forEach((where, name) => items.push({ name, qty: where.length + ' шт', note: where.join('; ') + '; отрезать по числу аппаратов', n: where.length, unit: 'шт' }));
  const feeds = a.uzos.length + (c.vr && a.inIn ? 1 : 0) + (c.spd && a.inIn ? 1 : 0);
  const ph = c.supply === 3 ? 3 : 1;
  const direct = asm.wires.filter(w => !w.from.startsWith('УЗО') && /^(гребёнка )?Г\d/.test(w.to)).flatMap(w => w.cores);
  const directN = direct.filter(x => x.c === 'N').length;
  const nL = feeds * ph + direct.length - directN;
  const nN = a.uzos.length * 2 + (feeds - a.uzos.length) + directN;
  const js = jumperS(a.inIn);
  const wire = (color: string, cnt: number, note: string): void => {
    const m = Math.max(1, Math.ceil(cnt * JUMPER_M));
    items.push({ name: 'Провод ПуГВ (ПВ3) ' + fs(js) + ' мм² ' + color, qty: m + ' м', note, n: m, unit: 'м' });
  };
  wire('коричневый', nL, 'перемычки фазы от вводного автомата');
  wire('синий', nN, a.uzos.length ? 'перемычки N к УЗО и от УЗО на их шины' : 'перемычки N');
  wire('жёлто-зелёный', 2, 'PE от ввода на шину PE');
  const fer = new Map<string, number>();
  rows.filter(x => !(has(x.l, 'cab') && has(x.l, 'dev'))).forEach(x => add(fer, String(x.r.S), x.r.three ? 5 : 3));
  add(fer, String(js), (nL + nN + 2) * 2);
  [...fer.entries()].map(([s, n]) => [Number(s), n] as const).sort((p, q) => p[0] - q[0]).forEach(([s, n]) => {
    const k = Math.ceil(n * FERRULE_SPARE);
    items.push({ name: 'Наконечник НШВИ ' + fs(s) + ' мм²', qty: k + ' шт', note: 'на жилы в щитке, запас 20 %; продаются упаковками', n: k, unit: 'шт' });
  });
  const tube = new Map<string, number>();
  rows.filter(x => !has(x.l, 'cab')).forEach(x => {
    const cores = x.r.three ? 5 : 3;
    const s = x.r.S as number;
    const k = c.method === 'open' ? 'Короб пластиковый ' + ductSize(cores, s) + ' мм' : 'Труба гофрированная ПВХ ' + tubeD(cores, s) + ' мм';
    add(tube, k, x.r.cable);
  });
  tube.forEach((m, name) => {
    const len = plusTenth(m);
    if (len > 0) items.push({ name, qty: len + ' м', note: (c.method === 'open' ? 'открытая прокладка' : 'скрытая прокладка, по одному кабелю в трубе') + '; запас 10 %', n: len, unit: 'м' });
  });
  return items;
}
