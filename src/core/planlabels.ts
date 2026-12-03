import type { PlanCounts, PlanKey } from './plan';
import { PLAN_KEYS } from './plan';

export const PLAN_TEXT_MAX = 20000;
export const KITCHEN_LIVING = 'Кухня-гостиная';

export interface PlanLabel {
  key: PlanKey;
  name: string;
  n: number;
}

export interface PlanLabels {
  counts: Partial<PlanCounts>;
  labels: PlanLabel[];
  names: string[];
}

type Kind = 'living' | 'generic' | 'kl' | 'kitchen' | 'bath' | 'combined' | 'wc' | 'toilet' | 'hall' | 'balcony';

const NO = '(?<![а-я])';
const RULES: [Kind, RegExp, string][] = [
  ['kl', /кухн[а-я]*[ \t]*[-–—/]?[ \t]*(?:гостин|столов)[а-я]*/g, KITCHEN_LIVING],
  ['combined', /совмещ[а-я]*[ \t]+(?:санузел|санузл[а-я]*|с[ \t]*[/.]?[ \t]*у)(?![а-я])/g, 'Санузел'],
  ['living', new RegExp(NO + 'гостин[а-я]*|' + NO + 'зал(?![а-я])', 'g'), 'Гостиная'],
  ['living', new RegExp(NO + 'спальн[а-я]*', 'g'), 'Спальня'],
  ['living', new RegExp(NO + 'детск[а-я]*', 'g'), 'Детская'],
  ['living', new RegExp(NO + 'кабинет[а-я]*', 'g'), 'Кабинет'],
  ['generic', new RegExp(NO + 'жил[а-я]*(?:[ \\t]+комнат[а-я]*)?|' + NO + 'комнат[а-я]*', 'g'), 'Жилая комната'],
  ['kitchen', new RegExp(NO + 'кухн[а-я]*', 'g'), 'Кухня'],
  ['bath', new RegExp(NO + '(?:ванн|душев)[а-я]*', 'g'), 'Ванная'],
  ['wc', new RegExp(NO + '(?:туалет|уборн)[а-я]*', 'g'), 'Туалет'],
  ['toilet', new RegExp(NO + '(?:санузел|санузл[а-я]*|с[ \\t]*[/.]?[ \\t]*у)(?![а-я])', 'g'), 'Санузел'],
  ['hall', new RegExp(NO + '(?:коридор|прихож|холл|тамбур)[а-я]*', 'g'), 'Коридор'],
  ['balcony', new RegExp(NO + '(?:балкон|лодж)[а-я]*', 'g'), 'Балкон']
];

const UPPER: Record<string, string> = { A: 'а', B: 'в', C: 'с', E: 'е', H: 'н', K: 'к', M: 'м', O: 'о', P: 'р', T: 'т', X: 'х', Y: 'у' };
const LOWER: Record<string, string> = { a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у' };

function normal(text: string): string {
  return String(text ?? '')
    .slice(0, PLAN_TEXT_MAX)
    .replace(/(?<![a-z])wc(?![a-z])/gi, 'туалет')
    .replace(/[A-Za-z]/g, ch => UPPER[ch] ?? LOWER[ch] ?? ch)
    .toLowerCase()
    .replace(/ё/g, 'е');
}

const clamp = (k: PlanKey, n: number): number => {
  const d = PLAN_KEYS.find(x => x.key === k);
  return d ? Math.min(d.max, Math.max(d.min, n)) : n;
};

export function readPlanLabels(text: string): PlanLabels {
  let t = normal(text);
  const hits: { kind: Kind; name: string; at: number }[] = [];
  for (const [kind, rx, name] of RULES) {
    t = t.replace(rx, (m: string, ...rest: unknown[]) => {
      const at = rest.find(x => typeof x === 'number') as number;
      hits.push({ kind, name, at });
      return ' '.repeat(m.length);
    });
  }
  hits.sort((a, b) => a.at - b.at);
  const count = (k: Kind): number => hits.filter(h => h.kind === k).length;
  const names = hits.filter(h => h.kind === 'kl' || h.kind === 'living').map(h => h.name);
  const living = names.length + count('generic');
  const kitchen = count('kitchen');
  let bath = count('bath') + count('combined');
  let wc = count('wc');
  let toilets = count('toilet');
  if (!bath && toilets) {
    bath = 1;
    toilets--;
  }
  wc += toilets;
  const hall = count('hall');
  const balcony = count('balcony');
  const counts: Partial<PlanCounts> = {};
  if (living) counts.room = clamp('room', living);
  if (kitchen || count('kl')) counts.kitchen = clamp('kitchen', kitchen);
  if (bath || wc) {
    counts.bath = clamp('bath', bath);
    counts.wc = clamp('wc', wc);
  }
  if (hall) counts.hall = clamp('hall', hall);
  if (balcony) counts.balcony = clamp('balcony', balcony);
  const labels: PlanLabel[] = [];
  const add = (key: PlanKey, name: string, n: number) => {
    if (n <= 0) return;
    const have = labels.find(l => l.name === name);
    if (have) have.n += n;
    else labels.push({ key, name, n });
  };
  hits.filter(h => h.kind === 'kl' || h.kind === 'living' || h.kind === 'generic').forEach(h => add('room', h.name, 1));
  add('kitchen', 'Кухня', kitchen);
  add('bath', bath && !count('bath') ? 'Санузел' : 'Ванная', bath);
  add('wc', 'Туалет', wc);
  add('hall', 'Коридор', hall);
  add('balcony', 'Балкон', balcony);
  return { counts, labels, names: names.slice(0, PLAN_KEYS[0].max) };
}

const KEY_ORDER = PLAN_KEYS.map(k => k.key);

export function readPlanScans(texts: string[]): PlanLabels {
  const all = texts.map(readPlanLabels);
  const counts: Partial<PlanCounts> = {};
  for (const r of all) {
    for (const k of Object.keys(r.counts) as PlanKey[]) counts[k] = Math.max(counts[k] ?? 0, r.counts[k] as number);
  }
  const labels: PlanLabel[] = [];
  for (const r of all) {
    for (const l of r.labels) {
      const have = labels.find(x => x.name === l.name);
      if (have) have.n = Math.max(have.n, l.n);
      else labels.push({ ...l });
    }
  }
  const bathNamed = labels.some(l => l.name === 'Ванная');
  const names = all.reduce<string[]>((best, r) => (r.names.length > best.length ? r.names : best), []);
  return {
    counts,
    labels: labels.filter(l => !(bathNamed && l.key === 'bath' && l.name === 'Санузел')).sort((a, b) => KEY_ORDER.indexOf(a.key) - KEY_ORDER.indexOf(b.key)),
    names
  };
}
