import { assembly } from './assembly';
import type { AsmLine, Core } from './assembly';
import { wireColor } from './assembly';
import { layout } from './calc';
import { fs, plural } from './format';
import { mounting } from './mounting';
import type { Mount } from './mounting';
import { ROWLEN } from './norms';
import type { Calc, Device } from './types';

export type StepKind = 'box' | 'input' | 'guard' | 'prio' | 'zone' | 'rcbo' | 'mcb' | 'comb' | 'bus' | 'feed' | 'line' | 'mark' | 'check';

export type PartState = 'hide' | 'done' | 'new' | 'focus' | 'on';

export interface BuildStep {
  kind: StepKind;
  title: string;
  lead: string;
  items: string[];
  add: string[];
  focus: string[];
}

export interface BuildPlan {
  m: Mount;
  steps: BuildStep[];
  at: Map<string, number>;
}

const n = (k: number, f: [string, string, string]): string => k + ' ' + plural(k, f);

const span = (a: number, b: number): string => (a === b ? String(a) : a + '–' + b);

const coreText = (cs: Core[]): string => {
  const list = cs.map(c => c + ' ' + wireColor(c));
  return list.length > 1 ? list.slice(0, -1).join(', ') + ' и ' + list[list.length - 1] : list[0];
};

const unitOf = (a: Calc, d: Device): string => {
  if (d.kind === 'in') return 'input';
  if (d.kind === 'vr' || d.kind === 'spd') return 'guard';
  if (d.kind === 'prio') return 'prio';
  if (d.kind === 'uzo') return 'zone:' + d.zone;
  if (d.kind === 'rcd') return 'rcbo';
  const x = a.rows.find(r => r.l.id === d.lid);
  const u = x && x.r.uzo !== null ? a.uzos[x.r.uzo] : undefined;
  return u ? 'zone:' + u.zone : 'mcb';
};

const nTo = (l: AsmLine): string => (l.n.startsWith('на дифавтомат') ? 'на нижний зажим N дифавтомата' : l.n.startsWith('на автомат') ? 'на нижний зажим N автомата' : 'на ' + l.n.replace(/^Шина/, 'шину'));

export function buildSteps(a: Calc): BuildPlan | null {
  const m = mounting(a);
  if (!m) return null;
  const asm = assembly(a);
  const three = a.c.supply === 3;
  const len = ROWLEN[a.size] ?? 12;
  const slots = layout(a.devs, len);
  const steps: BuildStep[] = [];
  const push = (s: Omit<BuildStep, 'focus'> & { focus?: string[] }) => steps.push({ ...s, focus: s.focus ?? [] });
  const where = (k: number): string => 'ряд ' + (slots[k].row + 1) + ', мод. ' + span(slots[k].col + 1, slots[k].col + a.devs[k].mod);
  push({
    kind: 'box',
    title: 'Корпус и DIN-рейки',
    lead: 'Закрепите корпус на ' + a.size + ' мод. и ' + n(m.rails.length, ['DIN-рейку', 'DIN-рейки', 'DIN-реек']) + ' по ' + len + ' мод.',
    items: ['Аппараты встают на рейки слева направо в том порядке, как на следующих шагах.'],
    add: ['plate', ...m.rails.map((_, i) => 'rail:' + i)]
  });
  const units: { key: string; ks: number[] }[] = [];
  a.devs.forEach((d, k) => {
    const key = unitOf(a, d);
    const u = units.find(x => x.key === key);
    if (u) u.ks.push(k);
    else units.push({ key, ks: [k] });
  });
  const devLine = (k: number): string => {
    const d = a.devs[k];
    const name = d.kind === 'mcb' || d.kind === 'rcd' ? (d.kind === 'rcd' ? 'Дифавтомат ' : 'Автомат ') + d.label + (d.kind === 'rcd' ? ' ' + d.ma + ' мА' : '') + ', ' + d.title : d.title;
    return name + ': ' + where(k);
  };
  units.forEach(({ key, ks }) => {
    const add = ks.map(k => 'dev:' + k);
    const items = ks.map(devLine);
    if (key === 'input') {
      const d = a.devs[ks[0]];
      push({ kind: 'input', title: 'Вводной автомат', lead: 'Поставьте вводной автомат ' + d.label + ' первым: ' + where(ks[0]) + '.', items: [], add });
    } else if (key === 'guard') {
      const vr = ks.some(k => a.devs[k].kind === 'vr');
      const spd = ks.some(k => a.devs[k].kind === 'spd');
      push({ kind: 'guard', title: vr && spd ? 'Реле напряжения и УЗИП' : vr ? 'Реле напряжения' : 'УЗИП', lead: 'Поставьте аппараты защиты ввода сразу за вводным автоматом.', items, add });
    } else if (key === 'prio') {
      push({ kind: 'prio', title: 'Реле приоритета', lead: 'Поставьте реле приоритета и контакторы отключаемых групп.', items, add });
    } else if (key.startsWith('zone:')) {
      const zone = key.slice(5);
      const u = a.uzos.find(x => x.zone === zone);
      const groups = ks.filter(k => a.devs[k].kind === 'mcb').length;
      push({ kind: 'zone', title: 'УЗО «' + zone + '»', lead: 'Поставьте УЗО' + (u ? ' ' + u.In + ' А ' + u.ma + ' мА' : '') + ' и за ним ' + n(groups, ['автомат', 'автомата', 'автоматов']) + ' его групп.', items, add });
    } else if (key === 'rcbo') {
      push({ kind: 'rcbo', title: 'Дифавтоматы', lead: 'Поставьте ' + n(ks.length, ['дифавтомат', 'дифавтомата', 'дифавтоматов']) + ' групп со своей защитой от утечки.', items, add });
    } else {
      push({ kind: 'mcb', title: 'Автоматы групп', lead: 'Поставьте ' + n(ks.length, ['автомат', 'автомата', 'автоматов']) + ' групп.', items, add });
    }
  });
  const combs = asm.rails.flatMap(r => r.combs);
  const jumpers = m.wires.map((w, i) => ({ w, i })).filter(({ w }) => w.k === 'jump');
  if (combs.length || jumpers.length) {
    const items = [
      ...combs.map(c => 'Гребёнка ' + c.poles + ' ' + c.amps + ' А · ' + c.from + ': ' + c.devs.join(', ')),
      ...asm.wires.map(w => w.from + ' → ' + w.to + ': провод ' + fs(w.s) + ' мм², ' + coreText(w.cores.map(x => x.c)))
    ];
    const parts = [combs.length ? n(combs.length, ['гребёнку', 'гребёнки', 'гребёнок']) : '', asm.wires.length ? n(asm.wires.length, ['перемычку', 'перемычки', 'перемычек']) : ''].filter(Boolean);
    push({
      kind: 'comb',
      title: combs.length ? 'Гребёнки и перемычки' : 'Перемычки',
      lead: 'Подайте фазу от ввода к УЗО и автоматам: ' + parts.join(' и ') + '.',
      items,
      add: [...m.combs.map((_, i) => 'comb:' + i), ...jumpers.map(({ i }) => 'wire:' + i)]
    });
  }
  const feeds = m.wires.map((w, i) => ({ w, i })).filter(({ w }) => w.k === 'feed');
  const nBus = asm.buses.reduce((s, b) => s + b.count, 0);
  push({
    kind: 'bus',
    title: 'Шины N и PE',
    lead: 'Закрепите ' + n(nBus, ['шину', 'шины', 'шин']) + ' и подключите к ним нули ввода и УЗО.',
    items: [
      ...asm.buses.map(b => b.name + ': ' + (b.count > 1 ? b.count + ' × ' : '') + b.holes + ' отв., питание от ' + (b.feed.startsWith('выход') ? b.feed.replace(/^выход N /, 'выхода N ') : b.feed)),
      ...(asm.buses.filter(b => b.kind === 'n').length > 2 ? ['Шины N разных УЗО между собой не соединяйте.'] : [])
    ],
    add: [...m.buses.map((_, i) => 'bus:' + i), ...feeds.map(({ i }) => 'wire:' + i)]
  });
  if (m.input) {
    const ins = m.wires.map((w, i) => ({ w, i })).filter(({ w }) => w.k === 'in');
    const ph: Core[] = three ? ['L1', 'L2', 'L3'] : ['L'];
    push({
      kind: 'feed',
      title: 'Кабель ввода',
      lead: 'Заведите кабель ввода' + (m.input.cable ? ' ' + m.input.cable + ' мм²' : '') + ': ' + coreText([...ph, 'N']) + ' на вводной автомат сверху, PE ' + wireColor('PE') + ' на шину PE.',
      items: a.c.house && !a.c.sub ? ['Частный дом: PEN разделите на PE и N на вводе, после разделения шины N и PE не соединяйте.'] : ['Кабель ввода подключайте при снятом напряжении.'],
      add: ['input', ...ins.map(({ i }) => 'wire:' + i)]
    });
  }
  asm.lines.forEach(l => {
    const x = a.rows[l.idx];
    const S = fs(x.r.S as number);
    const ph: Core[] = three && x.r.three ? ['L1', 'L2', 'L3'] : three ? [(l.phase === 'L2' || l.phase === 'L3' ? l.phase : 'L1') as Core] : ['L'];
    const devK = a.devs.findIndex(d => d.lid === x.l.id);
    const dev = a.devs[devK];
    const devName = (x.r.rcbo ? 'дифавтомат ' : 'автомат ') + l.dev;
    const wires = m.wires.map((w, i) => ({ w, i })).filter(({ w }) => w.k === 'line' && w.ref === l.g);
    const holes = m.buses.flatMap((b, bi) => b.holes.map((h, hi) => ({ h, key: 'hole:' + bi + ':' + hi }))).filter(({ h }) => h.t === l.g).map(o => o.key);
    push({
      kind: 'line',
      title: l.g + ' · ' + (l.name.trim() || 'Без названия'),
      lead: 'Провод ' + S + ' мм², ' + ph.join(', ') + ' на ' + devName + ' ' + l.g + ', N ' + nTo(l) + ', PE на шину PE.',
      items: [
        'Кабель ' + l.cable + (dev ? ', ' + where(devK) : ''),
        coreText(ph) + ': нижний зажим, ' + devName,
        'N ' + wireColor('N') + ': ' + nTo(l).replace(/^на /, ''),
        'PE ' + wireColor('PE') + ': шина PE',
        'Наконечники ' + l.ferrule
      ],
      add: ['tag:' + l.g, ...wires.map(({ i }) => 'wire:' + i)],
      focus: [...(devK >= 0 ? ['dev:' + devK] : []), ...holes]
    });
  });
  const marks = m.devs.map((d, i) => ({ d, i })).filter(({ d }) => d.g);
  push({
    kind: 'mark',
    title: 'Маркировка',
    lead: 'Подпишите автоматы номерами групп и наденьте бирки на кабели у щитка и у конца линии.',
    items: [
      ...(a.uzos.length ? ['На каждом УЗО подпишите помещение: ' + a.uzos.map(u => u.zone).join(', ')] : []),
      'Наклейки для принтера и бирки кабелей печатаются в «Приёмка → Документы».'
    ],
    add: marks.map(({ i }) => 'mark:' + i),
    focus: m.tags.map(t => 'tag:' + t.g)
  });
  push({
    kind: 'check',
    title: 'Проверка перед включением',
    lead: 'Протяните винты, сверьте фазы, нули и PE с листом сборки и замерьте изоляцию до подачи напряжения.',
    items: [...asm.notes, 'Результаты замеров вносятся в «Приёмка → Замеры».'],
    add: []
  });
  const at = new Map<string, number>();
  steps.forEach((s, i) => s.add.forEach(k => at.set(k, i)));
  return { m, steps, at };
}

export type Box = [number, number, number, number];

const PAD = 28;
const MIN_W = 240;
const MIN_H = 180;

export function partBox(m: Mount, key: string): Box | null {
  const [kind, a, b] = key.split(':');
  const i = Number(a);
  if (kind === 'plate') return [0, 0, m.w, m.h];
  if (kind === 'rail') return m.rails[i] ? [m.rails[i].x, m.rails[i].y, m.rails[i].w, 18] : null;
  if (kind === 'dev') return m.devs[i] ? [m.devs[i].x, m.devs[i].y, m.devs[i].w, m.devs[i].h] : null;
  if (kind === 'mark') return m.devs[i] ? [m.devs[i].x, m.devs[i].y + m.devs[i].h, m.devs[i].w, 10] : null;
  if (kind === 'comb') return m.combs[i] ? [m.combs[i].x, m.combs[i].y - 12, m.combs[i].w, 18] : null;
  if (kind === 'bus') return m.buses[i] ? [m.buses[i].x, m.buses[i].y - 6, m.buses[i].w, 56] : null;
  if (kind === 'hole') {
    const h = m.buses[i]?.holes[Number(b)];
    return h ? [h.x - 6, m.buses[i].y - 6, 12, 12] : null;
  }
  if (kind === 'tag') {
    const t = m.tags.find(x => x.g === a);
    return t ? [t.x, t.y, t.w, t.h] : null;
  }
  if (kind === 'input') return m.input ? [m.input.x, m.input.y, m.input.w + 70, m.input.h] : null;
  if (kind === 'wire') {
    const w = m.wires[i];
    if (!w) return null;
    const xs = w.pts.map(p => p[0]);
    const ys = w.pts.map(p => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  }
  return null;
}

export function stepView(p: BuildPlan, cur: number): Box {
  const full: Box = [0, 0, p.m.w, p.m.h];
  const s = p.steps[cur];
  const keys = [...s.add, ...s.focus];
  const rails = p.m.rails.map((r, i) => ({ r, i })).filter(({ r }) => keys.some(k => {
    const b = k.startsWith('dev:') ? partBox(p.m, k) : null;
    return b !== null && r.y >= b[1] && r.y <= b[1] + b[3];
  })).map(({ i }) => 'rail:' + i);
  const boxes = [...keys, ...rails].map(k => partBox(p.m, k)).filter((x): x is Box => x !== null);
  if (!boxes.length || s.add.includes('plate')) return full;
  let x0 = Math.min(...boxes.map(b => b[0])) - PAD;
  let y0 = Math.min(...boxes.map(b => b[1])) - PAD;
  let x1 = Math.max(...boxes.map(b => b[0] + b[2])) + PAD;
  let y1 = Math.max(...boxes.map(b => b[1] + b[3])) + PAD;
  if (x1 - x0 < MIN_W) {
    const c = (x0 + x1) / 2;
    x0 = c - MIN_W / 2;
    x1 = c + MIN_W / 2;
  }
  if (y1 - y0 < MIN_H) {
    const c = (y0 + y1) / 2;
    y0 = c - MIN_H / 2;
    y1 = c + MIN_H / 2;
  }
  const w = Math.min(p.m.w, x1 - x0);
  const h = Math.min(p.m.h, y1 - y0);
  const x = Math.round(Math.max(0, Math.min(p.m.w - w, x0)));
  const y = Math.round(Math.max(0, Math.min(p.m.h - h, y0)));
  return [x, y, Math.round(w), Math.round(h)];
}

export function partState(p: BuildPlan, cur: number, key: string): PartState {
  const s = p.steps[cur];
  if (s.kind === 'check') return 'on';
  if (s.focus.includes(key)) return 'focus';
  const i = p.at.get(key);
  if (i === undefined || i > cur) return 'hide';
  return i === cur ? 'new' : 'done';
}
