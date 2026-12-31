import type { LineType } from './types';
import type { Part, PartAct, PartCable, PartDevKind, PartLine, PartPoint, PartPointKind } from './partdata';
import { DEV_IN, PART_MAX, PART_SECS } from './partdata';
import type { MassAct } from './partedit';
import { addDev, addLine, addPoint, addRoom, appOf, byHand, massPlan, patchDev, patchLine, roomNames } from './partedit';
import { addNote } from './partsteps';
import { KIND_RULES, kindOf, plainText, saidTitle } from './roomkinds';
import { fs } from './format';
import { nid } from './ids';

type Fixed = Exclude<PartAct, 'move'>;

export interface SayApp { name: string; w: number; said?: true }

interface Base { id: string; raw: string; left?: string }
export type SayPoint = Base & { k: 'point'; zone: string; pt: PartPointKind; act: PartAct; n: number; all?: true; m?: number; name?: string };
export type SayLine = Base & { k: 'line'; zone: string; name: string; type: LineType; act: Fixed; cable: PartCable; len?: number; app?: SayApp; three?: true; pts?: { k: PartPointKind; n: number } };
export type SayDev = Base & { k: 'dev'; dev: PartDevKind; act: Fixed; n: number; In?: number; curve?: 'B' | 'C' | 'D'; to?: number; ma?: number; mod?: number };
export type SayPanel = Base & { k: 'panel' };
export type SayMass = Base & { k: 'mass'; zone: string; what: MassAct };
export type SayRoom = Base & { k: 'room'; name: string };
export type SayNote = Base & { k: 'note'; text: string };
export type Say = SayPoint | SayLine | SayDev | SayMass | SayPanel | SayRoom | SayNote;

export const SAY_MAX = 1000;
const COUNT_MAX = 60;

const ONES: Record<string, number> = {
  ноль: 0, один: 1, одна: 1, одно: 1, одну: 1, одного: 1, одной: 1, одному: 1, два: 2, две: 2, двух: 2, двум: 2, пара: 2, пару: 2, три: 3, трех: 3, трем: 3, четыре: 4, четырех: 4,
  пять: 5, пяти: 5, шесть: 6, шести: 6, семь: 7, семи: 7, восемь: 8, восьми: 8, девять: 9, девяти: 9, десять: 10, десяти: 10, одиннадцать: 11, двенадцать: 12, тринадцать: 13,
  четырнадцать: 14, пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18, девятнадцать: 19
};
const TENS: Record<string, number> = { двадцать: 20, двадцати: 20, тридцать: 30, тридцати: 30, сорок: 40, сорока: 40, пятьдесят: 50, шестьдесят: 60, семьдесят: 70, восемьдесят: 80, девяносто: 90 };
const HUNDREDS: Record<string, number> = { сто: 100, ста: 100, двести: 200, триста: 300, четыреста: 400, пятьсот: 500, шестьсот: 600, семьсот: 700, восемьсот: 800, девятьсот: 900 };

const own = (d: Record<string, number>, w: string | undefined): number | undefined => (w !== undefined && Object.prototype.hasOwnProperty.call(d, w) ? d[w] : undefined);
const isNum = (w: string | undefined): boolean => w !== undefined && (/^\d+(?:\.\d+)?$/.test(w) || [ONES, TENS, HUNDREDS].some(d => own(d, w) !== undefined));
const HALF_UNIT = /^(?:квадрат|квт|киловат|мм|кв)/;

function numberAt(t: readonly string[], i: number): [number, number] | null {
  if (/^\d+(?:\.\d+)?$/.test(t[i])) return [Number(t[i]), i + 1];
  let v = 1;
  let at = i;
  const small = (): number | null => {
    let s: number | null = null;
    for (const d of [HUNDREDS, TENS, ONES]) {
      const x = own(d, t[at]);
      if (x === undefined || (d === ONES && s !== null && s % 100 !== 0 && x > 9)) continue;
      s = (s ?? 0) + x;
      at += 1;
    }
    return s;
  };
  if (!/^тысяч[аиу]?$/.test(t[at])) {
    const s = small();
    if (s === null) return null;
    v = s;
  }
  if (/^тысяч[аиу]?$/.test(t[at] ?? '')) {
    at += 1;
    v = v * 1000 + (small() ?? 0);
  }
  return [v, at];
}

export function digits(text: string): string {
  const t = plainText(text).replace(/(\d),(\d)/g, '$1.$2').replace(/(?<![а-я])полметра(?![а-я])/g, '0.5 метра').replace(/(?<![а-я])зал[еау](?![а-я])/g, 'зал').split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let i = 0;
  while (i < t.length) {
    if (/^полтор[аы]$/.test(t[i])) {
      out.push('1.5');
      i += 1;
      continue;
    }
    const got = numberAt(t, i);
    if (!got) {
      out.push(t[i]);
      i += 1;
      continue;
    }
    let [v, at] = got;
    if (t[at] === 'с' && t[at + 1] === 'половиной') {
      v += 0.5;
      at += 2;
    } else if (/^цел(?:ых|ая|ые)$/.test(t[at] ?? '')) {
      const f = numberAt(t, at + (t[at + 1] === 'и' ? 2 : 1));
      if (f) {
        v += f[0] / (/^сот/.test(t[f[1]] ?? '') ? 100 : 10);
        at = f[1] + (/^(?:десят|сот)/.test(t[f[1]] ?? '') ? 1 : 0);
      }
    } else if (/^(?:и|запятая|точка)$/.test(t[at] ?? '')) {
      const f = numberAt(t, at + 1);
      if (f && f[0] < 10 && Number.isInteger(f[0]) && Number.isInteger(v) && (t[at] !== 'и' || HALF_UNIT.test(t[f[1]] ?? ''))) {
        v += f[0] / 10;
        at = f[1];
      }
    }
    out.push(String(Math.round(v * 1000) / 1000));
    i = at;
  }
  return out.join(' ');
}

interface Clause { from: number; to: number; soft: boolean; text: string }

const BREAK = /[\n;!?:]+|\.(?!\d)|,(?!\d)|(?<=\s)(?:и|еще|ещё|потом|затем|плюс)(?=\s)|(?<=\s(?:квт|киловатт?[а-я]*|вт|ватт?[а-я]*)\s)(?=(?:автомат|узо|диф))/giu;

function clausesOf(text: string): Clause[] {
  const out: Clause[] = [];
  let from = 0;
  let soft = false;
  const push = (to: number): void => {
    const s = text.slice(from, to);
    const lead = s.length - s.trimStart().length;
    if (s.trim()) out.push({ from: from + lead, to: from + s.trimEnd().length, soft, text: s.trim() });
  };
  for (const m of text.matchAll(BREAK)) {
    const end = m.index + m[0].length;
    const word = plainText(m[0]);
    if (word === 'и') {
      const before = plainText(text.slice(0, m.index)).trim().split(/\s+/).pop();
      const [next, unit] = plainText(text.slice(end)).trim().split(/\s+/);
      if (isNum(before) && isNum(next) && HALF_UNIT.test(unit ?? '')) continue;
    }
    if (word === '.' && /(?:^|\s)кв$/i.test(text.slice(0, m.index))) continue;
    push(m.index);
    from = end;
    soft = !/[\n;.!?]/.test(m[0]);
  }
  push(text.length);
  return out;
}

const W = '(?<![а-яa-z0-9])';
const E = '(?![а-яa-z0-9])';
const word = (body: string): RegExp => new RegExp(W + '(?:' + body + ')' + E);
const NUM = '(\\d+(?:\\.\\d+)?)';

class Text {
  s: string;
  constructor(s: string) {
    this.s = s;
  }
  take(rx: RegExp): RegExpMatchArray | null {
    const m = this.s.match(rx);
    if (m) this.s = this.s.slice(0, m.index) + ' ' + this.s.slice((m.index ?? 0) + m[0].length);
    return m;
  }
  keep(rx: RegExp, ok: (m: RegExpMatchArray) => boolean): RegExpMatchArray | null {
    const m = this.s.match(rx);
    return m && ok(m) ? this.take(rx) : null;
  }
}

const HOLD = word('не\\s+(?:трога|меня|замен)[а-я]*');
const ACTS: readonly [PartAct, RegExp][] = [
  ['swap', word('(?:замен|смен|помен|поменя|переделат|переделыв)[а-я]*')],
  ['off', word('(?:снять|сним|убрать|убер|убир|демонт|удал)[а-я]*')],
  ['move', word('(?:перенес|перенос|перемест|передвин|сдвин)[а-я]*')],
  ['new', word('(?:добав|постав|установ|провести|проведем|проложит|протянут|подключит|сделать)[а-я]*|нов(?:ый|ая|ое|ые|ую|ых|ой|ого)')],
  ['keep', word('(?:есть|стоит|стоят|стояло|уже|остав[а-я]*|остается|остаются|имеется|имеются|сейчас|существующ[а-я]*|стар(?:ый|ая|ое|ые|ую|ых|ой|ого))')]
];
const ALL = word('все|всю|весь|вся|всех|полностью|целиком');
const TROUBLE = /искр|гре(?:ет|ют)|плав|гор(?:ит|ел|ят)|выбив|отключа(?:ет|ло)|трещ|пахн|мига|щелка|болта|слома|треснут|(?<![а-я])не\s+работ/;
const PANEL = word('щит(?:ок|ка|а)?');
const NOT = word('не|нет|нельзя');
const NO_PE = word('(?:без|нет)\\s+(?:за)?земл[а-я]*');
const REMARK = /^\s*(?:замечани[еяй]|заметк[аиу]|примечани[ея]|запиши|запомни)(?![а-яё])[\s:,.—-]*/iu;

const SOCKET = 'розет[а-я]*';
const SWITCH = 'выключател[а-я]*';
const LIGHT = 'светильник[а-я]*|люстр[а-я]*|ламп[а-я]*|спот(?:а|ов|ы)?|точ[а-я]*\\s+света|освещени[а-я]*|свет(?:а|у)?';
const OUTPUT = 'вывод[а-я]*';
const LINE = word('лини[а-я]*|групп[а-я]*|кабел[а-я]*|провод(?:ка|ку|ки|кой)');
const POINT_RX: readonly [PartPointKind, string][] = [['s', SOCKET], ['w', SWITCH], ['l', LIGHT], ['o', OUTPUT]];

const LOADS: readonly [string, RegExp][] = [
  ['Варочная панель', word('вароч[а-я]*(?:\\s+(?:панел|поверхност)[а-я]*)?|индукци[а-я]*')],
  ['Духовой шкаф', word('духов[а-я]*(?:\\s+шкаф[а-я]*)?')],
  ['Электроплита', word('(?:электро)?плит(?:а|у|ы|е|ой)')],
  ['Водонагреватель', word('бойлер[а-я]*|водонагрев[а-я]*')],
  ['Стиральная машина', word('стирал(?:ьн[а-я]*(?:\\s+машин[а-я]*)?|к[а-я]*)')],
  ['Посудомоечная машина', word('посудомо[а-я]*(?:\\s+машин[а-я]*)?')],
  ['Кондиционер', word('кондиционер[а-я]*|сплит[а-я-]*')],
  ['Тёплый пол', word('тепл[а-я]*\\s+пол[а-я]*')],
  ['Зарядка электромобиля', word('зарядк[а-я]*(?:\\s+(?:для\\s+)?(?:электро(?:мобил|кар)|авто|машин)[а-я]*)?')]
];

const DEVS: readonly [PartDevKind, RegExp][] = [
  ['in', word('вводн[а-я]*(?:\\s+автомат[а-я]*)?')],
  ['rcbo', word('диф(?:ф)?(?:автомат|\\s+автомат)?[а-я]*|дифференциальн[а-я]*\\s+автомат[а-я]*')],
  ['rcd', word('узо')],
  ['vr', word('реле\\s+напряжени[а-я]*')],
  ['spd', word('узип')],
  ['mcb', word('автоматическ[а-я]*\\s+выключател[а-я]*|автомат(?:а|ов|ы|ом|у)?|пробк[а-я]*|пробок')]
];

const FILLER = new RegExp(W + '(?:в|во|на|из|у|к|ко|с|со|под|для|от|до|по|за|при|через|там|тут|здесь|тоже|также|надо|нужно|нужна|нужны|нужен|будет|будут|отдельн[а-я]*|щит(?:ок|ке|ка|ку|е|а|у)?|номинал[а-я]*|шт(?:ук[аи]?)?|провод(?:а|ом|ов)?|длин[а-я]*|сечени[а-я]*|петл[а-я]*|изоляци[а-я]*|сопротивлени[а-я]*|мощност[а-я]*|метр[а-я]*|ид[её]т|идут)' + E, 'g');

const leftOf = (s: string): string => s.replace(FILLER, ' ').replace(/[^а-яa-z0-9.²%]+/g, ' ').replace(/\s+/g, ' ').trim();

const real = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;

interface Wire { cable: PartCable; m?: number; three?: true; any: boolean }

function wireOf(t: Text): Wire {
  const cable: PartCable = {};
  const was = t.s;
  if (t.take(word('алюмини[а-я]*|аллюмини[а-я]*'))) cable.metal = 'al';
  else if (t.take(word('мед(?:ь|и|ью|н[а-я]*)'))) cable.metal = 'cu';
  const secs = cable.metal ? PART_SECS[cable.metal] : [...PART_SECS.cu, ...PART_SECS.al];
  const unit = '(?:\\s*(?:кв\\.?\\s*)?мм(?:2|²|\\s+квадрат[а-я]*)?|\\s*квадрат[а-я]*)';
  const okSec = (m: RegExpMatchArray): boolean => secs.includes(Number(m[m.length - 1]));
  let three: true | undefined;
  const cores = t.keep(new RegExp(W + '([2-5])\\s*(?:на|по|х|x|\\*)\\s*' + NUM + unit + '?(?!\\s*(?:м|метр|квт|ампер|а)(?![а-я]))' + E), okSec);
  if (cores) {
    cable.sec = Number(cores[2]);
    cable.pe = cores[1] === '3' || cores[1] === '5' ? 'yes' : 'no';
    if (Number(cores[1]) > 3) three = true;
  } else {
    const sec = t.keep(new RegExp(W + NUM + unit + E), okSec) ?? (cable.metal ? t.keep(new RegExp(W + NUM + E + '(?!\\s*(?:м|метр|квт|киловат|вт|ват|шт|мом|мегаом|ом|а|ампер))'), okSec) : null);
    if (sec) cable.sec = Number(sec[1]);
  }
  if (t.take(NO_PE)) cable.pe = 'no';
  else if (t.take(word('с\\s+(?:за)?земл[а-я]*'))) cable.pe = 'yes';
  const ins = t.take(new RegExp(W + NUM + '\\s*(?:мом|мегаом[а-я]*)' + E));
  if (ins) cable.ins = Number(ins[1]);
  const zs = t.keep(new RegExp(W + NUM + '\\s*ом[а-я]*' + E), m => Number(m[1]) >= 0.01);
  if (zs) cable.zs = Number(zs[1]);
  const m = t.keep(new RegExp(W + NUM + '\\s*(?:м|метр[а-я]*)(?![а-яa-z0-9²])'), x => Number(x[1]) > 0 && Number(x[1]) <= PART_MAX.len);
  return real({ cable, m: m ? Number(m[1]) : undefined, three, any: t.s !== was });
}

function countOf(t: Text, noun: string): number | undefined {
  const ok = (m: RegExpMatchArray): boolean => Number(m[1]) >= 1 && Number(m[1]) <= COUNT_MAX;
  const before = t.keep(new RegExp(W + '(\\d+)(?:\\s+шт[а-я]*)?(?=\\s+(?:[а-я]+\\s+)?(?:' + noun + ')' + E + ')'), ok);
  const got = before ?? t.keep(new RegExp('(?<=' + W + '(?:' + noun + ')\\s+)(\\d+)(?=\\s*(?:шт[а-я]*)?\\s*$)'), ok);
  t.take(word(noun));
  return got ? Number(got[1]) : undefined;
}

function devOf(t: Text, dev: PartDevKind, split: number, swap = false): Pick<SayDev, 'dev' | 'n' | 'In' | 'to' | 'curve' | 'ma' | 'mod'> {
  const okIn = (m: RegExpMatchArray): boolean => DEV_IN.includes(Number(m[m.length - 1]));
  const pre = new Text(split < 0 ? '' : t.s.slice(0, split));
  const post = new Text(split < 0 ? t.s : t.s.slice(split));
  const both = [post, pre];
  const first = (rx: RegExp, ok: (m: RegExpMatchArray) => boolean): RegExpMatchArray | null => both.reduce<RegExpMatchArray | null>((m, x) => m ?? x.keep(rx, ok), null);
  const ma = first(new RegExp(W + '(\\d+)\\s*(?:ма|миллиампер[а-я]*)' + E), m => [10, 30, 100, 300].includes(Number(m[1])));
  const poles = first(word('(одно|двух|трех|четырех|[1-4])[\\s-]?полюсн[а-я]*'), () => true);
  const to = swap ? post.keep(new RegExp(W + 'на\\s+(\\d+)(?:\\s*(?:а|ампер[а-я]*))?' + E), okIn) : null;
  const mark = first(new RegExp(W + '((?:[bcd]|цэ|це|бэ|бе|дэ|де)[\\s-]?|[свд]-?)(\\d+)(?:\\s*(?:а|ампер[а-я]*))?' + E), okIn);
  const amp = mark ?? first(new RegExp(W + '(\\d+)[\\s-]*(?:а|ампер[а-я]*)' + E), okIn);
  let In = amp ? Number(amp[amp.length - 1]) : undefined;
  let n = 1;
  const bare = new RegExp(W + '(\\d+)' + E + '(?!\\s*(?:а|ампер[а-я]*|ма|миллиампер[а-я]*|квт|киловат[а-я]*|вт|ват[а-я]*|м|метр[а-я]*|мм|квадрат[а-я]*)' + E + ')');
  if (In === undefined) {
    const at = post.keep(new RegExp(W + '(?:на|по)\\s+(\\d+)' + E), okIn) ?? (split < 0 ? null : post.keep(bare, okIn));
    if (at) In = Number(at[1]);
  }
  const rest = split < 0 ? post : pre;
  const many = rest.keep(bare, m => Number(m[1]) >= 1 && Number(m[1]) <= COUNT_MAX);
  if (many) {
    const v = Number(many[1]);
    if (split < 0 && In === undefined && DEV_IN.includes(v)) In = v;
    else n = v;
  }
  t.s = pre.s + ' ' + post.s;
  const sign = mark?.[1][0];
  const curve = !sign ? undefined : /[bбв]/.test(sign) ? 'B' as const : /[dд]/.test(sign) ? 'D' as const : 'C' as const;
  const mod = poles ? ({ одно: 1, двух: 2, трех: 3, четырех: 4 }[poles[1]] ?? Number(poles[1])) : undefined;
  return real({ dev, n, In, to: to ? Number(to[1]) : undefined, curve, ma: ma ? Number(ma[1]) : undefined, mod });
}

const same = (a: string, b: string): boolean => plainText(a).trim() === plainText(b).trim();

function zoneOf(t: Text, rooms: readonly string[]): { name: string; whole: boolean } | null {
  const named = [...rooms].sort((a, b) => b.length - a.length).find(r => new RegExp(W + plainText(r).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + E).test(t.s));
  if (named) {
    t.s = t.s.replace(plainText(named), ' ');
    return { name: named, whole: false };
  }
  for (const [k, , rx] of KIND_RULES) {
    const m = t.take(new RegExp(rx));
    if (!m) continue;
    const said = m[0].trim();
    const whole = /[ую]$/.test(said.split(/\s+/)[0]) && !/(?:^|\s)(?:в|во|на|под|за)\s*$/.test(t.s.slice(0, m.index));
    const mine = rooms.filter(r => kindOf(r) === k);
    const no = mine.length > 1 ? t.keep(/(?<=\s)(\d)(?=\s|$)/, x => mine.some(r => r.endsWith(' ' + x[1]))) : null;
    return { name: (no ? mine.find(r => r.endsWith(' ' + no[1])) : undefined) ?? mine[0] ?? saidTitle(said, k), whole };
  }
  return null;
}

function actOf(t: Text): PartAct | null {
  if (t.take(HOLD)) return 'keep';
  let best: { act: PartAct; at: number } | null = null;
  for (const [act, rx] of ACTS) {
    const at = t.s.match(rx)?.index;
    if (at !== undefined && (!best || at < best.at)) best = { act, at };
  }
  for (const [, rx] of ACTS) while (t.take(rx));
  return best?.act ?? null;
}

export function sayOf(text: string, p: Part): Say[] {
  const src = text.slice(0, SAY_MAX);
  const remark = src.match(REMARK);
  if (remark) {
    const rest = src.slice(remark[0].length).trim();
    return rest ? [{ id: nid(), raw: rest, k: 'note', text: rest.slice(0, PART_MAX.text) }] : [];
  }
  const out: Say[] = [];
  const rooms = roomNames(p);
  let zone = p.rooms.find(r => r.on)?.name ?? rooms[0] ?? '';
  let begun = 0;
  let placed = false;
  let also: string[] = [];
  let said: PartAct | null = null;
  let dev: PartDevKind | null = null;
  let noteAt: Clause | null = null;
  const usual: PartAct = p.scen === 'add' || p.scen === 'power' ? 'new' : 'keep';
  for (const c of clausesOf(src)) {
    if (!c.soft) {
      said = null;
      begun = out.length;
      placed = false;
      also = [];
    }
    const t = new Text(digits(c.text));
    if (!leftOf(t.s) && !HOLD.test(t.s) && !PANEL.test(t.s)) continue;
    const base = { id: nid(), raw: c.text };
    const note = (): void => {
      const prev = out[out.length - 1];
      if (c.soft && noteAt && prev?.k === 'note') {
        const all = src.slice(noteAt.from, c.to).slice(0, PART_MAX.text);
        out[out.length - 1] = { ...prev, raw: all, text: all };
        return;
      }
      noteAt = c;
      out.push({ ...base, k: 'note', text: c.text.slice(0, PART_MAX.text) });
    };
    const push = (x: Say): void => {
      noteAt = null;
      const left = leftOf(t.s);
      const it = left ? { ...x, left } : x;
      if ('zone' in it) for (const z of also) out.push({ ...it, id: nid(), zone: z });
      also = [];
      out.push(it);
    };
    if (TROUBLE.test(t.s) || NOT.test(t.s.replace(NO_PE, ' ').replace(HOLD, ' '))) {
      note();
      continue;
    }
    const at = zoneOf(t, rooms);
    if (at) {
      zone = at.name;
      if (!rooms.some(r => same(r, zone))) rooms.push(zone);
      if (!placed) for (let i = begun; i < out.length; i += 1) {
        const x = out[i];
        if ('zone' in x) out[i] = { ...x, zone };
      }
      placed = true;
    }
    if (at && !leftOf(t.s)) {
      also.push(zone);
      continue;
    }
    if (!at) also = [];
    const told = actOf(t);
    if (told) said = told;
    const rest = t.take(word('остальн[а-я]*'));
    if (rest && (told === 'keep' || said === 'keep')) {
      push({ ...base, k: 'mass', zone, what: 'rest' });
      continue;
    }
    const all = !!t.take(ALL);
    const act = said ?? usual;
    const fixed: Fixed | null = act === 'move' ? null : act;

    const hit = DEVS.find(([, rx]) => rx.test(t.s));
    if (hit || (dev && c.soft && /^\s*(?:\d+\s+)?(?:(?:на|по)\s+)?\d+(?:\s*(?:а|ампер[а-я]*))?\s*$/.test(t.s))) {
      const kind: PartDevKind = hit?.[0] ?? dev ?? 'mcb';
      if (hit) {
        const m = t.s.match(hit[1]);
        t.take(hit[1]);
        if (act === 'move') {
          note();
          continue;
        }
        dev = kind;
        const got = devOf(t, kind, m?.index ?? 0, act === 'swap');
        push({ ...base, k: 'dev', act: said && said !== 'move' ? said : 'keep', ...got });
      } else push({ ...base, k: 'dev', act: said && said !== 'move' ? said : 'keep', ...devOf(t, kind, -1) });
      continue;
    }
    dev = null;
    if (told === 'swap' && PANEL.test(t.s) && !leftOf(t.s)) {
      push({ ...base, k: 'panel' });
      continue;
    }

    const load = LOADS.find(([, rx]) => rx.test(t.s));
    const point = POINT_RX.find(([, rx]) => word(rx).test(t.s));
    const line = LINE.test(t.s);
    if (load) {
      t.take(load[1]);
      const kw = t.keep(new RegExp(W + NUM + '\\s*(квт|киловат[а-я]*|вт|ват[а-я]*)' + E), m => {
        const w = Number(m[1]) * (/^к/.test(m[2]) ? 1000 : 1);
        return w > 0 && w <= PART_MAX.w;
      });
      const w = kw ? Math.round(Number(kw[1]) * (/^к/.test(kw[2]) ? 1000 : 1)) : appOf(load[0]).w;
      const pt = point?.[0] === 's' ? 's' : 'o';
      const n = point ? countOf(t, point[1]) ?? 1 : 1;
      if (line) t.take(LINE);
      if (!fixed) {
        const { m } = wireOf(t);
        push(real({ ...base, k: 'point' as const, zone, pt, act, n, m, name: load[0] }));
        continue;
      }
      const wire = wireOf(t);
      push(real({ ...base, k: 'line' as const, zone, name: load[0], type: 'power' as const, act: fixed, app: real({ name: load[0], w, said: kw ? true as const : undefined }), ...lenOf(fixed, wire), three: wire.three, pts: { k: pt, n } } as SayLine));
      continue;
    }
    if (line) {
      t.take(LINE);
      if (all && !point && (act === 'swap' || act === 'off')) {
        push({ ...base, k: 'mass', zone, what: act });
        continue;
      }
      if (!fixed) {
        note();
        continue;
      }
      const n = point ? countOf(t, point[1]) : undefined;
      const wire = wireOf(t);
      const type: LineType = point?.[0] === 'l' || point?.[0] === 'w' ? 'light' : point?.[0] === 'o' ? 'power' : 'socket';
      const name = !point ? (fixed === 'new' ? 'Новая линия' : 'Линия') : type === 'light' ? 'Свет' : type === 'socket' ? 'Розетки' : 'Линия';
      push(real({ ...base, k: 'line' as const, zone, name, type, act: fixed, ...lenOf(fixed, wire), three: wire.three, pts: point && n ? { k: point[0], n } : undefined } as SayLine));
      continue;
    }
    if (point) {
      const [k, noun] = point;
      const have = all ? p.points.filter(q => q.k === k && q.act === 'keep' && same(q.zone, zone)).reduce((s, q) => s + q.n, 0) : 0;
      const n = countOf(t, noun) ?? (have || 1);
      const m = act === 'new' || act === 'move' ? wireOf(t).m : undefined;
      push(real({ ...base, k: 'point' as const, zone, pt: k, act, n, all: have ? true as const : undefined, m }));
      continue;
    }
    const prev = out[out.length - 1];
    if (c.soft && prev?.k === 'line' && !told && !at) {
      const more = new Text(t.s);
      const wire = wireOf(more);
      const left = leftOf(more.s);
      if (wire.any && !left) {
        out[out.length - 1] = real({ ...prev, raw: prev.raw + ', ' + c.text, ...lenOf(prev.act, wire, prev.cable, prev.len), three: wire.three ?? prev.three });
        continue;
      }
    }
    if (leftOf(t.s)) note();
    else if ((all || at?.whole) && (act === 'swap' || act === 'off') && told) push({ ...base, k: 'mass', zone, what: act });
    else if (at && told === 'new' && !roomNames(p).some(r => same(r, zone))) push({ ...base, k: 'room', name: zone });
  }
  return out;
}

function lenOf(act: Fixed, w: Wire, was: PartCable = {}, len?: number): { cable: PartCable; len?: number } {
  const old = act === 'keep' || act === 'off';
  const cable = { ...was, ...w.cable, ...(old && w.m ? { len: w.m } : {}) };
  return { cable, ...(!old && (w.m ?? len) ? { len: w.m ?? len } : {}) };
}

const roomIn = (p: Part, zone: string): Part => (zone && !roomNames(p).some(r => same(r, zone)) ? addRoom(p, zone, !p.rooms.length) : p);

function putPoints(p: Part, zone: string, k: PartPointKind, act: PartAct, n: number, more: Partial<PartPoint> = {}): Part {
  let q = p;
  for (let rest = n; rest > 0; rest -= 20) q = addPoint(q, { zone, k, act, n: Math.min(20, rest), ...more });
  return q;
}

function applyPoint(p: Part, x: SayPoint): Part {
  const mine = (q: PartPoint): boolean => q.k === x.pt && same(q.zone, x.zone);
  const line = p.points.find(q => mine(q) && q.line)?.line;
  const more = real({ line, m: x.m, name: x.name });
  if (x.act === 'new') return putPoints(p, x.zone, x.pt, 'new', x.n, more);
  if (x.act === 'keep') return putPoints({ ...p, points: p.points.filter(q => !(mine(q) && q.act === 'keep' && q.sure === 'no' && !q.photo)) }, x.zone, x.pt, 'keep', x.n, more);
  let need = x.n;
  const points = p.points.flatMap((q): PartPoint[] => {
    if (!need || !mine(q) || q.act !== 'keep') return [q];
    const n = Math.min(need, q.n);
    need -= n;
    const took: PartPoint = { ...q, ...real({ m: x.m, name: x.name }), act: x.act, n, sure: 'yes' };
    return n === q.n ? [took] : [{ ...q, n: q.n - n }, { ...took, id: nid() }];
  });
  return putPoints({ ...p, points: points.slice(0, PART_MAX.points) }, x.zone, x.pt, x.act, need, more);
}

const sameLine = (l: PartLine, x: SayLine): boolean => l.act !== 'new' && same(l.zone, x.zone) && (x.app ? same(l.name, x.app.name) || l.apps.some(a => same(a.name, x.app?.name ?? '')) : l.type === x.type);

export const targetOf = (p: Part, x: SayLine): PartLine | undefined => (x.act === 'new' ? undefined : p.lines.find(l => sameLine(l, x)));

function applyLine(p: Part, x: SayLine): Part {
  const old = x.act === 'keep' || x.act === 'off';
  const cable = old ? x.cable : {};
  const app = x.app ? { name: x.app.name, w: x.app.w, n: 1, ...(x.act === 'new' ? {} : { was: true as const }) } : null;
  const more = real({ len: x.len, three: x.three });
  const at = targetOf(p, x);
  let q = p;
  let id = at?.id;
  if (at) {
    const apps = app && x.app?.said ? [...at.apps.filter(a => !same(a.name, app.name)), app] : at.apps;
    q = patchLine(q, at.id, { ...more, apps, act: x.act, cable });
  } else {
    q = addLine(q, { name: x.name, type: x.type, zone: x.zone, act: x.act, apps: app ? [app] : [] });
    if (q === p) return p;
    id = q.lines[q.lines.length - 1].id;
    q = patchLine(q, id, { ...more, cable });
  }
  if (!x.pts || (at && x.app)) return q;
  return at ? applyPoint(q, { ...x, k: 'point', pt: x.pts.k, n: x.pts.n }) : putPoints(q, x.zone, x.pts.k, x.act, x.pts.n, real({ line: id, name: x.app?.name }));
}

function applyDev(p: Part, x: SayDev): Part {
  const v = real({ In: x.In, curve: x.curve, ma: x.ma, mod: x.mod });
  const more = x.to === undefined ? {} : { to: { In: x.to } };
  if (x.dev === 'in' && x.act !== 'new') {
    const at = p.devs.find(d => d.kind === 'in');
    if (at) return patchDev(p, at.id, { ...v, ...(x.act === 'keep' ? {} : { act: x.act }), ...more });
  }
  let q = p;
  let need = x.n;
  if (x.act === 'off' || x.act === 'swap') {
    const { act } = x;
    q = { ...q, devs: q.devs.map(d => {
      if (!need || d.kind !== x.dev || d.act !== 'keep' || (x.In !== undefined && d.In !== x.In) || (x.ma !== undefined && d.ma !== x.ma)) return d;
      need -= 1;
      return byHand({ ...d, act, ...more });
    }) };
  }
  for (; need > 0; need -= 1) q = addDev(q, { kind: x.dev, act: x.act, ...v, ...more });
  return q;
}

export function applySay(p: Part, list: readonly Say[]): Part {
  let q = p;
  for (const x of list) {
    if (x.k === 'note') q = addNote(q, 'todo', x.text);
    else if (x.k === 'mass') q = massPlan(q, x.zone, x.what).next;
    else if (x.k === 'panel') q = { ...q, panel: { ...q.panel, swap: true } };
    else if (x.k === 'room') q = roomIn(q, x.name);
    else if (x.k === 'dev') q = applyDev(q, x);
    else q = x.k === 'line' ? applyLine(roomIn(q, x.zone), x) : applyPoint(roomIn(q, x.zone), x);
    if (x.left) q = addNote(q, 'todo', x.raw);
  }
  return q;
}

export const wattsText = (w: number): string => (w >= 1000 ? fs(w / 1000) + ' кВт' : w + ' Вт');
