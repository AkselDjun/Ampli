import type { Calc, SpecItem } from './types';
import { fmt, fmtQty, plural, plusTenth } from './format';
import { cableName, inCableName, inName, inPoles, protFull, spdName, uzoName } from './protection';
import { BOX_NAME } from './norms';
import { contactorIn, has, needMods, shieldCount, vrRating } from './calc';
import { allCalcs } from './boards';
import { cableMetres } from './labor';
import { weakSpec } from './weak';
import { floorSpec } from './floor';
import { supplySpec } from './supplies';
import { houseSpec } from './house';
import { assembly } from './assembly';
import type { AsmBus } from './assembly';

const merged = (parts: { sub?: string; items: SpecItem[] }[]): SpecItem[] => {
  const by = new Map<string, SpecItem>();
  parts.forEach(({ sub, items }) => items.forEach(i => {
    const note = sub ? (i.note ? sub + ': ' + i.note : sub) : i.note;
    const had = by.get(i.name);
    if (!had) by.set(i.name, { ...i, note });
    else {
      const n = had.n === null && i.n === null ? null : Math.round(((had.n ?? 0) + (i.n ?? 0)) * 100) / 100;
      by.set(i.name, { ...had, n, qty: n === null ? had.qty : fmtQty(n) + ' ' + had.unit, note: [had.note, note].filter(Boolean).join('; ') });
    }
  }));
  return [...by.values()];
};

export const buildSpec = (a: Calc): SpecItem[] => {
  if (!a.subs) return panelSpec(a);
  const metres = cableMetres(a);
  return merged(allCalcs(a).map(x => ({ sub: x.c.sub?.name, items: panelSpec(x) }))).map(i => {
    const m = metres.get(i.name);
    return m && i.n !== null ? { ...i, n: plusTenth(m), qty: plusTenth(m) + ' м' } : i;
  });
};

function panelSpec(a: Calc): SpecItem[] {
  const c = a.c;
  const items: SpecItem[] = [];
  const need = needMods(a);
  const boxes = shieldCount(a);
  if (!c.haveBox) items.push({ name: 'Щиток на ' + a.size + ' ' + plural(a.size, ['модуль', 'модуля', 'модулей']), qty: boxes + ' шт', note: a.fits ? 'с запасом 20 % свободных модулей' : 'аппараты не помещаются в один щиток: с запасом 20 % нужно ' + need + ' ' + plural(need, ['модуль', 'модуля', 'модулей']) + '; разделите на ' + boxes + ' ' + plural(boxes, ['щиток', 'щитка', 'щитков']) + ' или возьмите щиток больше', n: boxes, unit: 'шт' });
  if (a.inIn && !c.haveIn) items.push({ name: 'Вводной автомат ' + inName(c, a.inIn), qty: '1 шт', note: 'ток линии ввода ' + fmt(a.Itot, 0) + ' А', n: 1, unit: 'шт' });
  if (a.inIn && c.vr) {
    const vr = vrRating(a.inIn);
    const n = c.supply === 3 ? 3 : 1;
    items.push({ name: 'Реле контроля напряжения ' + (vr ? vr + ' А' : 'с управлением контактором'), qty: n + ' шт', note: (n > 1 ? 'по одному на фазу; ' : '') + (vr ? 'номинал не меньше вводного автомата' : 'ток ввода больше 63 А, реле управляет контактором'), n, unit: 'шт' });
    if (!vr) items.push({ name: 'Контактор модульный ' + inPoles(c) + ' ' + contactorIn(a.inIn) + ' А', qty: '1 шт', note: 'на вводе, отключается реле контроля напряжения', n: 1, unit: 'шт' });
  }
  if (a.inIn && c.spd) items.push({ name: spdName(c), qty: '1 шт', note: 'после вводного автомата; защиту УЗИП выполнить по паспорту изготовителя', n: 1, unit: 'шт' });
  if (a.prio) {
    const pr = a.prio;
    const g = (i: number) => 'Г' + (i + 1);
    items.push({ name: 'Реле приоритета нагрузки', qty: '1 шт', note: 'при работе ' + pr.p.map(g).join(', ') + ' отключает ' + pr.s.map(g).join(', '), n: 1, unit: 'шт' });
    const ctr = new Map<string, { n: number; g: string[] }>();
    pr.s.forEach(i => {
      const r = a.rows[i].r;
      const k = 'Контактор модульный ' + (r.three ? '4P ' : '2P ') + contactorIn(r.In ?? 0) + ' А';
      if (!ctr.has(k)) ctr.set(k, { n: 0, g: [] });
      const d = ctr.get(k)!;
      d.n++;
      d.g.push(g(i));
    });
    ctr.forEach((d, name) => items.push({ name, qty: d.n + ' шт', note: 'управляет реле приоритета: ' + d.g.join(', '), n: d.n, unit: 'шт' }));
  }
  const dev = new Map<string, { name: string; n: number; g: string[] }>();
  a.uzos.forEach(u => {
    const k = uzoName(u);
    if (!dev.has(k)) dev.set(k, { name: k, n: 0, g: [] });
    const d = dev.get(k)!;
    d.n++;
    d.g.push(u.zone);
  });
  const cab = new Map<string, { name: string; m: number; g: string[] }>();
  a.rows.forEach((x, idx) => {
    const r = x.r;
    if (r.empty || !r.In) return;
    if (!has(x.l, 'dev')) {
      const k = protFull(r);
      if (!dev.has(k)) dev.set(k, { name: k, n: 0, g: [] });
      const d = dev.get(k)!;
      d.n++;
      d.g.push('Г' + (idx + 1));
    }
    if (has(x.l, 'cab')) return;
    const ck = cableName(r);
    if (!cab.has(ck)) cab.set(ck, { name: ck, m: 0, g: [] });
    const cc = cab.get(ck)!;
    cc.m += r.cable;
    cc.g.push('Г' + (idx + 1));
  });
  dev.forEach(d => items.push({ name: d.name, qty: d.n + ' шт', note: d.g.join(', '), n: d.n, unit: 'шт' }));
  if (a.inS && !c.sub) items.push({ name: inCableName(c, a.inS), qty: 'по месту', note: 'кабель ввода в щиток', n: null, unit: 'м' });
  cab.forEach(cc => items.push({ name: cc.name, qty: cc.m > 0 ? plusTenth(cc.m) + ' м' : 'длина не задана', note: cc.g.join(', ') + (cc.m > 0 ? '; запас 10 %' : ''), n: cc.m > 0 ? plusTenth(cc.m) : null, unit: 'м' }));
  const asm = assembly(a);
  const holes = (b: AsmBus): string => (b.count > 1 ? b.count + ' × ' : '') + b.holes + ' отв.';
  const nBus = asm.buses.filter(b => b.kind === 'n');
  const peBus = asm.buses.filter(b => b.kind === 'pe');
  const nN = Math.max(1, nBus.reduce((s, b) => s + b.count, 0));
  const nPE = Math.max(1, peBus.reduce((s, b) => s + b.count, 0));
  items.push({ name: 'Шина N (нулевая)', qty: nN + ' шт', note: nBus.length ? nBus.map(b => (b.uzo === undefined ? 'ввод' : a.uzos[b.uzo].zone) + ' ' + holes(b)).join('; ') + (a.uzos.length ? '; своя на каждое УЗО' : '') : '', n: nN, unit: 'шт' });
  items.push({ name: 'Шина PE (заземления)', qty: nPE + ' шт', note: peBus.map(holes).join('; '), n: nPE, unit: 'шт' });
  if (a.boxes > 0) items.push({ name: 'Коробка распределительная ' + BOX_NAME[c.box], qty: a.boxes + ' шт', note: 'по одной на группу с отводами', n: a.boxes, unit: 'шт' });
  items.push(...houseSpec(a));
  items.push(...supplySpec(a));
  if (a.floor) items.push(...floorSpec(a.floor));
  if (a.weak) items.push(...weakSpec(a.weak));
  return items;
}

export const haveList = (a: Calc): string[] => allCalcs(a).flatMap(x => panelHave(x).map(t => (x.c.sub ? x.c.sub.name + ': ' + t : t)));

function panelHave(a: Calc): string[] {
  const out: string[] = [];
  if (a.c.haveBox) out.push('корпус щитка');
  if (a.c.haveIn && a.inIn) out.push('вводной автомат');
  const g = (k: 'dev' | 'cab') => a.rows.map((x, i) => ({ x, i })).filter(({ x }) => !x.r.empty && x.r.In && has(x.l, k)).map(({ i }) => 'Г' + (i + 1));
  const dv = g('dev');
  const cb = g('cab');
  if (dv.length) out.push((dv.length > 1 ? 'аппараты ' : 'аппарат ') + dv.join(', '));
  if (cb.length) out.push((cb.length > 1 ? 'кабели ' : 'кабель ') + cb.join(', '));
  return out;
}

export function estimate(items: SpecItem[], prices: Record<string, number>, skip?: ReadonlySet<string>): { rows: { item: SpecItem; price: number | null; sum: number | null; off: boolean }[]; total: number; missing: number } {
  let total = 0;
  let missing = 0;
  const rows = items.map(item => {
    const price = prices[item.name] ?? null;
    const sum = price !== null && item.n !== null ? Math.round(price * item.n * 100) / 100 : null;
    const off = !!skip?.has(item.name);
    if (!off) {
      if (sum !== null) total += sum;
      else missing++;
    }
    return { item, price, sum, off };
  });
  return { rows, total: Math.round(total * 100) / 100, missing };
}
