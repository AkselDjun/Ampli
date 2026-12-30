import { SIP_LEN_DEF } from '../core/house';
import type { Part } from '../core/partdata';
import { planOwner } from '../core/partdata';
import type { Acts, Appliance, Board, Cfg, Content, DevSet, HaveKey, Line, LineProt, ObsLevel, UzoSet, LineType, Market, Phase, Photo, Project, Proto, Room, RoomApp, Trace, WallRef } from '../core/types';
import type { Live, PassLink } from '../core/links';
import type { PriceAsk } from '../core/asks';
import { ASK_MAX } from '../core/asks';
import type { LogEntry } from '../core/worklog';
import { logAdd, logDrop } from '../core/worklog';
import type { Deal } from '../core/deal';
import { dealProtection, dropGuards, guardsAdded, normDeal, tierCfg, toggleName } from '../core/deal';
import type { SignRole } from '../core/signs';
import { setSign } from '../core/signs';
import { factsOf, snapshot } from '../core/sent';
import { PHOTO_LIMIT } from '../core/photos';
import { normRef, normTraces } from '../core/traces';
import { splitApps } from '../core/fixes';
import { assemble } from '../core/rooms';
import { TYPES, CLIMITS, koDefault } from '../core/norms';
import { balanceLines, calcAll, cfgN, phaseNew, zoneOf } from '../core/calc';
import { blank, mkLine, typical } from '../core/templates';
import { startOver, withLines } from '../core/swaplines';
import { GEN_LEN, generalSockets } from '../core/gensock';
import { autoName, newLineFrom } from '../core/autofill';
import type { AddKind } from '../core/gensock';
import { nid } from '../core/ids';
import { newProject, normProject, uniqName } from '../core/project';
import type { WorkKey } from '../core/labor';
import { pn, round2 } from '../core/format';
import { APP_MAX, LINE_MAX, MAX_APPS, MAX_LINES, MAX_PROJECTS, MAX_ROOMS, MEAS_MAX, OLD_AGE_CAP, OLD_INS_CAP, PROTO_MAX, TEXT_MAX, clip, numIn } from '../core/limits';
import { ACCEPT_STAGE, WORK_STAGE, actsForStage, normActs } from '../core/acts';
import { normDev, normUzoSet } from '../core/devset';
import { OBS_LEVELS, normOld } from '../core/oldwire';
import type { OldKey } from '../core/oldwire';
import type { OldSign } from '../core/types';
import { normMarket } from '../core/market';
import { bringBack, isRemoval } from './removed';
import { reorder } from '../core/lineorder';
import type { Gone, Removed } from './removed';
import type { Store } from './storage';
import type { Sent } from '../core/sent';
import type { Extra } from '../core/changes';
import type { Pay } from '../core/paydata';
import { normPay } from '../core/paydata';
import type { Visit } from '../core/visits';
import { normVisits } from '../core/visits';
import { EXTRA_MAX, ORDER_MAX, makeOrder, normExtras, normOrders } from '../core/changes';
import type { Walk, WalkCheck, WalkMark } from '../core/walk';
import { followApps, normWalk, setWalkPoint } from '../core/walk';
import type { Call, CallLine, CallSym, Grid, GridStep, GridText } from '../core/svcdata';
import { callSetCause, callSetLine, callSetSym, gridSetStep, gridSetText, normCall } from '../core/svcdata';
import { NOTE_MAX, NOTES_MAX } from '../core/notes';
import { withPhotos } from '../core/photos';
import { normStage } from '../core/stage';
import { mergeLists } from './storage';
import { FEED_LEN, allRows, boardLines, boardOf } from '../core/boards';
import { WEAK_EMPTY, newWeakPt } from '../core/weak';
import { MAT_WPM, defaultWpm, floorAppIn, floorAppName, floorCalc, floorKeep, newFloorRoom } from '../core/floor';
import type { FloorRoom, FloorUse } from '../core/floor';
import type { WeakKind, WeakPt } from '../core/weak';
import type { PlanRun, SitePlan } from '../core/planpoints';
import { normPlan, normRun } from '../core/planpoints';

export interface State extends Store {
  gone?: Gone;
  sel: string | null;
  board?: string;
  sync?: number;
  full?: Full;
  train?: Train;
}

export interface Train {
  id: string;
  cur: string;
  sel: string | null;
}

export type FullKind = 'projects' | 'lines' | 'apps' | 'rooms' | 'orders' | 'extras';

export interface Full {
  what: FullKind;
  n: number;
}

export type MeasField = 'zs' | 'ins' | 'leak' | 'rcd';

export type Action =
  | { t: 'select'; id: string }
  | { t: 'addLine'; type: AddKind }
  | { t: 'addBoard' }
  | { t: 'board'; id: string }
  | { t: 'boardSet'; id: string; field: keyof Omit<Board, 'uzoSet'>; value: string | boolean | null }
  | { t: 'lineBoard'; id: string; board: string }
  | { t: 'delLine'; id: string }
  | { t: 'restoreLine'; was: Removed }
  | { t: 'lineLenOk'; id: string }
  | { t: 'sitePlan'; plan?: SitePlan; lens: Record<string, { len: number; run: PlanRun } | null>; add?: Line[] }
  | { t: 'planBack'; project: string; plan?: SitePlan; lines: Line[]; drop?: Line[] }
  | { t: 'moveLine'; id: string; to: string }
  | { t: 'mapLines'; project: string; run: (lines: Line[]) => Line[] }
  | { t: 'sortByZone' }
  | { t: 'stage'; n: number; sent?: Sent; at?: number }
  | { t: 'noteAdd'; line: string; text: string }
  | { t: 'noteToggle'; line: string; id: string }
  | { t: 'noteDel'; line: string; id: string }
  | { t: 'splitLine'; id: string; mode: 'largest' | 'half' }
  | { t: 'roomAdd'; room: Room }
  | { t: 'roomDel'; id: string }
  | { t: 'roomName'; id: string; value: string }
  | { t: 'roomAppAdd'; rid: string; app: RoomApp }
  | { t: 'roomAppField'; rid: string; aid: string; field: 'name' | 'w' | 'n' | 'tag'; value: string }
  | { t: 'roomAppDel'; rid: string; aid: string }
  | { t: 'assemble' }
  | { t: 'photoAdd'; photo: Photo }
  | { t: 'photoDel'; id: string }
  | { t: 'photoNote'; id: string; value: string }
  | { t: 'photoTraces'; id: string; traces: Trace[]; ref?: WallRef }
  | { t: 'addApps'; line: string; apps: { name: string; w: number; n: number; m?: number }[] }
  | { t: 'lineField'; id: string; field: 'name' | 'zone' | 'len' | 'sockets' | 'perSocket'; value: string | number }
  | { t: 'lineType'; id: string; type: LineType }
  | { t: 'lineProt'; id: string; prot: LineProt }
  | { t: 'lineDev'; id: string; field: keyof DevSet; value: string | number | null }
  | { t: 'uzoDev'; zone: string; field: keyof UzoSet; value: string | number | boolean | null }
  | { t: 'linePhase'; id: string; phase: Phase }
  | { t: 'lineWet'; id: string; wet: boolean; out?: boolean }
  | { t: 'prio'; set: Record<string, 'p' | 's' | ''> }
  | { t: 'appPower'; line: string; app: string; w: number }
  | { t: 'lineMeas'; id: string; field: MeasField; value: string; at?: number }
  | { t: 'check'; id: string; on: boolean }
  | { t: 'workQty'; key: WorkKey; value: string }
  | { t: 'proto'; field: 'date' | 'device' | 'by'; value: string }
  | { t: 'acts'; field: 'start' | 'end' | 'warranty' | 'recheck'; value: string }
  | { t: 'opt'; name: string; on: boolean }
  | { t: 'market'; market: Market }
  | { t: 'deal'; deal: Deal }
  | { t: 'dealClear'; drop?: boolean }
  | { t: 'sign'; role: SignRole; img: string | null }
  | { t: 'sentTotal'; total: number }
  | { t: 'extraAdd'; items: Extra[] }
  | { t: 'extraField'; id: string; field: 'name' | 'qty' | 'unit' | 'price'; value: string }
  | { t: 'extraDel'; id: string }
  | { t: 'pay' | 'payDel'; pay: Pay }
  | { t: 'orderAdd'; total: number }
  | { t: 'orderSign'; n: number; role: SignRole; img: string | null }
  | { t: 'orderOk'; n: number; at: number }
  | { t: 'walkPoint'; key: string; s: WalkMark | null; note?: string }
  | { t: 'walkAdd'; text: string }
  | { t: 'walkAddDel'; i: number }
  | { t: 'walkCheck'; key: WalkCheck; on: boolean }
  | { t: 'walkSign'; role: SignRole; img: string | null }
  | { t: 'obsAdd'; text: string; lvl: ObsLevel; where?: string }
  | { t: 'obsSet'; id: string; field: 'text' | 'where' | 'lvl'; value: string }
  | { t: 'obsDel'; id: string }
  | { t: 'lineHave'; id: string; key: HaveKey; on: boolean }
  | { t: 'old'; field: OldKey; value: string }
  | { t: 'oldSign'; id: OldSign; on: boolean }
  | { t: 'oldReset' }
  | { t: 'callSym'; sym: CallSym }
  | { t: 'callLine'; id: string; field: keyof CallLine; value: string }
  | { t: 'callCause'; id: string; on: boolean }
  | { t: 'callText'; field: 'date' | 'done'; value: string }
  | { t: 'callReset' }
  | { t: 'grid'; field: GridText; value: string }
  | { t: 'gridStep'; id: GridStep; on: boolean }
  | { t: 'floorAdd'; use: FloorUse }
  | { t: 'floorSet'; id: string; field: Exclude<keyof FloorRoom, 'id'>; value: string }
  | { t: 'floorDel'; id: string }
  | { t: 'floorApply'; id: string; line: string }
  | { t: 'weakAdd'; kind: WeakKind; room?: string }
  | { t: 'weakSet'; id: string; field: Exclude<keyof WeakPt, 'id'>; value: string }
  | { t: 'weakDel'; id: string }
  | { t: 'weakOnt'; on: boolean }
  | { t: 'appField'; line: string; id: string; field: 'name' | 'w' | 'n' | 'br' | 'm' | 'cos'; value: string | number }
  | { t: 'appAlt'; line: string; id: string; on: boolean }
  | { t: 'addApp'; line: string; name?: string; w?: number; m?: number }
  | { t: 'delApp'; line: string; id: string }
  | { t: 'cfg'; field: keyof Cfg; value: string | number }
  | { t: 'cfgStep'; field: 'alloc' | 'ko' | 'k' | 'zs' | 'feeder' | 'margin' | 'sip' | 'rz'; d: number }
  | { t: 'balance' }
  | { t: 'meta'; field: 'name' | 'address' | 'client' | 'author'; value: string; id?: string }
  | { t: 'archiveProject'; id: string; on: boolean }
  | { t: 'normsOk'; id: string; at: number }
  | { t: 'show3d'; on: boolean }
  | { t: 'visit'; id: string; visit: Visit }
  | { t: 'visitDel'; id: string; visit: string }
  | { t: 'nudged'; id: string; at: number }
  | { t: 'live'; id: string; live?: Live }
  | { t: 'liveGot'; id: string; n: number }
  | { t: 'signCode'; id: string; code: string }
  | { t: 'pass'; id: string; pass?: PassLink }
  | { t: 'edit'; id: string; run: (p: Project) => Project }
  | { t: 'ask'; id: string; ask: PriceAsk }
  | { t: 'askDel'; id: string; ask: string }
  | { t: 'logAdd'; date: string; text: string }
  | { t: 'logBack'; id: string; entry: LogEntry }
  | { t: 'logDel'; id: string }
  | { t: 'replace'; content: Content }
  | { t: 'putBack'; project: Project }
  | { t: 'bringBack' }
  | { t: 'openProject'; id: string }
  | { t: 'addProject'; content: Content; part?: Part; plan?: SitePlan; photos?: Photo[]; name: string; address?: string; client?: string; author?: string; acts?: Acts; proto?: Proto }
  | { t: 'planApply'; lines: Line[]; rooms: Room[] }
  | { t: 'dupProject'; id: string; photos?: Record<string, string> }
  | { t: 'delProject'; id: string }
  | { t: 'trainOn'; project: Project }
  | { t: 'trainOff' }
  | { t: 'importProjects'; projects: Project[] }
  | { t: 'demos'; add: Project[]; drop: string[]; open?: string }
  | { t: 'sync'; n: number; from: Project[]; list: Project[] }
  | { t: 'hydrate'; projects: Project[]; order: string[]; replace: boolean };

export const cur = (s: State): Project => s.list.find(x => x.id === s.cur) as Project;

export function withoutTraining(s: State): State {
  const { train } = s;
  return train ? { ...s, cur: train.cur, sel: train.sel, list: s.list.filter(x => x.id !== train.id) } : s;
}

const bump = (p: Project): number => Math.max(Date.now(), p.updated + 1);

const keepMarks = (was: Project, now: Project): Project => {
  const walk = now.walk === was.walk ? followApps(was.walk, was.lines, now.lines) : now.walk;
  return walk === now.walk ? now : { ...now, walk };
};

const patch = (s: State, fn: (p: Project) => Project): State => ({
  ...s,
  list: s.list.map(p => (p.id === s.cur ? { ...keepMarks(p, fn(p)), sample: s.train?.id === p.id || !!p.demo, updated: bump(p) } : p))
});

const patchOf = (s: State, id: string, fn: (p: Project) => Project): State =>
  s.list.some(p => p.id === id) ? { ...s, list: s.list.map(p => (p.id === id ? { ...fn(p), sample: s.train?.id === p.id || !!p.demo, updated: bump(p) } : p)) } : s;

const setLog = (s: State, fn: (log: LogEntry[]) => LogEntry[] | undefined, id = s.cur): State => {
  const was = s.list.find(p => p.id === id)?.log ?? [];
  const next = fn(was) ?? [];
  if (next.length === was.length) return s;
  return patchOf(s, id, ({ log, ...q }) => {
    void log;
    return next.length ? { ...q, log: next } : q;
  });
};

const patchWalk = (s: State, fn: (w: Walk | undefined) => Walk): State =>
  patch(s, q => {
    const walk = normWalk(fn(q.walk));
    const { walk: _w, ...rest } = q;
    void _w;
    return walk ? { ...rest, walk } : rest;
  });

const patchCall = (s: State, fn: (c: Call | undefined) => Call | undefined): State =>
  patch(s, q => {
    const call = normCall(fn(q.call));
    const { call: _c, ...rest } = q;
    void _c;
    return call ? { ...rest, call } : rest;
  });

const patchGrid = (s: State, fn: (g: Grid | undefined) => Grid | undefined): State =>
  patch(s, q => {
    const grid = fn(q.grid);
    const { grid: _g, ...rest } = q;
    void _g;
    return grid ? { ...rest, grid } : rest;
  });

const zoneAs = (lines: Line[], v: string): string => {
  const key = v.trim().toLowerCase();
  const twin = key ? lines.find(l => (l.zone ?? '').trim().toLowerCase() === key) : undefined;
  return twin && (twin.zone ?? '').trim() !== v.trim() ? (twin.zone ?? '').trim() : v;
};

const patchLine = (s: State, id: string, fn: (l: Line) => Line): State =>
  cur(s).lines.some(l => l.id === id) ? patch(s, p => ({ ...p, lines: p.lines.map(l => (l.id === id ? fn(l) : l)) })) : s;

const mergePhotos = (was: Photo[], now: Photo[], line: string): Photo[] => [
  ...was.filter(x => x.line === line || now.some(y => y.id === x.id)).map(x => now.find(y => y.id === x.id) ?? x),
  ...now.filter(x => !was.some(y => y.id === x.id))
];

const measuredLen = (l: Line): Line => {
  const { lenTyp: _t, ...rest } = l;
  void _t;
  return rest;
};

const handLen = (l: Line): Line => {
  const { byPlan: _p, ...rest } = measuredLen(l);
  void _p;
  return rest;
};

const offPlan = (l: Line): Line => (l.byPlan ? { ...handLen(l), lenTyp: true } : l);

const planFree = (l: Line): string => {
  const { len: _l, phase: _p, ...rest } = handLen(l);
  void _l;
  void _p;
  return JSON.stringify(rest);
};

const firstId = (p: Project): string | null => (p.lines.length ? p.lines[0].id : null);

export function init(store: Store): State {
  const p = store.list.find(x => x.id === store.cur) as Project;
  return { ...store, sel: firstId(p) };
}

function reduce(s: State, a: Action): State {
  const p = cur(s);
  switch (a.t) {
    case 'select':
      return { ...s, sel: a.id };
    case 'addLine': {
      const kind = a.type === 'general' ? 'socket' : a.type;
      const st = newLineFrom(p.lines, s.sel, kind, a.type === 'general' ? GEN_LEN : 15);
      const board = s.board ?? '';
      const nl: Line = { ...(a.type === 'general' ? generalSockets(st.zone) : mkLine(TYPES[a.type].label, a.type, st.len, [])), ...st, lenTyp: true, ...(board ? { board } : {}) };
      const next = { ...patch(s, q => ({ ...q, lines: phaseNew([...q.lines, nl], q.cfg, [nl.id]) })), sel: nl.id };
      return next;
    }
    case 'addBoard': {
      const name = uniqName(p.lines.filter(l => l.feed).map(l => l.name), 'Подщиток');
      const three = pn(p.cfg.supply, 1) === 3;
      const nl: Line = { ...mkLine(name, 'power', FEED_LEN, [], three ? '3' : 'L1'), lenTyp: true, feed: {} };
      const next = patch(s, q => ({ ...q, lines: [...q.lines, nl] }));
      return { ...next, sel: nl.id, board: nl.id };
    }
    case 'board': {
      const own = boardLines(p.lines, a.id);
      return { ...s, board: a.id, sel: own[0]?.id ?? (a.id || null) };
    }
    case 'boardSet':
      return patchLine(s, a.id, l => {
        if (!l.feed) return l;
        const { [a.field]: _was, ...rest } = l.feed;
        void _was;
        if (a.value === null || a.value === false || a.value === '') return { ...l, feed: rest };
        return { ...l, feed: { ...rest, [a.field]: a.field === 'ko' ? numIn(String(a.value), CLIMITS.ko[1]) : a.value } };
      });
    case 'lineBoard': {
      if (a.board && !p.lines.some(l => l.id === a.board && l.feed)) return s;
      return patchLine(s, a.id, ({ board, ...l }) => {
        const same = (board ?? '') === (l.feed ? '' : a.board);
        const next = same ? l : offPlan(l);
        return a.board && !l.feed ? { ...next, board: a.board } : next;
      });
    }
    case 'delLine': {
      const i = p.lines.findIndex(l => l.id === a.id);
      if (i < 0) return s;
      const lines = p.lines.filter(l => l.id !== a.id);
      const next = patch(s, q => ({ ...q, lines, photos: (q.photos ?? []).filter(ph => ph.line !== a.id) }));
      if (s.sel !== a.id) return next;
      const board = boardOf(p.lines, a.id);
      const was = boardLines(p.lines, board);
      const left = was.filter(l => l.id !== a.id);
      const at = left[Math.min(was.findIndex(l => l.id === a.id), left.length - 1)];
      return { ...next, sel: at?.id ?? (board || (lines[0]?.id ?? null)) };
    }
    case 'restoreLine': {
      const { project, line, at, photos } = a.was;
      const home = s.list.find(x => x.id === project);
      if (!home || home.lines.some(l => l.id === line.id)) return s;
      const next = patchOf(s, project, q => ({ ...q, lines: [...q.lines.slice(0, at), line, ...q.lines.slice(at)], ...(photos ? { photos: mergePhotos(photos, q.photos ?? [], line.id) } : {}) }));
      return project === s.cur ? { ...next, sel: line.id } : next;
    }
    case 'photoAdd':
      if ((p.photos ?? []).length >= PHOTO_LIMIT) return s;
      return patch(s, q => ({ ...q, photos: [...(q.photos ?? []), a.photo] }));
    case 'photoDel':
      return patch(s, q => ({ ...q, photos: (q.photos ?? []).filter(ph => ph.id !== a.id) }));
    case 'photoTraces': {
      const traces = normTraces(a.traces);
      const ref = normRef(a.ref);
      return patch(s, q => ({
        ...q,
        photos: (q.photos ?? []).map(ph => {
          if (ph.id !== a.id) return ph;
          const next: Photo = { ...ph };
          if (traces.length) next.traces = traces;
          else delete next.traces;
          if (ref) next.ref = ref;
          else delete next.ref;
          return next;
        })
      }));
    }
    case 'photoNote':
      return patch(s, q => ({ ...q, photos: (q.photos ?? []).map(ph => (ph.id === a.id ? { ...ph, note: a.value.slice(0, 120) } : ph)) }));
    case 'roomAdd':
      return patch(s, q => ({ ...q, rooms: [...(q.rooms ?? []), { ...a.room, name: uniqName((q.rooms ?? []).map(r => r.name), a.room.name) }] }));
    case 'roomDel':
      return patch(s, q => ({ ...q, rooms: (q.rooms ?? []).filter(r => r.id !== a.id) }));
    case 'roomName':
      return patch(s, q => ({ ...q, rooms: (q.rooms ?? []).map(r => (r.id === a.id ? { ...r, name: clip(a.value, TEXT_MAX.room) } : r)) }));
    case 'roomAppAdd':
      return patch(s, q => ({ ...q, rooms: (q.rooms ?? []).map(r => (r.id === a.rid ? { ...r, apps: [...r.apps, a.app] } : r)) }));
    case 'roomAppField':
      return patch(s, q => ({
        ...q,
        rooms: (q.rooms ?? []).map(r => (r.id === a.rid ? { ...r, apps: r.apps.map(x => (x.id === a.aid ? { ...x, [a.field]: a.field === 'w' || a.field === 'n' ? numIn(a.value, APP_MAX[a.field]) : a.field === 'name' ? clip(a.value, TEXT_MAX.app) : a.value } : x)) } : r))
      }));
    case 'roomAppDel':
      return patch(s, q => ({ ...q, rooms: (q.rooms ?? []).map(r => (r.id === a.rid ? { ...r, apps: r.apps.filter(x => x.id !== a.aid) } : r)) }));
    case 'planApply': {
      if (!a.lines.length) return s;
      const next = patch(s, q => ({ ...withLines(q, a.lines), rooms: a.rooms }));
      return { ...next, sel: a.lines[0].id };
    }
    case 'assemble': {
      const lines = assemble(p.rooms ?? []);
      if (!lines.length) return s;
      const next = patch(s, q => withLines(q, lines));
      return { ...next, sel: lines[0].id };
    }
    case 'splitLine': {
      const i = p.lines.findIndex(l => l.id === a.id);
      if (i < 0) return s;
      const src = p.lines[i];
      const parts = splitApps(src, a.mode);
      if (!parts || !parts.move.length) return s;
      const moved: Line = {
        ...mkLine(a.mode === 'largest' ? (parts.move[0].name || 'Силовая') : (src.name || 'Без названия') + ' (2)', a.mode === 'largest' ? 'power' : src.type, pn(src.len, 15), [], src.phase),
        wet: src.wet,
        ...(src.zone ? { zone: src.zone } : {}),
        ...(src.out ? { out: true } : {}),
        ...(src.board ? { board: src.board } : {}),
        ...(src.prot ? { prot: src.prot } : {}),
        ...(src.lenTyp || src.byPlan ? { lenTyp: true as const } : {}),
        apps: parts.move
      };
      const lines = [...p.lines];
      lines[i] = { ...src, apps: parts.keep };
      lines.splice(i + 1, 0, moved);
      return patch(s, q => ({ ...q, lines: phaseNew(lines, q.cfg, [moved.id]) }));
    }
    case 'sortByZone': {
      const zk = (l: Line): string => zoneOf(l).toLowerCase();
      const seen: string[] = [];
      p.lines.forEach(l => { if (!seen.includes(zk(l))) seen.push(zk(l)); });
      const none = zoneOf({ ...p.lines[0], zone: '' }).toLowerCase();
      const order = [...seen.filter(z => z !== none), ...seen.filter(z => z === none)];
      const lines = order.flatMap(z => p.lines.filter(l => zk(l) === z));
      return lines.every((l, i) => l === p.lines[i]) ? s : patch(s, q => ({ ...q, lines }));
    }
    case 'moveLine': {
      const lines = boardOf(p.lines, a.id) === boardOf(p.lines, a.to) ? reorder(p.lines, a.id, a.to) : p.lines;
      return lines === p.lines ? s : patch(s, q => ({ ...q, lines }));
    }
    case 'mapLines':
      return patchOf(s, a.project, q => ({ ...q, lines: a.run(q.lines) }));
    case 'addApps':
      return patchLine(s, a.line, l => autoName({ ...l, apps: [...l.apps, ...a.apps.map(x => ({ id: nid(), name: x.name, w: x.w, n: x.n, ...(x.m !== undefined ? { m: x.m } : {}) }))] }));
    case 'lineField': {
      let v = a.field in LINE_MAX ? numIn(a.value, LINE_MAX[a.field]) : clip(String(a.value), a.field === 'zone' ? TEXT_MAX.zone : TEXT_MAX.line);
      if (a.field === 'zone' && typeof v === 'string') {
        v = zoneAs(p.lines.filter(l => l.id !== a.id), v);
      }
      return patchLine(s, a.id, l => ({ ...(a.field === 'len' ? handLen(l) : l), [a.field]: v }));
    }
    case 'lineLenOk':
      return patchLine(s, a.id, measuredLen);
    case 'show3d':
      return patch(s, ({ show3d: _was, ...q }) => {
        void _was;
        return a.on ? { ...q, show3d: true } : q;
      });
    case 'sitePlan': {
      const add = a.add ?? [];
      const next = patch(s, ({ plan: _p, ...q }) => {
        void _p;
        const had = [...q.lines, ...add];
        const plan = normPlan(a.plan, planOwner(q.part, id => had.find(l => l.id === id)?.id));
        const sized = had.map(l => {
          const x = a.lens[l.id];
          if (x === undefined) return l;
          const run = x && normRun(x.run);
          return x && run ? { ...handLen(l), len: numIn(x.len, LINE_MAX.len), byPlan: run } : offPlan(l);
        });
        const still = !add.length && sized.every((l, k) => l === q.lines[k]);
        const lines = still ? q.lines : phaseNew(sized, q.cfg, add.map(l => l.id));
        return { ...q, lines, ...(plan ? { plan } : {}) };
      });
      return add.length && !p.lines.some(l => l.id === s.sel) ? { ...next, sel: add[0].id } : next;
    }
    case 'planBack': {
      const drop = a.drop ?? [];
      const next = patchOf(s, a.project, ({ plan: _p, ...q }) => {
        void _p;
        const lines = q.lines.filter(l => !drop.some(d => d.id === l.id && planFree(d) === planFree(l))).map(l => {
          const was = a.lines.find(w => w.id === l.id);
          if (!was) return offPlan(l);
          const own = drop.length ? { ...l, phase: was.phase } : l;
          if (!l.byPlan && !l.lenTyp) return own;
          const { byPlan: _b, lenTyp: _t, ...rest } = own;
          void _b;
          void _t;
          return { ...rest, len: was.len, ...(was.lenTyp ? { lenTyp: true as const } : {}), ...(was.byPlan ? { byPlan: was.byPlan } : {}) };
        });
        const plan = normPlan(a.plan, planOwner(q.part, id => q.lines.find(l => l.id === id)?.id));
        return { ...q, lines, ...(plan ? { plan } : {}) };
      });
      const now = cur(next);
      return now.lines.some(l => l.id === next.sel) ? next : { ...next, sel: firstId(now) };
    }
    case 'lineType':
      return patchLine(s, a.id, l => {
        if (l.feed) return l;
        const prev = TYPES[l.type];
        const d = TYPES[a.type];
        return {
          ...l,
          type: a.type,
          name: l.name === prev.label ? d.label : l.name,
          phase: a.type !== 'power' && l.phase === '3' ? 'L1' : l.phase
        };
      });
    case 'lineProt':
      return patchLine(s, a.id, l => {
        const { prot, ...rest } = l;
        void prot;
        return (a.prot === 'rcd') === ((p.lines.find(x => x.id === boardOf(p.lines, a.id))?.feed?.prot ?? p.cfg.prot) === 'rcd') ? rest : { ...rest, prot: a.prot };
      });
    case 'lineDev':
      return patchLine(s, a.id, l => {
        const { dev, ...rest } = l;
        const next = normDev({ ...dev, [a.field]: a.value });
        return next ? { ...rest, dev: next } : rest;
      });
    case 'uzoDev':
      if (s.board) {
        return patchLine(s, s.board, l => {
          const { uzoSet, ...rest } = l.feed ?? {};
          const next = normUzoSet({ ...uzoSet, [a.zone]: { ...uzoSet?.[a.zone], [a.field]: a.value } });
          return { ...l, feed: next ? { ...rest, uzoSet: next } : rest };
        });
      }
      return patch(s, q => {
        const { uzoSet, ...rest } = q.cfg;
        const next = normUzoSet({ ...uzoSet, [a.zone]: { ...uzoSet?.[a.zone], [a.field]: a.value } });
        return { ...q, cfg: next ? { ...rest, uzoSet: next } : rest };
      });
    case 'linePhase':
      return patchLine(s, a.id, l => ({ ...l, phase: a.phase }));
    case 'lineMeas': {
      const v = numIn(a.value, MEAS_MAX);
      const next = patchLine(s, a.id, l => ({ ...l, meas: { ...(l.meas ?? {}), [a.field]: v } }));
      const from = normStage(p.stage) ?? 0;
      if (from !== WORK_STAGE || !String(v).trim()) return next;
      return patch(next, q => ({ ...q, stage: ACCEPT_STAGE, acts: actsForStage(q.acts, from, ACCEPT_STAGE, a.at ?? Date.now()) }));
    }
    case 'workQty': {
      const v = a.value.trim();
      const n = Number(v.replace(',', '.'));
      return patch(s, q => {
        const work = { ...(q.work ?? {}) };
        if (v === '' || !isFinite(n) || n < 0) delete work[a.key];
        else work[a.key] = Math.min(100000, Math.round(n * 100) / 100);
        return { ...q, work };
      });
    }
    case 'check':
      return patch(s, q => ({ ...q, checks: { ...(q.checks ?? {}), [a.id]: a.on } }));
    case 'proto':
      return patch(s, q => ({ ...q, proto: { date: '', device: '', by: '', ...(q.proto ?? {}), [a.field]: clip(a.value, PROTO_MAX[a.field]) } }));
    case 'acts':
      return patch(s, q => ({ ...q, acts: normActs({ ...(q.acts ?? {}), [a.field]: a.value }) }));
    case 'old':
      return patch(s, q => ({ ...q, old: normOld({ ...(q.old ?? {}), [a.field]: a.field === 'ins' ? numIn(a.value.slice(0, 8), OLD_INS_CAP) : a.field === 'age' ? numIn(a.value.slice(0, 4), OLD_AGE_CAP) : a.value }) }));
    case 'oldSign':
      return patch(s, q => {
        const cur = q.old?.signs ?? [];
        return { ...q, old: normOld({ ...(q.old ?? {}), signs: a.on ? [...cur, a.id] : cur.filter(x => x !== a.id) }) };
      });
    case 'callSym':
      return patchCall(s, c => callSetSym(c, a.sym));
    case 'callLine':
      return patchCall(s, c => callSetLine(c, a.id, a.field, a.value));
    case 'callCause':
      return patchCall(s, c => callSetCause(c, a.id, a.on));
    case 'callText':
      return patchCall(s, c => ({ ...(c ?? { sym: 'rcd' }), [a.field]: a.value }));
    case 'callReset':
      return patchCall(s, () => undefined);
    case 'grid':
      return patchGrid(s, g => gridSetText(g, a.field, a.value));
    case 'gridStep':
      return patchGrid(s, g => gridSetStep(g, a.id, a.on));
    case 'oldReset':
      return patch(s, q => {
        const { old, ...rest } = q;
        void old;
        return { ...rest, photos: (q.photos ?? []).filter(ph => ph.tag !== 'old') };
      });
    case 'obsAdd': {
      const text = a.text.trim().slice(0, 300);
      if (!text) return s;
      return patch(s, q => ({ ...q, old: normOld({ ...(q.old ?? {}), obs: [...(q.old?.obs ?? []), { id: nid(), where: (a.where ?? '').slice(0, 60), text, lvl: a.lvl }] }) }));
    }
    case 'obsSet': {
      if (a.field === 'lvl' && !OBS_LEVELS.some(([k]) => k === a.value)) return s;
      const v = a.field === 'lvl' ? a.value : a.value.slice(0, a.field === 'text' ? 300 : 60);
      return patch(s, q => (q.old ? { ...q, old: { ...q.old, obs: (q.old.obs ?? []).map(o => (o.id === a.id ? { ...o, [a.field]: v } : o)) } } : q));
    }
    case 'obsDel':
      return patch(s, q => {
        const old = normOld({ ...(q.old ?? {}), obs: (q.old?.obs ?? []).filter(o => o.id !== a.id) });
        const photos = (q.photos ?? []).filter(ph => !(ph.tag === 'old' && ph.line === a.id));
        return { ...q, old, photos };
      });
    case 'opt':
      return patch(s, q => {
        const opt = toggleName(q.opt, a.name, a.on);
        const next: Project = { ...q, opt };
        if (!opt.length) delete next.opt;
        return next;
      });
    case 'market':
      return patch(s, q => {
        const market = normMarket({ ...q.market, ...a.market });
        const next: Project = { ...q, ...(market ? { market } : {}) };
        if (!market) delete next.market;
        return next;
      });
    case 'deal': {
      const agreed = normDeal(a.deal);
      if (!agreed) return s;
      return patch(s, q => {
        const cfg = tierCfg(q.cfg, agreed.tier);
        const { list, sure } = dealProtection(q);
        const deal: Deal = { ...agreed };
        if (sure) deal.added = guardsAdded(q.cfg, cfg, list);
        else delete deal.added;
        const stage = Math.max(q.stage ?? 0, 1);
        const calc = calcAll(q.lines, cfg, q);
        const now = { c: calc.c, work: q.work };
        const { vr, spd, afdd } = factsOf(calc.c);
        const sent = q.sent && (q.stage ?? 0) >= 1 ? { ...q.sent, ...(q.orders?.length ? {} : { at: Math.min(q.sent.at, deal.at) }), ...(q.sent.cfg ? { cfg: { ...q.sent.cfg, vr, spd, afdd } } : {}) } : snapshot(allRows(calc), deal.at, undefined, now);
        return { ...q, cfg, deal, stage, sent };
      });
    }
    case 'dealClear':
      return patch(s, q => {
        const { deal, ...rest } = q;
        void deal;
        const list = a.drop ? dealProtection(q).list : [];
        if (!list.length) return rest;
        const cfg = dropGuards(q.cfg, list);
        const { vr, spd, afdd } = factsOf(cfgN(cfg));
        return { ...rest, cfg, ...(q.sent?.cfg ? { sent: { ...q.sent, cfg: { ...q.sent.cfg, vr, spd, afdd } } } : {}) };
      });
    case 'sentTotal':
      return patch(s, q => (q.sent && a.total > 0 ? { ...q, sent: { ...q.sent, total: Math.round(a.total * 100) / 100 } } : q));
    case 'extraAdd':
      return patch(s, q => {
        const extras = normExtras([...(q.extras ?? []), ...a.items]);
        const { extras: _e, ...rest } = q;
        void _e;
        return extras ? { ...rest, extras } : rest;
      });
    case 'extraField':
      return patch(s, q => {
        const extras = normExtras((q.extras ?? []).map(e => (e.id !== a.id ? e : { ...e, [a.field]: a.field === 'price' ? a.value : a.field === 'qty' ? (a.value.trim() === '' ? 0 : a.value) : a.value })));
        const { extras: _e, ...rest } = q;
        void _e;
        return extras ? { ...rest, extras } : rest;
      });
    case 'extraDel':
      return patch(s, q => {
        const extras = normExtras((q.extras ?? []).filter(e => e.id !== a.id));
        const { extras: _e, ...rest } = q;
        void _e;
        return extras ? { ...rest, extras } : rest;
      });
    case 'pay':
    case 'payDel':
      return patch(s, ({ pay: _was, ...q }) => {
        void _was;
        const pay = normPay(a.pay);
        return pay ? { ...q, pay } : q;
      });
    case 'orderAdd':
      return patch(s, q => {
        const at = Date.now();
        const all = calcAll(q.lines, q.cfg, { at });
        const rows = allRows(all);
        const { c } = all;
        const now = { c, work: q.work };
        const orders = normOrders([...(q.orders ?? []), makeOrder(q, rows, a.total, at, now)]);
        const sent = snapshot(rows, at, a.total, now);
        const { extras: _e, ...rest } = q;
        void _e;
        return { ...rest, sent, ...(orders ? { orders } : {}) };
      });
    case 'orderSign':
      return patch(s, q => {
        const orders = (q.orders ?? []).map(o => {
          if (o.n !== a.n) return o;
          const signs = setSign(o.signs, a.role, a.img, Date.now());
          const { signs: _s, ...rest } = o;
          void _s;
          return signs ? { ...rest, signs } : rest;
        });
        return { ...q, orders };
      });
    case 'orderOk':
      return patch(s, q => (q.orders?.some(o => o.n === a.n) ? { ...q, orders: q.orders.map(o => (o.n === a.n ? { ...o, ok: a.at } : o)) } : q));
    case 'walkPoint':
      return patchWalk(s, w => setWalkPoint(w, a.key, a.s, a.note));
    case 'walkAdd': {
      const t = a.text.trim();
      if (!t) return s;
      return patchWalk(s, w => ({ ...(w ?? {}), adds: [...(w?.adds ?? []), t] }));
    }
    case 'walkAddDel':
      return patchWalk(s, w => ({ ...(w ?? {}), adds: (w?.adds ?? []).filter((_, i) => i !== a.i) }));
    case 'walkCheck':
      return patchWalk(s, w => ({ ...(w ?? {}), checks: { ...(w?.checks ?? {}), [a.key]: a.on } }));
    case 'walkSign':
      return patchWalk(s, w => ({ ...(w ?? {}), signs: setSign(w?.signs, a.role, a.img, Date.now()) }));
    case 'sign':
      return patch(s, q => {
        const signs = setSign(q.signs, a.role, a.img, Date.now());
        const { signs: _s, ...rest } = q;
        void _s;
        return signs ? { ...rest, signs } : rest;
      });
    case 'lineHave':
      return patchLine(s, a.id, l => {
        const cur = l.have ?? [];
        const have = (['dev', 'cab'] as HaveKey[]).filter(k => (k === a.key ? a.on : cur.includes(k)));
        const next: Line = { ...l, have };
        if (!have.length) delete next.have;
        return next;
      });
    case 'floorAdd':
      return patch(s, q => ({ ...q, floor: [...(q.floor ?? []), newFloorRoom(a.use)] }));
    case 'floorSet':
      return patch(s, q => ({
        ...q,
        floor: (q.floor ?? []).map(r => {
          if (r.id !== a.id) return r;
          if (a.field === 'use' || a.field === 'sys') {
            const n = { ...r, [a.field]: a.value } as FloorRoom;
            return floorKeep(q.lines, r, { ...n, wpm: defaultWpm(n.use, n.sys) });
          }
          if (a.field === 'wpm') return r.sys === 'mat' ? { ...r, wpm: MAT_WPM } : { ...r, wpm: numIn(a.value.slice(0, 6), 400) };
          if (a.field === 'name') return floorKeep(q.lines, r, { ...r, name: a.value.slice(0, 40) });
          return { ...r, [a.field]: numIn(a.value.slice(0, 8), 200) };
        })
      }));
    case 'floorDel':
      return patch(s, q => {
        const floor = (q.floor ?? []).filter(r => r.id !== a.id);
        const { floor: _f, ...rest } = q;
        void _f;
        return floor.length ? { ...q, floor } : rest;
      });
    case 'floorApply': {
      const room = (p.floor ?? []).find(r => r.id === a.id);
      if (!room) return s;
      const res = floorCalc(room);
      if (!res.ok) return s;
      const name = floorAppName(room);
      const was = floorAppIn(room);
      const where = room.name.trim();
      const { app: _app, ...plain } = room;
      void _app;
      const floor = (p.floor ?? []).map(r => (r.id === a.id ? plain : r));
      if (a.line === 'new') {
        const nl = { ...typical(mkLine('Тёплый пол: ' + (where || 'помещение'), 'power', 10, [[name, res.watts, 1]])), zone: zoneAs(p.lines, where) || undefined, ...(room.use === 'bath' ? { wet: true } : {}) };
        return patch(s, q => ({ ...q, floor, lines: phaseNew([...q.lines, nl], q.cfg, [nl.id]) }));
      }
      return patch(s, q => ({
        ...q,
        floor,
        lines: q.lines.map(l => {
          if (l.id !== a.line) return l;
          const ex = l.apps.find(x => x.name === was);
          const apps = ex ? l.apps.map(x => (x === ex ? { ...x, name, w: res.watts, n: 1 } : x)) : [...l.apps.filter(x => x.name.trim() || pn(x.w, 0) > 0), { id: nid(), name, w: res.watts, n: 1 }];
          return { ...l, apps };
        })
      }));
    }
    case 'weakAdd':
      return patch(s, q => {
        const w = q.weak ?? WEAK_EMPTY;
        return { ...q, weak: { ...w, pts: [...w.pts, newWeakPt(a.kind, a.room ?? '')] } };
      });
    case 'weakSet':
      return patch(s, q => (q.weak ? { ...q, weak: { ...q.weak, pts: q.weak.pts.map(x => (x.id === a.id ? { ...x, [a.field]: a.field === 'room' ? clip(a.value, TEXT_MAX.weakRoom) : a.field === 'kind' ? a.value : numIn(a.value.slice(0, 8), a.field === 'n' ? 99 : 500) } : x)) } } : q));
    case 'weakDel':
      return patch(s, q => {
        if (!q.weak) return q;
        const pts = q.weak.pts.filter(x => x.id !== a.id);
        const { weak: _w, ...rest } = q;
        void _w;
        return pts.length ? { ...q, weak: { ...q.weak, pts } } : rest;
      });
    case 'weakOnt':
      return patch(s, q => ({ ...q, weak: { ...(q.weak ?? WEAK_EMPTY), ont: a.on } }));
    case 'appPower':
      return patch(s, q => ({
        ...q,
        lines: q.lines.map(l => (l.id === a.line ? { ...l, apps: l.apps.map(x => (x.id === a.app ? { ...x, w: a.w } : x)) } : l))
      }));
    case 'prio':
      return patch(s, q => ({
        ...q,
        lines: q.lines.map(l => {
          if (!(l.id in a.set)) return l;
          const v = a.set[l.id];
          const next: Line = { ...l };
          if (v) next.prio = v;
          else delete next.prio;
          return next;
        })
      }));
    case 'stage':
      return patch(s, q => {
        const n = normStage(a.n);
        const acts = actsForStage(q.acts, normStage(q.stage) ?? 0, n ?? 0, a.at ?? Date.now());
        const next: Project = { ...q, ...(a.sent ? { sent: a.sent } : {}), ...(acts ? { acts } : {}) };
        if (n === undefined) delete next.stage;
        else next.stage = n;
        return next;
      });
    case 'noteAdd': {
      const t = a.text.trim().slice(0, NOTE_MAX);
      if (!t) return s;
      return patchLine(s, a.line, l => ((l.notes?.length ?? 0) >= NOTES_MAX ? l : { ...l, notes: [...(l.notes ?? []), { id: nid(), t, at: Date.now() }] }));
    }
    case 'noteToggle':
      return patchLine(s, a.line, l => ({ ...l, notes: l.notes?.map(n => (n.id === a.id ? (n.done ? { id: n.id, t: n.t, at: n.at } : { ...n, done: true }) : n)) }));
    case 'noteDel':
      return patchLine(s, a.line, l => {
        const notes = l.notes?.filter(n => n.id !== a.id) ?? [];
        const next: Line = { ...l, notes };
        if (!notes.length) delete next.notes;
        return next;
      });
    case 'lineWet':
      return patchLine(s, a.id, l => {
        const next: Line = { ...l, wet: a.wet };
        if (a.out) next.out = true;
        else delete next.out;
        return next;
      });
    case 'appField':
      return patchLine(s, a.line, l => ({ ...l, apps: l.apps.map(x => (x.id === a.id ? { ...x, [a.field]: a.field in APP_MAX ? numIn(a.value, APP_MAX[a.field]) : clip(String(a.value), TEXT_MAX.app) } : x)) }));
    case 'appAlt':
      return patchLine(s, a.line, l => ({ ...l, apps: l.apps.map(x => (x.id === a.id ? { ...x, alt: a.on || undefined } : x)) }));
    case 'addApp':
      return patchLine(s, a.line, l => {
        if (a.name === undefined) return { ...l, apps: [...l.apps, { id: nid(), name: '', w: '', n: 1 }] };
        const ex = a.m === undefined ? l.apps.find(x => x.name === a.name && pn(x.w, 0) === a.w && x.m === undefined) : undefined;
        if (ex) return { ...l, apps: l.apps.map(x => (x === ex ? { ...x, n: pn(x.n, 0) + 1 } : x)) };
        const app: Appliance = { id: nid(), name: a.name, w: a.w ?? '', n: 1, ...(a.m !== undefined ? { m: a.m } : {}) };
        return autoName({ ...l, apps: [...l.apps, app] });
      });
    case 'delApp':
      return patchLine(s, a.line, l => ({ ...l, apps: l.apps.filter(x => x.id !== a.id) }));
    case 'cfg': {
      let next = patch(s, q => ({ ...q, cfg: { ...q.cfg, [a.field]: a.field === 'supply' || a.field === 'drop' ? Number(a.value) : a.field in CLIMITS ? numIn(a.value, CLIMITS[a.field][1]) : a.value } }));
      if (a.field === 'obj' && a.value === 'house' && p.cfg.obj !== 'house') next = patch(next, q => ({ ...q, cfg: { ...q.cfg, spd: 'on', sip: q.cfg.sip ?? SIP_LEN_DEF } }));
      if (a.field === 'obj') {
        const was = p.cfg.obj === 'house';
        const now = a.value === 'house';
        if (was !== now && pn(p.cfg.ko, 0) === koDefault(was)) next = patch(next, q => ({ ...q, cfg: { ...q.cfg, ko: koDefault(now) } }));
      }
      if (a.field === 'supply' && Number(a.value) === 3 && p.lines.every(l => l.phase === 'L1')) next = patch(next, q => ({ ...q, lines: balanceLines(q.lines, q.cfg) }));
      return next;
    }
    case 'cfgStep': {
      const lim = CLIMITS[a.field];
      const v = Math.max(lim[0], Math.min(lim[1], round2(pn(p.cfg[a.field], lim[0]) + a.d)));
      return patch(s, q => ({ ...q, cfg: { ...q.cfg, [a.field]: v } }));
    }
    case 'balance':
      return patch(s, q => ({ ...q, lines: balanceLines(q.lines, q.cfg) }));
    case 'meta': {
      const v = clip(a.value, TEXT_MAX[a.field === 'name' ? 'project' : a.field]);
      if (a.id && a.id !== s.cur) return patchOf(s, a.id, q => ({ ...q, [a.field]: v }));
      return patch(s, q => ({ ...q, [a.field]: v }));
    }
    case 'archiveProject':
      return patchOf(s, a.id, q => {
        const { archived: _a, ...rest } = q;
        void _a;
        return a.on ? { ...rest, archived: Date.now() } : rest;
      });
    case 'normsOk':
      return patchOf(s, a.id, q => ({ ...q, normsOk: a.at }));
    case 'live':
      return patchOf(s, a.id, ({ live, ...q }) => {
        void live;
        return a.live ? { ...q, live: a.live } : q;
      });
    case 'edit': {
      const was = s.list.find(x => x.id === a.id);
      return !was || a.run(was) === was ? s : patchOf(s, a.id, a.run);
    }
    case 'pass':
      return patchOf(s, a.id, ({ pass, ...q }) => {
        void pass;
        return a.pass ? { ...q, pass: a.pass } : q;
      });
    case 'ask':
      return patchOf(s, a.id, ({ asks = [], ...q }) => ({ ...q, asks: asks.some(x => x.id === a.ask.id) ? asks.map(x => (x.id === a.ask.id ? a.ask : x)) : [...asks, a.ask].slice(0, ASK_MAX) }));
    case 'askDel':
      return patchOf(s, a.id, ({ asks = [], ...q }) => {
        const left = asks.filter(x => x.id !== a.ask);
        return left.length ? { ...q, asks: left } : q;
      });
    case 'logAdd':
      return setLog(s, log => logAdd(log, { date: a.date, text: a.text }));
    case 'logBack':
      return setLog(s, log => logAdd(log, a.entry), a.id);
    case 'logDel':
      return setLog(s, log => logDrop(log, a.id));
    case 'liveGot':
      return patchOf(s, a.id, q => (q.live ? { ...q, live: { ...q.live, got: a.n } } : q));
    case 'signCode':
      return patchOf(s, a.id, q => ({ ...q, signCode: a.code }));
    case 'visit':
      return patchOf(s, a.id, q => ({ ...q, visits: normVisits(q.visits?.some(x => x.id === a.visit.id) ? q.visits.map(x => (x.id === a.visit.id ? a.visit : x)) : [...(q.visits ?? []), a.visit]) }));
    case 'visitDel':
      return patchOf(s, a.id, ({ visits, ...q }) => {
        const left = normVisits(visits?.filter(x => x.id !== a.visit));
        return left ? { ...q, visits: left } : q;
      });
    case 'nudged':
      return patchOf(s, a.id, q => ({ ...q, nudged: a.at }));
    case 'replace': {
      if (p.demo) {
        const own = { ...newProject(a.content, 'Новый проект'), id: p.id, updated: bump(p) };
        return { ...s, list: s.list.map(x => (x.id === p.id ? own : x)), sel: firstId(own) };
      }
      const next = patch(s, q => ({ ...startOver(q, a.content), ...(!a.content.sample && q.sample ? { name: 'Новый проект' } : {}) }));
      const np = cur(next);
      return { ...next, list: next.list.map(x => (x.id === np.id ? { ...x, sample: a.content.sample } : x)), sel: firstId(np) };
    }
    case 'bringBack': {
      const { gone, ...rest } = s;
      return gone ? patchOf(rest, gone.was.id, q => bringBack(q, gone)) : s;
    }
    case 'putBack': {
      if (!s.list.some(x => x.id === a.project.id)) return s;
      const next = { ...s, list: s.list.map(x => (x.id === a.project.id ? { ...a.project, updated: bump(x) } : x)) };
      return a.project.id === s.cur ? { ...next, sel: firstId(a.project) } : next;
    }
    case 'openProject': {
      const t = s.list.find(x => x.id === a.id);
      return t ? { ...s, cur: t.id, sel: firstId(t) } : s;
    }
    case 'addProject': {
      const pr = newProject({ ...a.content, ...(a.part ? { part: a.part } : {}), ...(a.plan ? { plan: a.plan } : {}), ...(a.photos ? { photos: a.photos } : {}), address: a.address ?? '', client: a.client ?? '', author: a.author ?? '', ...(a.acts ? { acts: a.acts } : {}), ...(a.proto ? { proto: a.proto } : {}) }, uniqName(s.list.map(x => x.name), a.name), !!a.photos);
      return { ...s, list: [...s.list, pr], cur: pr.id, sel: firstId(pr) };
    }
    case 'dupProject': {
      const src = s.list.find(x => x.id === a.id);
      if (!src) return s;
      const cp = newProject(withPhotos({ ...src, sample: false }, a.photos ?? {}), uniqName(s.list.map(x => x.name), (src.name || 'Без названия') + ' (копия)'), true);
      const list = [...s.list];
      list.splice(list.indexOf(src) + 1, 0, cp);
      return { ...s, list, cur: cp.id, sel: firstId(cp) };
    }
    case 'delProject': {
      const at = s.list.findIndex(x => x.id === a.id);
      let list = s.list.filter(x => x.id !== a.id);
      if (!list.length) list = [newProject(blank(), 'Новый проект')];
      const keep = list.some(x => x.id === s.cur);
      const target = keep ? (list.find(x => x.id === s.cur) as Project) : list[Math.min(Math.max(0, at), list.length - 1)];
      return { ...s, list, cur: target.id, sel: keep ? s.sel : firstId(target) };
    }
    case 'trainOn': {
      const back = s.train ?? { cur: s.cur, sel: s.sel };
      const list = [...s.list.filter(x => x.id !== s.train?.id), a.project];
      return { ...s, list, cur: a.project.id, sel: firstId(a.project), train: { id: a.project.id, cur: back.cur, sel: back.sel } };
    }
    case 'trainOff': {
      if (!s.train) return s;
      const { train, ...rest } = s;
      const list = s.list.filter(x => x.id !== train.id);
      const at = list.find(x => x.id === train.cur) ?? list[0];
      return { ...rest, list, cur: at.id, sel: at.lines.some(l => l.id === train.sel) ? train.sel : firstId(at) };
    }
    case 'importProjects': {
      if (!a.projects.length) return s;
      const names = s.list.map(x => x.name);
      const add = a.projects.map(x => {
        const name = uniqName(names, x.name);
        names.push(name);
        return { ...x, name };
      });
      const last = add[add.length - 1];
      return { ...s, list: [...s.list, ...add], cur: last.id, sel: firstId(last) };
    }
    case 'demos': {
      const left = s.list.filter(x => !a.drop.includes(x.id));
      const fresh = a.add.filter(x => !left.some(y => y.id === x.id));
      const both = [...left, ...fresh];
      const list = both.length ? both : [newProject(blank(), 'Новый проект')];
      const to = a.open ? list.find(x => x.id === a.open) : undefined;
      const at = to ?? list.find(x => x.id === s.cur) ?? fresh[0] ?? list[0];
      return { ...s, list, cur: at.id, sel: at.id === s.cur ? s.sel : firstId(at) };
    }
    case 'sync': {
      if (s.list !== a.from) return s;
      const at = a.list.find(x => x.id === s.cur) ?? a.list[0];
      return { ...s, list: a.list, sync: a.n, cur: at.id, sel: at.lines.some(l => l.id === s.sel) ? s.sel : firstId(at) };
    }
    case 'hydrate': {
      if (!a.projects.length) return s;
      const swap = a.replace && s.list.every(x => x.sample);
      const stored = new Map(a.projects.map(x => [x.id, x]));
      const mem = swap ? [] : s.list.map(x => {
        const d = stored.get(x.id);
        return d && d.updated > x.updated ? d : x;
      });
      const list = mergeLists(mem, a.projects, a.order);
      const at = list.find(x => x.id === s.cur) ?? list.find(x => x.id === a.order[0]) ?? list[0];
      return { ...s, list, cur: at.id, sel: at.id === s.cur ? s.sel : firstId(at) };
    }
    default:
      return s;
  }
}

export { normProject };

const grew = (now: unknown[] | undefined, was: unknown[] | undefined, max: number): boolean => (now?.length ?? 0) > max && (now?.length ?? 0) > (was?.length ?? 0);

const appsGrew = (now: { id: string; apps: unknown[] }[] | undefined, was: { id: string; apps: unknown[] }[] | undefined): boolean =>
  now !== was && !!now?.some(x => x.apps.length > MAX_APPS && grew(x.apps, was?.find(y => y.id === x.id)?.apps, MAX_APPS));

function overflow(was: State, now: State): FullKind | null {
  if (grew(now.list, was.list, MAX_PROJECTS)) return 'projects';
  const a = was.list.find(x => x.id === now.cur);
  const b = now.list.find(x => x.id === now.cur);
  if (!a || !b || a === b) return null;
  if (grew(b.lines, a.lines, MAX_LINES)) return 'lines';
  if (grew(b.rooms, a.rooms, MAX_ROOMS)) return 'rooms';
  return appsGrew(b.lines, a.lines) || appsGrew(b.rooms, a.rooms) ? 'apps' : null;
}

function noRoom(s: State, a: Action): FullKind | null {
  const p = s.list.find(x => x.id === s.cur);
  if (a.t === 'orderAdd' && (p?.orders?.length ?? 0) >= ORDER_MAX) return 'orders';
  return a.t === 'extraAdd' && (p?.extras?.length ?? 0) + a.items.length > EXTRA_MAX ? 'extras' : null;
}

function settle(s: State): State {
  const lines = s.list.find(x => x.id === s.cur)?.lines ?? [];
  const has = (id: string): boolean => lines.some(l => l.id === id && l.feed);
  const kept = s.board && has(s.board) ? s.board : '';
  const board = !s.sel || s.sel === kept ? kept : lines.some(l => l.id === s.sel) ? boardOf(lines, s.sel) : kept;
  return board === (s.board ?? '') ? s : { ...s, board };
}

export function reducer(s: State, a: Action): State {
  const next = settle(reduce(s, a));
  if (a.t === 'hydrate' || a.t === 'sync' || a.t === 'trainOn') return next;
  const what = noRoom(s, a) ?? overflow(s, next);
  if (what) return { ...s, full: { what, n: (s.full?.n ?? 0) + 1 } };
  const was = isRemoval(a) && next !== s ? s.list.find(x => x.id === (a.t === 'visitDel' ? a.id : s.cur)) : undefined;
  return was ? { ...next, gone: { was, ...(a.t === 'sign' ? { role: a.role } : {}) } } : next;
}
