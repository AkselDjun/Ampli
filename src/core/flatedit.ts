import type { FloorKind, PlanItem, PlanLevel, WallKind } from './planpoints';
import type { Body } from './furnish';
import type { Flat3 } from './flat3d';
import { PLAN_ITEMS } from './planpoints';
import { toPlan } from './furnish';

export interface Dressing {
  items: PlanItem[];
  skins: { id: string; f?: FloorKind; c?: WallKind }[];
}

export interface Steps {
  past: Dressing[];
  next: Dressing[];
}

export const STEPS_MAX = 60;
export const NO_STEPS: Steps = { past: [], next: [] };

export const dressingOf = (lv: PlanLevel): Dressing => ({
  items: lv.items ?? [],
  skins: (lv.rooms ?? []).map(({ id, f, c }) => ({ id, ...(f ? { f } : {}), ...(c ? { c } : {}) }))
});

export function wear(lv: PlanLevel, d: Dressing): Pick<PlanLevel, 'items' | 'rooms'> {
  return {
    items: d.items.length ? d.items : undefined,
    rooms: lv.rooms?.map(r => {
      const own = d.skins.find(s => s.id === r.id);
      if (!own || (own.f === r.f && own.c === r.c)) return r;
      const { f: _f, c: _c, ...rest } = r;
      void _f;
      void _c;
      return { ...rest, ...(own.f ? { f: own.f } : {}), ...(own.c ? { c: own.c } : {}) };
    })
  };
}

export const remember = (s: Steps, was: Dressing): Steps => ({ past: [...s.past, was].slice(-STEPS_MAX), next: [] });

export const stepBack = (s: Steps, now: Dressing): { steps: Steps; to: Dressing } | null =>
  s.past.length ? { steps: { past: s.past.slice(0, -1), next: [now, ...s.next] }, to: s.past[s.past.length - 1] } : null;

export const stepOn = (s: Steps, now: Dressing): { steps: Steps; to: Dressing } | null =>
  s.next.length ? { steps: { past: [...s.past, now], next: s.next.slice(1) }, to: s.next[0] } : null;

export const withItems = (d: Dressing, items: PlanItem[]): Dressing => ({ ...d, items: items.slice(0, PLAN_ITEMS) });

export const withBody = (d: Dressing, flat: Flat3, id: string, b: Body): Dressing => {
  const item = toPlan(flat, b, id);
  return withItems(d, d.items.some(q => q.id === id) ? d.items.map(q => (q.id === id ? item : q)) : [...d.items, item]);
};

export const withSkin = (d: Dressing, room: string, v: { f?: FloorKind; c?: WallKind }): Dressing =>
  ({ ...d, skins: d.skins.map(s => (s.id === room ? { ...s, ...v } : s)) });
