import type { Calc, Line, Project } from './types';
import { allCalcs } from './boards';
import { calcAll } from './calc';
import { deliveredAt } from './stage';
import { mkLine } from './templates';
import { inName } from './protection';
import { fmt } from './format';

export interface Addon {
  id: string;
  title: string;
  make: () => Line;
}

export const ADDONS: Addon[] = [
  { id: 'ac', title: 'Кондиционер 1,2 кВт', make: () => mkLine('Кондиционер', 'power', 15, [['Кондиционер', 1200, 1]]) },
  { id: 'stove', title: 'Электроплита 7 кВт', make: () => mkLine('Электроплита', 'power', 12, [['Электроплита', 7000, 1]]) },
  { id: 'boiler', title: 'Водонагреватель 2 кВт', make: () => mkLine('Бойлер', 'power', 9, [['Водонагреватель', 2000, 1]]) },
  { id: 'floor', title: 'Тёплый пол 0,8 кВт', make: () => mkLine('Тёплый пол', 'power', 12, [['Тёплый пол', 800, 1]]) },
  { id: 'dish', title: 'Посудомоечная машина 2 кВт', make: () => mkLine('Посудомоечная машина', 'power', 10, [['Посудомоечная машина', 2000, 1]]) }
];

export function variantCalc(p: Project, excluded: string[], addons: string[]): Calc {
  const lines = p.lines.filter(l => !excluded.includes(l.id)).concat(ADDONS.filter(a => addons.includes(a.id)).map(a => a.make()));
  return calcAll(lines, p.cfg, { weak: p.weak, floor: p.floor, at: deliveredAt(p) });
}

export interface CompareRow {
  label: string;
  now: string;
  alt: string;
  worse: boolean | null;
}

const kw = (w: number): string => (w / 1000).toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' кВт';

export function compareRows(now: Calc, alt: Calc): CompareRow[] {
  const inLabel = (c: Calc): string => inName(c.c, c.inIn);
  const need3 = (c: Calc): string => (c.hint3 ? 'нужен трёхфазный' : (c.c.supply === 3 ? 'трёхфазный' : 'однофазный'));
  const sum = (c: Calc, of: (x: Calc) => number): number => allCalcs(c).reduce((n, x) => n + of(x), 0);
  const [size, altSize] = [now, alt].map(c => sum(c, x => x.size));
  const [issues, altIssues] = [now, alt].map(c => sum(c, x => x.issues));
  const sizes = (c: Calc): string => allCalcs(c).map(x => x.size).join(' + ') + ' мод.';
  return [
    { label: 'Расчётная мощность', now: kw(now.P), alt: kw(alt.P), worse: alt.P > now.P ? true : (alt.P < now.P ? false : null) },
    { label: now.c.supply === 3 ? 'Ток макс. фазы' : 'Ток ввода', now: fmt(now.Itot, 1) + ' А', alt: fmt(alt.Itot, 1) + ' А', worse: alt.Itot > now.Itot ? true : (alt.Itot < now.Itot ? false : null) },
    { label: 'Вводной автомат', now: inLabel(now), alt: inLabel(alt), worse: (alt.inIn ?? 0) > (now.inIn ?? 0) ? true : ((alt.inIn ?? 0) < (now.inIn ?? 0) ? false : null) },
    { label: 'Ввод', now: need3(now), alt: need3(alt), worse: alt.hint3 && !now.hint3 ? true : (!alt.hint3 && now.hint3 ? false : null) },
    { label: now.subs?.length || alt.subs?.length ? 'Щиток и подщитки' : 'Щиток', now: sizes(now), alt: sizes(alt), worse: altSize > size ? true : (altSize < size ? false : null) },
    { label: 'Групп с замечаниями', now: String(issues), alt: String(altIssues), worse: altIssues > issues ? true : (altIssues < issues ? false : null) },
    { label: 'Загрузка выделенной мощности', now: Math.round(now.P / (now.c.alloc * 10)) + ' %', alt: Math.round(alt.P / (alt.c.alloc * 10)) + ' %', worse: alt.P > now.P ? true : (alt.P < now.P ? false : null) }
  ];
}
