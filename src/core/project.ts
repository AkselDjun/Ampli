import type { Part } from './partdata';
import type { SitePlan } from './planpoints';
import type { Acts, Appliance, Cfg, Content, HaveKey, Line, LineType, Meas, Phase, Photo, Project, Proto, Room, RoomApp } from './types';
import { normActs } from './acts';
import { normOld, oldStarted } from './oldwire';
import { CLIMITS, TYPES } from './norms';
import { pn } from './format';
import { APP_MAX, LINE_MAX, MAX_APPS, MAX_CHECKS, MAX_LINES, MAX_ROOMS, MEAS_MAX, PROTO_MAX, TEXT_MAX, numField } from './limits';
import { defaultCfg, sample } from './templates';
import { keepId, nid, pid } from './ids';
import { normPhotos } from './photos';
import { normWork } from './labor';
import { normWeak, weakStarted } from './weak';
import { normFloor } from './floor';
import { SCHEMA, migrate } from './migrate';
import { normNotes } from './notes';
import { normSent } from './sent';
import { normStage } from './stage';
import { normDev, normUzoSet } from './devset';
import { normPay } from './paydata';
import { normVisits } from './visits';
import { normDeal, normNames } from './deal';
import { isSignCode, normLive, normPass } from './links';
import { normLog } from './worklog';
import { normAsks } from './asks';
import { normBoard } from './boards';
import { normMarket } from './market';
import { normSigns } from './signs';
import { normExtras, normOrders } from './changes';
import { normWalk } from './walk';
import { normCall, normGrid } from './svcdata';
import { normPlan, normRun } from './planpoints';
import { normTeam } from './team';
import { normPart, planOwner } from './partdata';

const str = (v: unknown, n: number): string => (typeof v === 'string' ? v.slice(0, n) : typeof v === 'number' ? String(v) : '');
const PHASES: readonly string[] = ['L1', 'L2', 'L3', '3'];
const MEAS_KEYS = ['zs', 'ins', 'leak', 'rcd'] as const;
const CFG_TEXT = ['method', 'minS', 'prot', 'box', 'inCable', 'spd', 'vr', 'afdd', 'grpCable', 'obj', 'haveBox', 'haveIn', 'walls'] as const;
const CFG_NUM = ['ko', 'k', 'alloc', 'zs', 'feeder', 'margin', 'sip', 'rz'] as const;
const ROOM_TAGS: readonly string[] = ['l', 's', 'p'];
const HAVE_KEYS: HaveKey[] = ['dev', 'cab'];

type Loose = Record<string, unknown>;

const obj = (v: unknown): Loose | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Loose) : null);
const when = (v: unknown, max: number) => (typeof v === 'number' || typeof v === 'string' ? numField(v, max) : undefined);

function normCfg(o: Loose): Cfg {
  const out: Loose = { ...defaultCfg(), ...('prot' in o ? {} : { prot: 'rcbo' }) };
  if ('supply' in o) out.supply = Number(o.supply) === 3 ? 3 : 1;
  for (const k of CFG_TEXT) if (typeof o[k] === 'string') out[k] = (o[k] as string).slice(0, 16);
  for (const k of CFG_NUM) {
    const v = o[k];
    if (v === '' && (k === 'rz' || k === 'sip')) out[k] = '';
    else {
      const x = pn(v, NaN);
      if ((typeof v === 'number' || typeof v === 'string') && Number.isFinite(x)) out[k] = Math.min(CLIMITS[k][1], Math.max(CLIMITS[k][0], x));
    }
  }
  const us = normUzoSet(o.uzoSet);
  if (us) out.uzoSet = us;
  return out as unknown as Cfg;
}

function normMeas(v: unknown): Meas | undefined {
  const m = obj(v);
  if (!m) return undefined;
  const out: Meas = {};
  for (const k of MEAS_KEYS) {
    const x = when(m[k], MEAS_MAX);
    if (x !== undefined) out[k] = x;
  }
  return out;
}

function normApp(a: Loose): Appliance {
  const m = when(a.m, APP_MAX.m);
  const br = when(a.br, APP_MAX.br);
  const cos = a.cos === '' ? undefined : when(a.cos, APP_MAX.cos);
  return {
    id: nid(),
    name: str(a.name, TEXT_MAX.app),
    w: numField(a.w, APP_MAX.w),
    n: numField(a.n, APP_MAX.n, 1),
    ...(m !== undefined ? { m } : {}),
    ...(br !== undefined ? { br } : {}),
    cos,
    alt: a.alt === true ? true : undefined
  };
}

function normLine(l: Loose, id: string, z: string | undefined): Line {
  const meas = normMeas(l.meas);
  const sockets = when(l.sockets, LINE_MAX.sockets);
  const perSocket = when(l.perSocket, LINE_MAX.perSocket);
  const notes = normNotes(l.notes);
  const dev = normDev(l.dev);
  const byPlan = normRun(l.byPlan);
  const have = Array.isArray(l.have) ? HAVE_KEYS.filter(k => (l.have as unknown[]).includes(k)) : [];
  return {
    id,
    name: str(l.name, TEXT_MAX.line),
    type: l.type as LineType,
    phase: (PHASES.includes(l.phase as string) ? l.phase : 'L1') as Phase,
    ...(l.wet === true ? { wet: true } : {}),
    ...(l.out === true ? { out: true } : {}),
    ...(l.lenTyp === true ? { lenTyp: true } : {}),
    ...(byPlan ? { byPlan } : {}),
    ...(l.prio === 'p' || l.prio === 's' ? { prio: l.prio } : {}),
    ...(l.prot === 'rcd' || l.prot === 'rcbo' ? { prot: l.prot } : {}),
    ...(dev ? { dev } : {}),
    ...(meas ? { meas } : {}),
    zone: z,
    ...(sockets !== undefined ? { sockets } : {}),
    ...(perSocket !== undefined ? { perSocket } : {}),
    len: numField(l.len, LINE_MAX.len),
    apps: (l.apps as unknown[]).slice(0, MAX_APPS).map(obj).filter((a): a is Loose => !!a).map(normApp),
    ...(notes.length ? { notes } : {}),
    ...(have.length ? { have } : {}),
    ...(l.type === 'power' && normBoard(l.feed) ? { feed: normBoard(l.feed) } : {})
  };
}

function normRooms(v: unknown): Room[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, MAX_ROOMS).map(obj).filter((r): r is Loose => !!r && Array.isArray(r.apps)).map(r => ({
    id: nid(),
    name: str(r.name, TEXT_MAX.room),
    ...(r.kitchen === true ? { kitchen: true } : {}),
    apps: (r.apps as unknown[]).slice(0, MAX_APPS).map(obj).filter((a): a is Loose => !!a && ROOM_TAGS.includes(a.tag as string)).map(a => ({
      id: nid(),
      name: str(a.name, TEXT_MAX.app),
      w: numField(a.w, APP_MAX.w),
      n: numField(a.n, APP_MAX.n, 1),
      tag: a.tag as RoomApp['tag']
    }))
  }));
}

function normChecks(v: unknown): Record<string, boolean> {
  const o = obj(v);
  const out: Record<string, boolean> = {};
  if (!o) return out;
  for (const [k, x] of Object.entries(o).slice(0, MAX_CHECKS)) if (typeof x === 'boolean') out[k.slice(0, 80)] = x;
  return out;
}

function normProto(v: unknown): Proto {
  const o = obj(v) ?? {};
  return { date: str(o.date, PROTO_MAX.date), device: str(o.device, PROTO_MAX.device), by: str(o.by, PROTO_MAX.by) };
}

const stamp = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && n < 8.64e15 ? n : Date.now();
};

export const normTime = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : undefined);

const keysTo = <T>(o: Record<string, T>, to: (k: string) => string): Record<string, T> => Object.fromEntries(Object.entries(o).map(([k, v]) => [to(k), v]));

export function normProject(o: unknown, keep = false, shots = keep): Project | null {
  const x = obj(migrate(o));
  const cfg = x ? obj(x.cfg) : null;
  if (!x || !cfg || !Array.isArray(x.lines)) return null;
  const src = (x.lines as unknown[]).slice(0, MAX_LINES);
  const seen = new Map<string, string>();
  for (const v of src) {
    const l = obj(v);
    if (!l || typeof l.type !== 'string' || !Object.prototype.hasOwnProperty.call(TYPES, l.type) || !Array.isArray(l.apps)) return null;
    const z = typeof l.zone === 'string' ? l.zone.trim() : '';
    if (z && !seen.has(z.toLowerCase())) seen.set(z.toLowerCase(), z);
  }
  const ids = new Set<string>();
  const lines: Line[] = (src as Loose[]).map(l => {
    let id = keep ? keepId(typeof l.id === 'string' ? l.id.slice(0, 64) : undefined) : nid();
    if (ids.has(id)) id = nid();
    ids.add(id);
    const raw = typeof l.zone === 'string' && l.zone.trim() ? l.zone : '';
    const z = raw.trim();
    const zone = z ? (seen.get(z.toLowerCase()) === undefined || seen.get(z.toLowerCase()) === z ? raw : (seen.get(z.toLowerCase()) as string)).slice(0, TEXT_MAX.zone) : undefined;
    return normLine(l, id, zone);
  });
  const at = new Map<unknown, string>();
  (src as Loose[]).forEach((l, i) => { if (typeof l.id === 'string' && !at.has(l.id)) at.set(l.id, lines[i].id); });
  const feeds = new Set(lines.filter(l => l.feed).map(l => l.id));
  (src as Loose[]).forEach((l, i) => {
    const board = lines[i].feed || typeof l.board !== 'string' ? undefined : at.get(l.board);
    if (board && feeds.has(board)) lines[i] = { ...lines[i], board };
  });
  const lineAt = (id: string): string => at.get(id) ?? id;
  const sent = normSent(x.sent);
  const part = normPart(x.part);
  const plan = normPlan(x.plan, planOwner(part, id => at.get(id)));
  const walk = normWalk(x.walk);
  const call = normCall(x.call);
  return {
    schema: SCHEMA,
    id: keep && (typeof x.id === 'string' || typeof x.id === 'number') && String(x.id) ? String(x.id).slice(0, 64) : pid(),
    name: str(x.name, TEXT_MAX.project) || 'Без названия',
    address: str(x.address, TEXT_MAX.address),
    client: str(x.client, TEXT_MAX.client),
    author: str(x.author, TEXT_MAX.author),
    created: stamp(x.created),
    updated: stamp(x.updated),
    sample: !!x.sample,
    cfg: normCfg(cfg),
    lines,
    rooms: normRooms(x.rooms),
    checks: normChecks(x.checks),
    proto: normProto(x.proto),
    photos: shots ? normPhotos(x.photos).map(ph => ({ ...ph, line: lineAt(ph.line) })) : [],
    ...(x.work && Object.keys(normWork(x.work)).length ? { work: normWork(x.work) } : {}),
    ...(x.acts ? { acts: normActs(x.acts) } : {}),
    ...(x.old && oldStarted(normOld(x.old)) ? { old: normOld(x.old) } : {}),
    ...(normFloor(x.floor).length ? { floor: normFloor(x.floor) } : {}),
    ...(weakStarted(normWeak(x.weak)) ? { weak: normWeak(x.weak) } : {}),
    ...(normStage(x.stage) !== undefined ? { stage: normStage(x.stage) } : {}),
    ...(sent ? { sent: { ...sent, lines: sent.lines.map(l => ({ ...l, id: lineAt(l.id) })) } } : {}),
    ...(normNames(x.opt).length ? { opt: normNames(x.opt) } : {}),
    ...(normDeal(x.deal) ? { deal: normDeal(x.deal) } : {}),
    ...(normSigns(x.signs) ? { signs: normSigns(x.signs) } : {}),
    ...(normMarket(x.market) ? { market: normMarket(x.market) } : {}),
    ...(normExtras(x.extras) ? { extras: normExtras(x.extras) } : {}),
    ...(normOrders(x.orders) ? { orders: normOrders(x.orders) } : {}),
    ...(walk ? { walk: walk.pts ? { ...walk, pts: keysTo(walk.pts, k => k.replace(/^[^:]+/, lineAt)) } : walk } : {}),
    ...(call ? { call: call.lines ? { ...call, lines: keysTo(call.lines, lineAt) } : call } : {}),
    ...(normGrid(x.grid) ? { grid: normGrid(x.grid) } : {}),
    ...(normTime(x.archived) ? { archived: normTime(x.archived) } : {}),
    ...(normTime(x.normsOk) ? { normsOk: normTime(x.normsOk) } : {}),
    ...(normTime(x.nudged) ? { nudged: normTime(x.nudged) } : {}),
    ...(keep && normLive(x.live) ? { live: normLive(x.live) } : {}),
    ...(keep && isSignCode(x.signCode) ? { signCode: x.signCode } : {}),
    ...(keep && normPass(x.pass) ? { pass: normPass(x.pass) } : {}),
    ...(keep && normAsks(x.asks) ? { asks: normAsks(x.asks) } : {}),
    ...(keep && normPay(x.pay) ? { pay: normPay(x.pay) } : {}),
    ...(keep && normVisits(x.visits) ? { visits: normVisits(x.visits) } : {}),
    ...(normLog(x.log) ? { log: normLog(x.log) } : {}),
    ...(plan ? { plan } : {}),
    ...(x.show3d === true ? { show3d: true as const } : {}),
    ...(keep && normTeam(x.team) ? { team: normTeam(x.team) } : {}),
    ...(part ? { part } : {})
  };
}

export const SAMPLE_NAME = 'Пример: двухкомнатная квартира';
export const HOUSE_SAMPLE_NAME = 'Пример: частный дом';

export function newProject(src: (Content & { address?: string; client?: string; author?: string; acts?: Acts; proto?: Proto; part?: Part; plan?: SitePlan; photos?: Photo[] }) | Project, name: string, shots = false): Project {
  const now = Date.now();
  return normProject({ ...src, id: undefined, name, created: now, updated: now }, false, shots) as Project;
}

export function sampleProject(): Project {
  return newProject(sample(), SAMPLE_NAME);
}

export function uniqName(names: string[], n: string): string {
  if (!names.includes(n)) return n;
  let i = 2;
  while (names.includes(n + ' ' + i)) i++;
  return n + ' ' + i;
}

export function slug(t: string): string {
  return (String(t).toLowerCase().replace(/[^a-zа-яё0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'project').slice(0, 40);
}
