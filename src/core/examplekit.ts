import type { Line, Meas, Project, Row } from './types';
import type { PlanLevel, SitePlan } from './planpoints';
import type { Pay } from './paydata';
import type { FillMiss } from './planfill';
import { fillPlan } from './planfill';
import { planLens } from './floorplan';
import { calcAll } from './calc';
import { buildSpec } from './spec';
import { priceBook } from './refprices';
import { projectTotals } from './totals';
import { settle } from './payments';
import { payBase } from './cabinet';
import { round2 } from './format';
import { localDay } from './acts';
import { nid } from './ids';

export const DAY = 86_400_000;
export const TEACH = 'Учебный пример: так делать нельзя.';

export const dayAt = (now: number, days: number): string => localDay(now + days * DAY);

export const note = (t: string, at: number, done = false) => ({ id: nid(), t, at, ...(done ? { done: true } : {}) });

export interface Drawn {
  plan: SitePlan;
  lines: Line[];
  miss: FillMiss[];
}

export function drawn(levels: PlanLevel[], lines: Line[], more: Pick<SitePlan, 'way' | 'ways' | 'loops'> = {}): Drawn {
  const miss: FillMiss[] = [];
  const plan = levels.reduce<SitePlan>((p, _lv, i) => {
    const f = fillPlan(p, i, lines);
    miss.push(...f.miss);
    return f.plan;
  }, { levels, ...more });
  const free = lines.map((l): Line => ({ ...l, lenTyp: true }));
  const lens = planLens(undefined, plan, free);
  return {
    plan,
    miss,
    lines: lines.map(l => {
      const x = lens[l.id];
      return x ? { ...l, len: x.len, byPlan: x.run } : l;
    })
  };
}

export function moneyOf(p: Project): number {
  const a = calcAll(p.lines, p.cfg, p);
  const b = priceBook(buildSpec(a).map(i => i.name), {}, {}, p.market, p.address);
  return projectTotals(a, p, b.prices, b.labor).total;
}

export interface PayStep {
  name: string;
  share: number;
  due: string;
  got?: { at: string; note: string };
}

export function paidBy(p: Project, est: number, steps: PayStep[]): Pay {
  const { total } = payBase(p, est);
  const plan = steps.map(({ name, share, due }) => ({ id: nid(), name, share, due }));
  const upTo = (n: number): number => round2((total ?? 0) * steps.slice(0, n).reduce((s, x) => s + x.share, 0) / 100);
  const got = steps.flatMap(({ got: g }, i) => (g && total ? [{ id: nid(), at: g.at, sum: round2(upTo(i + 1) - upTo(i)), note: g.note }] : []));
  return settle({ plan, got }, total);
}

export function measured(x: Row, k: number, mates: number, zs: number): Meas {
  const loop = x.r.ik > 0 ? 230 / x.r.ik : zs;
  return {
    zs: round2(zs * (0.98 + (k % 3) * 0.01) + Math.max(0, loop - zs) * (0.64 + (k % 4) * 0.03)),
    ins: 180 + (k * 37) % 320,
    ...(x.r.rcd ? { leak: round2(x.r.ma / 3 / Math.max(1, mates) * (0.5 + (k % 3) * 0.1)), rcd: 16 + (k * 5) % 14 } : {})
  };
}
