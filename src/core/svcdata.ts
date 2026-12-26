const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

export type CallSym = 'rcd' | 'mcb' | 'off';
export type CallMark = 'hold' | 'trip' | 'app';

export interface CallLine {
  m?: CallMark;
  app?: string;
  ins?: string;
  leak?: string;
}

export interface Call {
  sym: CallSym;
  date?: string;
  lines?: Record<string, CallLine>;
  causes?: string[];
  done?: string;
}

export const CAUSE_SYMS: Record<string, CallSym[]> = {
  app: ['rcd', 'mcb'],
  heat: ['rcd'],
  wet: ['rcd', 'mcb'],
  ext: ['rcd', 'mcb'],
  npe: ['rcd'],
  nmix: ['rcd'],
  ins: ['rcd', 'mcb'],
  rcd: ['rcd'],
  over: ['mcb'],
  short: ['mcb'],
  screw: ['mcb', 'off'],
  nbreak: ['off'],
  feed: ['off']
};

export const MARK_SYMS: Record<CallSym, CallMark[]> = {
  rcd: ['hold', 'trip', 'app'],
  mcb: ['hold', 'trip', 'app'],
  off: ['hold', 'trip']
};

const SYMS: readonly string[] = ['rcd', 'mcb', 'off'];
const DONE_MAX = 1000;
const APP_MAX = 60;
const LINES_MAX = 200;

const numText = (v: unknown): string => (typeof v === 'string' || typeof v === 'number') ? String(v).trim().slice(0, 8) : '';

export function normCall(v: unknown): Call | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const x = v as Record<string, unknown>;
  if (!SYMS.includes(x.sym as string)) return undefined;
  const sym = x.sym as CallSym;
  const out: Call = { sym };
  if (typeof x.date === 'string' && DATE_RX.test(x.date)) out.date = x.date;
  if (x.lines && typeof x.lines === 'object' && !Array.isArray(x.lines)) {
    const lines: Record<string, CallLine> = {};
    for (const [k, raw] of Object.entries(x.lines as Record<string, unknown>).slice(0, LINES_MAX)) {
      if (!raw || typeof raw !== 'object') continue;
      const o = raw as Record<string, unknown>;
      const l: CallLine = {};
      if (MARK_SYMS[sym].includes(o.m as CallMark)) l.m = o.m as CallMark;
      if (typeof o.app === 'string' && o.app.trim()) l.app = o.app.slice(0, APP_MAX);
      const ins = numText(o.ins);
      if (ins) l.ins = ins;
      const leak = numText(o.leak);
      if (leak) l.leak = leak;
      if (Object.keys(l).length) lines[k.slice(0, 64)] = l;
    }
    if (Object.keys(lines).length) out.lines = lines;
  }
  if (Array.isArray(x.causes)) {
    const ids = Object.keys(CAUSE_SYMS).filter(id => CAUSE_SYMS[id].includes(sym) && (x.causes as unknown[]).includes(id));
    if (ids.length) out.causes = ids;
  }
  if (typeof x.done === 'string' && x.done.trim()) out.done = x.done.slice(0, DONE_MAX);
  return out;
}

export type GridStep = 'ask' | 'tu' | 'proj' | 'mount' | 'meas' | 'bal' | 'gegn' | 'deal';
export type GridText = 'res' | 'tuNo' | 'tuDate' | 'tuKw' | 'cat';

export interface Grid {
  res?: string;
  tuNo?: string;
  tuDate?: string;
  tuKw?: string;
  cat?: string;
  done?: Partial<Record<GridStep, boolean>>;
}

export const GRID_TEXT_MAX: Record<GridText, number> = { res: 120, tuNo: 40, tuDate: 10, tuKw: 8, cat: 4 };
export const GRID_CATS = ['I', 'II', 'III'] as const;
export const GRID_CAT_DEF = 'III';

export const GRID_STEP_IDS: GridStep[] = ['ask', 'tu', 'proj', 'mount', 'meas', 'bal', 'gegn', 'deal'];
const STEP_IDS: readonly string[] = GRID_STEP_IDS;
const KW_RX = /^\d{1,4}([.,]\d{1,2})?$/;

export function normGrid(v: unknown): Grid | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const x = v as Record<string, unknown>;
  const out: Grid = {};
  const text = (k: GridText): string => (typeof x[k] === 'string' ? (x[k] as string).slice(0, GRID_TEXT_MAX[k]) : '');
  if (text('res').trim()) out.res = text('res');
  if (text('tuNo').trim()) out.tuNo = text('tuNo');
  if (DATE_RX.test(text('tuDate'))) out.tuDate = text('tuDate');
  if (KW_RX.test(text('tuKw'))) out.tuKw = text('tuKw');
  if ((GRID_CATS as readonly string[]).includes(text('cat'))) out.cat = text('cat');
  if (x.done && typeof x.done === 'object' && !Array.isArray(x.done)) {
    const done: Partial<Record<GridStep, boolean>> = {};
    for (const [k, on] of Object.entries(x.done as Record<string, unknown>)) if (STEP_IDS.includes(k) && on === true) done[k as GridStep] = true;
    if (Object.keys(done).length) out.done = done;
  }
  return Object.keys(out).length ? out : undefined;
}

export function callSetSym(c: Call | undefined, sym: CallSym): Call {
  if (!c?.lines || c.sym === sym || (c.sym !== 'off' && sym !== 'off')) return normCall({ ...(c ?? {}), sym }) as Call;
  const lines = Object.fromEntries(Object.entries(c.lines).map(([id, { m, app, ...rest }]) => {
    void m;
    void app;
    return [id, rest];
  }));
  return normCall({ ...c, sym, lines }) as Call;
}

export function callSetLine(c: Call | undefined, id: string, field: keyof CallLine, value: string): Call {
  const base: Call = c ?? { sym: 'rcd' };
  const lines = { ...(base.lines ?? {}) };
  const cur = { ...(lines[id] ?? {}) } as Record<string, string>;
  if (value === '' || (field === 'm' && cur.m === value)) delete cur[field];
  else cur[field] = value;
  if (field === 'm' && cur.m !== 'app') delete cur.app;
  lines[id] = cur as CallLine;
  return normCall({ ...base, lines }) ?? base;
}

export function callSetCause(c: Call | undefined, id: string, on: boolean): Call {
  const base: Call = c ?? { sym: 'rcd' };
  const set = new Set(base.causes ?? []);
  if (on) set.add(id);
  else set.delete(id);
  return normCall({ ...base, causes: [...set] }) ?? base;
}

export function gridSetText(g: Grid | undefined, field: GridText, value: string): Grid | undefined {
  return normGrid({ ...(g ?? {}), [field]: value.slice(0, GRID_TEXT_MAX[field]) });
}

export function gridSetStep(g: Grid | undefined, id: GridStep, on: boolean): Grid | undefined {
  return normGrid({ ...(g ?? {}), done: { ...(g?.done ?? {}), [id]: on } });
}
