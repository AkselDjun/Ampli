import type { Device, Row } from './types';
import { combKey } from './busbars';

const isLoad = (d: Device): boolean => d.kind === 'mcb' || d.kind === 'rcd' || d.kind === 'uzo' || (d.kind === 'prio' && d.sub !== 'приоритет');

function uzoOf(devs: Device[], i: number): number {
  const d = devs[i];
  if (d.kind !== 'mcb' || !d.zone) return -1;
  for (let j = i - 1; j >= 0; j--) {
    const x = devs[j];
    if (x.kind === 'uzo') return x.zone === d.zone ? j : -1;
    if (x.kind !== 'mcb') return -1;
  }
  return -1;
}

function groupOfContactor(devs: Device[], d: Device, lids: readonly string[]): number {
  const m = /^Г(\d+)$/.exec(d.sub);
  if (d.kind !== 'prio' || !m) return -1;
  const lid = lids[Number(m[1]) - 1];
  return lid ? devs.findIndex(x => x.lid === lid) : -1;
}

export function feeds(devs: Device[], i: number, lids: readonly string[]): number[] {
  const d = devs[i];
  const all = devs.map((_, j) => j);
  if (d.kind === 'in') return all.filter(j => j !== i);
  if (d.kind === 'vr') return all.filter(j => j !== i && isLoad(devs[j]));
  if (d.kind === 'uzo') return all.filter(j => uzoOf(devs, j) === i);
  const g = groupOfContactor(devs, d, lids);
  return g >= 0 ? [g] : [];
}

export function upstream(devs: Device[], i: number, lids: readonly string[]): number[] {
  return devs.map((_, j) => j).filter(j => j !== i && feeds(devs, j, lids).includes(i));
}

export function related(devs: Device[], i: number, lids: readonly string[]): Set<number> {
  return new Set([i, ...feeds(devs, i, lids), ...upstream(devs, i, lids)]);
}

export function deadSet(devs: Device[], off: ReadonlySet<number>, lids: readonly string[]): Set<number> {
  const out = new Set<number>();
  off.forEach(i => {
    if (i < 0 || i >= devs.length) return;
    out.add(i);
    feeds(devs, i, lids).forEach(j => out.add(j));
  });
  return out;
}

export const NO_ZONE = 'Без помещения';

export function outage(devs: Device[], dead: ReadonlySet<number>, rows: readonly Row[]): { groups: number[]; zones: string[] } {
  const ids = new Set<string>();
  dead.forEach(i => {
    const lid = devs[i]?.lid;
    if (lid) ids.add(lid);
  });
  const groups = rows.map((x, k) => (ids.has(x.l.id) ? k : -1)).filter(k => k >= 0);
  const zones: string[] = [];
  groups.forEach(k => {
    const z = (rows[k].l.zone ?? '').trim() || NO_ZONE;
    if (!zones.some(y => y.toLowerCase() === z.toLowerCase())) zones.push(z);
  });
  return { groups, zones };
}

const feederKey = (devs: Device[], i: number): string | null => {
  const d = devs[i];
  if (d.kind !== 'mcb' && d.kind !== 'rcd') return null;
  const own = combKey(d);
  if (own === null) return 'n' + i;
  const u = uzoOf(devs, i);
  return u >= 0 ? 'u' + u : own;
};

export function combRuns(devs: Device[], row: readonly number[]): number[][] {
  const out: number[][] = [];
  let run: number[] = [];
  let key: string | null = null;
  const flush = (): void => {
    if (run.length > 1) out.push(run);
    run = [];
  };
  row.forEach(i => {
    const k = feederKey(devs, i);
    if (k === null || k !== key) {
      flush();
      key = k;
      if (k !== null) run.push(i);
      return;
    }
    run.push(i);
  });
  flush();
  return out;
}
