import type { Calc, Device, LineType } from '../core/types';
import { fmt, fs, groupNo, plural, screenNo } from '../core/format';
import { ROWLEN } from '../core/norms';
import { deviceKind, prioContactor, uzoTag, vrContactor } from '../core/protection';
import { autoIcu, rcdTag } from '../core/devset';
import { railRows, useAvail, useFitCols } from './railfit';
import { shieldCount } from '../core/calc';
import { Fragment, memo, useEffect, useRef, useState } from 'react';
import type { PointerEvent as RPointer, ReactNode } from 'react';
import { Fold, Tip } from './common';
import { same } from './hold';
import { Button } from './kit';
import { BP, mediaMatches, useMedia } from './media';
import { haptic } from './haptic';
import { combRuns, deadSet, NO_ZONE, outage, related } from '../core/panelrel';
import { RowPeek } from './RowPeek';
import { DevFace } from './DevFace';
import { MarkedFace } from './DevMark';
import type { Mark, MoveCheck } from '../core/panelcard';
import { BusRow, WireRow } from './PanelWires';
import type { BusSpec } from './PanelWires';
import { assembly } from '../core/assembly';
import type { AsmBus } from '../core/assembly';
import { faultCase, faultLines } from '../core/fault';
import type { FaultKind } from '../core/fault';
import { FaultBox, FaultHead } from './FaultBox';
import '../styles/panel-live.css';
import { Empty } from './fields';

export const Summary = memo(function Summary({ a, onBalance, solo = false }: { a: Calc; onBalance: () => void; solo?: boolean }) {
  const mx = a.phases ? Math.max(a.phases.L1, a.phases.L2, a.phases.L3, 0.001) : 1;
  const cols = { L1: 'var(--l1)', L2: 'var(--l2)', L3: 'var(--l3)' };
  return (
    <div className="pane-sum">
      {a.phases && (
        <Fold title="Нагрузка по фазам" className="c-phase" open={solo || a.imb > 25} badge={<span className={'pill ' + (a.imb > 25 ? 'warn' : 'ok')}>{a.imb > 25 ? 'Перекос ' + fmt(a.imb, 0) + ' %' : 'Ровно'}</span>}>
          <Button size="sm" variant="tonal" onClick={onBalance}>Выровнять</Button>
          {(['L1', 'L2', 'L3'] as const).map(k => (
            <div className="phase" key={k}>
              <span className="n">{k}</span>
              <div className="meter"><i style={{ transform: 'scaleX(' + Math.min(1, (a.phases as NonNullable<Calc['phases']>)[k] / mx) + ')', background: cols[k] }} /></div>
              <b>{fmt((a.phases as NonNullable<Calc['phases']>)[k], 1)} А</b>
            </div>
          ))}
        </Fold>
      )}
    </div>
  );
});

const EXTRA: Record<string, [string, string]> = { spd: ['УЗИП', 'Защита от перенапряжений'], vr: ['Реле U', 'Реле контроля напряжения'], prio: ['Приоритет', 'Реле приоритета нагрузки'] };

type Mode = 'pick' | 'off' | 'kz';

type ModProps = {
  still?: boolean;
  d: Device;
  i: number;
  t?: LineType;
  icu?: number | null;
  drag: string | null;
  over: boolean;
  sel: boolean;
  hot: boolean;
  rel: boolean;
  dead: boolean;
  off: boolean;
  pinned: boolean;
  mark?: string;
  sign: Mark;
  ty?: string;
  mode: Mode;
  movable: boolean;
  prev?: string;
  next?: string;
  onPick?: (id: string) => void;
  onMove?: (id: string, to: string) => void;
  onHov: (i: number | null) => void;
  onAct: (i: number) => void;
};

const sameMod = (a: ModProps, b: ModProps): boolean => {
  const { d: da, ...ra } = a;
  const { d: db, ...rb } = b;
  return same(ra, rb) && same(da, db);
};

const capOf = (d: Device, cap: string): string => (d.lid ? cap : d.kind === 'in' ? 'Ввод' : (vrContactor(d) ? 'Контактор' : (d.kind === 'spd' || d.kind === 'vr' || d.kind === 'prio' ? EXTRA[d.kind][0] : d.zone ?? '')));

const SIGN_SAY = { bad: '. Есть нарушение', warn: '. Есть замечание', tip: '. Есть совет' } as const;

const Module = memo(function Module({ sign, still, d, i, t, icu, drag, over, sel, hot, rel, dead, off, pinned, mark, ty, mode, movable, prev, next, onPick, onMove, onHov, onAct }: ModProps) {
  const cls = 'dev dev-' + d.kind + (d.arc ? ' arc' : '') + (d.st ? ' is-' + d.st : '') + (d.lid && drag === d.lid ? ' drag' : '') + (over && drag !== d.lid ? ' over' : '') + (sel ? ' sel' : '') + (hot ? ' hot' : '') + (rel ? ' rel' : '') + (dead ? ' dead' : '') + (pinned ? ' pin' : '') + (mark ? ' ' + mark : '');
  const style = { ['--n' as string]: d.mod, ['--i' as string]: i };
  if (still) {
    return (
      <div className={cls} style={style} data-tip={screenNo(d.title)} data-t={d.lid ? t : undefined}>
        <DevFace d={d} sub="" dead={dead} mini />
      </div>
    );
  }
  const lid = d.lid;
  const title = screenNo(d.title);
  const say = mode === 'kz'
    ? '. ' + title + (lid ? (pinned ? '. Место КЗ в этой группе' : '. Проверить КЗ в этой группе') : '')
    : mode === 'off'
    ? '. ' + title + (off ? '. Отключён, нажмите, чтобы включить' : (dead ? '. Обесточен выше по цепи. Нажмите, чтобы отключить и его' : '. Нажмите, чтобы отключить'))
    : (lid ? '. ' + title + ', ' + d.label + '. Открыть группу' + (movable ? '. Alt и стрелки меняют порядок' : '') : '. ' + title + '. Показать связанные аппараты');
  return (
    <button
      type="button"
      className={cls}
      style={style}
      data-tip={title}
      data-ph={d.ph}
      data-t={t}
      data-i={i}
      data-lid={lid}
      aria-current={sel && mode === 'pick' ? 'true' : undefined}
      aria-pressed={mode === 'off' ? off : (mode === 'kz' ? (lid ? pinned : undefined) : (lid ? undefined : pinned))}
      onMouseEnter={() => onHov(i)}
      onMouseLeave={() => onHov(null)}
      onClick={() => {
        if (mode !== 'pick' || !lid) onAct(i);
        else onPick?.(lid);
      }}
      onKeyDown={e => {
        if (!e.altKey || !onMove || !lid || !movable || mode !== 'pick') return;
        const to = e.key === 'ArrowLeft' ? prev : (e.key === 'ArrowRight' ? next : undefined);
        if (to) {
          e.preventDefault();
          onMove(lid, to);
          requestAnimationFrame(() => (document.querySelector('.rail [data-lid="' + lid + '"]') as HTMLElement | null)?.focus());
        }
      }}
    >
      <MarkedFace d={d} sub={lid ? (d.kind === 'rcd' ? (d.ma ?? '') + 'мА' : '') : screenNo(d.sub)} dead={dead} ty={ty} icu={icu} mark={sign} />
      <span className="vh">{d.label}{' '}{lid ? (d.mod > 1 ? screenNo(d.sub) : '') : screenNo(d.sub)}{say}{sign ? SIGN_SAY[sign] : ''}</span>
    </button>
  );
}, sameMod);

function busesOf(list: AsmBus[], hot: Set<string>): BusSpec[] {
  return list.flatMap(b => {
    const per = Math.ceil(b.terms.length / b.count);
    return Array.from({ length: b.count }, (_, k) => ({ kind: b.kind, name: b.name + (b.count > 1 ? ' · ' + (k + 1) : ''), holes: b.holes, terms: b.terms.slice(k * per, (k + 1) * per), hot }));
  });
}

type Ask = { id: string; to: string; zone?: string; name: string; uzo: boolean; grows: string };
type Grab = { lid: string; pid: number; x: number; y: number; on: boolean; touch: boolean; timer: number };

const zkey = (z: string | undefined): string => (z ?? '').trim().toLowerCase();

function DevPeek({ a, d, top, left }: { a: Calc; d: Device; top: number; left: number }) {
  const u = d.kind === 'uzo' ? a.uzos.find(z => z.zone === d.zone) : undefined;
  const facts: [string, string][] = [];
  if (d.kind === 'in') {
    facts.push(['Аппарат', 'Вводной автомат ' + d.label]);
    facts.push(['Ток ввода', fmt(a.Itot, 1) + ' из ' + (a.inIn ?? 0) + ' А']);
    facts.push(['Групп', String(a.rows.filter(x => !x.r.empty && x.r.In).length)]);
  } else if (u) {
    facts.push(['Аппарат', 'УЗО ' + u.In + ' А, ' + u.ma + ' мА' + (uzoTag(u) ? ', ' + uzoTag(u) : '') + (u.brand ? ', ' + u.brand : '')]);
    facts.push(['Нагрузка', fmt(u.load, 1) + ' А']);
    facts.push(['Группы', u.groups.map(k => groupNo(k)).join(', ')]);
  } else {
    facts.push(['Аппарат', screenNo(d.title)]);
  }
  return (
    <div className="peek" aria-hidden="true" style={{ top, left }}>
      <div className="peek-h">
        <span className="peek-n">
          <b>{d.kind === 'in' ? 'Ввод' : (u ? 'УЗО: ' + u.zone : capOf(d, ''))}</b>
          <small>{u ? 'При срабатывании отключит ' + u.groups.length + ' ' + plural(u.groups.length, ['группу', 'группы', 'групп']) : (d.kind === 'in' ? 'Отключает весь щиток' : screenNo(d.sub))}</small>
        </span>
      </div>
      <dl className="peek-f">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const ZOOM_FROM = 25;
const EDGE = 40;
const GLIDE = 6;

const NO_MARKS: readonly Mark[] = [];

const growText = (r: MoveCheck | undefined): string => (r?.grows ? 'Понадобится ' + (r.boxes > 1 ? r.boxes + ' ' + plural(r.boxes, ['корпус', 'корпуса', 'корпусов']) + ' по ' : 'корпус на ') + r.size + ' мод.' : '');

export const PanelPane = memo(function PanelPane({ a, marks = NO_MARKS, zoom = 1, pin: pinIn, onPin, check, onPick, onMove, zones = false, sel = null, hot = null, onHot = () => undefined, mini = false, onMore, aside }: { a: Calc; marks?: readonly Mark[]; zoom?: number; pin?: number | null; onPin?: (i: number | null) => void; check?: (id: string, to: string, zone?: string) => MoveCheck; onPick?: (id: string) => void; onMove?: (id: string, to: string, zone?: string) => void; zones?: boolean; sel?: string | null; hot?: string | null; onHot?: (id: string | null) => void; mini?: boolean; onMore?: () => void; aside?: ReactNode }) {
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const [verdict, setVerdict] = useState<{ ok: boolean; t: string } | null>(null);
  const [mode, setMode] = useState<Mode>('pick');
  const [cover, setCover] = useState(false);
  const [offState, setOffState] = useState<{ devs: Device[]; set: Set<number> }>({ devs: a.devs, set: new Set() });
  const [pinState, setPinState] = useState<{ devs: Device[]; i: number | null }>({ devs: a.devs, i: null });
  const [hov, setHov] = useState<number | null>(null);
  const [peek, setPeek] = useState<{ i: number; top: number; left: number } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [kz, setKz] = useState<{ lid: string | null; at: number | null; kind: FaultKind; run: number }>({ lid: null, at: null, kind: 'ln', run: 0 });
  const [phase, setPhase] = useState(9);
  const grab = useRef<Grab | null>(null);
  const askRef = useRef<HTMLDivElement | null>(null);
  const swallow = useRef(false);
  const peekT = useRef(0);
  const off = offState.devs === a.devs ? offState.set : new Set<number>();
  const pin = onPin ? pinIn ?? null : (pinState.devs === a.devs ? pinState.i : null);
  const setPin = (i: number | null): void => {
    if (onPin) onPin(i);
    else setPinState({ devs: a.devs, i });
  };
  const kinds = new Set(a.devs.map(d => d.kind));
  const c = a.c;
  const rl = ROWLEN[a.size];
  const per = Math.max(1, Math.round(a.size / rl));
  const boxes = Math.max(1, shieldCount(a));
  const [fitRef, fit] = useFitCols<HTMLDivElement>(rl, 14, 1);
  const [wrapRef, avail] = useAvail<HTMLDivElement>();
  const tight = !mini && avail > 0 && avail / (rl + 1.2) < ZOOM_FROM;
  const cols = mini ? fit : rl;
  const phys = railRows(a.devs, cols, rl, mini ? a.size : a.size * boxes);
  const split = cols < rl;
  const nameOf: Record<string, string> = {};
  const typeOf = new Map<string, LineType>();
  a.rows.forEach((x, i) => {
    nameOf[groupNo(i)] = x.l.name.trim() || 'Без названия';
    typeOf.set(x.l.id, x.l.type);
  });
  const rowLids = a.rows.map(x => x.l.id);
  const lids = a.devs.filter(x => x.lid).map(x => x.lid as string);
  const wide = useMedia(BP.wide2);
  const [listPick, setListOpen] = useState<boolean | null>(null);
  const listOpen = wide || (listPick ?? false);
  const rows = per;
  const idx = new Map(a.rows.map((x, i) => [x.l.id, i]));
  const live = !mini;
  const movable = live && !!onMove && mode === 'pick';
  const devAt = (lid: string | null): number => (lid ? a.devs.findIndex(d => d.lid === lid) : -1);
  const fLines = live ? faultLines(a) : [];
  const has = (id: string | null): boolean => !!id && fLines.some(x => x.l.id === id);
  const kzLid = mode === 'kz' ? (has(kz.lid) ? kz.lid : (has(sel) ? sel : fLines[0]?.l.id ?? null)) : null;
  const kzRow = kzLid ? a.rows.find(x => x.l.id === kzLid) : undefined;
  const fault = kzLid && kzRow ? faultCase(a, kzLid, kz.at ?? kzRow.r.len, kz.kind) : null;
  const order = fault ? [...fault.chain].reverse().filter(l => l.state === 'trip').map(l => l.i) : [];
  const dropped = new Set(order.slice(0, phase));
  const chainSet = new Set(fault ? fault.chain.map(l => l.i) : []);
  const markOf = (i: number): string | undefined => {
    if (!fault || !chainSet.has(i)) return undefined;
    const l = fault.chain.find(y => y.i === i);
    return 'kz-path' + (l?.role === 'group' ? ' kz-at' : '') + (dropped.has(i) ? ' kz-off' : '') + (l?.state === 'maybe' && phase >= order.length ? ' kz-maybe' : '');
  };
  const follow = mode === 'pick' && onPin && pin !== null ? pin : devAt(kzLid ?? sel);
  const [rowPick, setRowPick] = useState<{ row: number; at: number; from: number } | null>(null);
  const rowOfDev = (i: number): number => Math.max(0, phys.findIndex(x => x.chunks.some(ch => ch.includes(i))));
  const picked = rowPick && rowPick.from === follow && rowPick.row < phys.length ? rowPick : null;
  const firstRow = phys.findIndex(x => x.chunks.some(ch => ch.some(i => i !== null && !!a.devs[i].lid)));
  const curRow = picked ? picked.row : (follow >= 0 ? rowOfDev(follow) : Math.max(0, firstRow));
  const curDev = picked ? picked.at : follow;
  const zoomRef = useRef<HTMLDivElement | null>(null);
  const roller = (): HTMLElement | null => (tight ? zoomRef.current : zoomRef.current?.closest<HTMLElement>('.rail-wrap') ?? null);
  useEffect(() => {
    const box = tight ? zoomRef.current : zoomRef.current?.closest<HTMLElement>('.rail-wrap');
    if ((!tight && zoom <= 1) || !box) return;
    const el = curDev >= 0 ? box.querySelector<HTMLElement>('[data-i="' + curDev + '"]') : null;
    const left = el ? el.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft - (box.clientWidth - el.offsetWidth) / 2 : 0;
    box.scrollTo?.({ left, behavior: mediaMatches('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth' });
  }, [tight, zoom, curRow, curDev]);
  const hovFocus = hov ?? (hot ? devAt(hot) : -1);
  const focus = mode !== 'pick' ? -1 : (hovFocus >= 0 ? hovFocus : (pin ?? devAt(sel)));
  const rel = mode === 'kz' ? chainSet : (focus >= 0 ? related(a.devs, focus, rowLids) : new Set<number>());
  const dim = live && !drag && ((mode === 'pick' && (hovFocus >= 0 || pin !== null)) || (mode === 'kz' && !!fault));
  const lit = live && mode === 'pick' && focus >= 0;
  const dead = deadSet(a.devs, mode === 'kz' ? dropped : off, rowLids);
  const calmNow = (): boolean => mediaMatches('(prefers-reduced-motion: reduce)');
  const replay = (next: Partial<typeof kz>): void => {
    setKz({ ...kz, ...next, run: kz.run + 1 });
    setPhase(calmNow() ? 9 : 0);
  };
  useEffect(() => {
    if (mode !== 'kz' || calmNow()) return;
    const ts = [1, 2, 3].map(k => window.setTimeout(() => setPhase(k), 520 + (k - 1) * 360));
    ts.push(window.setTimeout(() => setPhase(9), 520 + 3 * 360));
    return () => ts.forEach(t => window.clearTimeout(t));
  }, [mode, kz.run]);
  const out = outage(a.devs, dead, a.rows);

  const zoneOfLid = (lid: string): string => a.rows.find(x => x.l.id === lid)?.l.zone ?? '';
  const tryMove = (id: string, to: string): void => {
    if (!onMove || id === to) return;
    const zt = zoneOfLid(to);
    const other = zones && zkey(zoneOfLid(id)) !== zkey(zt);
    const grows = growText(check?.(id, to, other ? zt.trim() : undefined));
    if (other || grows) {
      const src = a.rows.find(x => x.l.id === id);
      const tr = a.rows.find(x => x.l.id === to);
      setAsk({ id, to, ...(other ? { zone: zt.trim() } : {}), name: src?.l.name.trim() || 'Без названия', grows, uzo: other && !!(tr?.r.rcd && !tr.r.rcbo && src?.r.rcd && !src.r.rcbo) });
      return;
    }
    onMove(id, to);
  };

  const closePeek = (): void => {
    window.clearTimeout(peekT.current);
    setPeek(null);
  };
  const hover = (i: number | null): void => {
    setHov(i);
    const lid = i === null ? null : a.devs[i]?.lid ?? null;
    onHot(lid);
    closePeek();
    if (i === null || grab.current?.on || !mediaMatches('(hover: hover) and (pointer: fine)')) return;
    peekT.current = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>('.rail [data-i="' + i + '"]');
      if (!el || !el.matches(':hover')) return;
      const b = el.getBoundingClientRect();
      setPeek({ i, top: Math.max(64, Math.min(b.top, window.innerHeight - 240)), left: b.right + 312 < window.innerWidth ? b.right + 10 : Math.max(8, b.left - 310) });
    }, 450);
  };
  useEffect(() => () => window.clearTimeout(peekT.current), []);
  useEffect(() => {
    const el = askRef.current;
    if (!ask || !el) return;
    el.scrollIntoView?.({ block: 'center', behavior: mediaMatches('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth' });
    el.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }, [ask]);

  const act = (i: number): void => {
    if (mode === 'kz') {
      const lid = a.devs[i]?.lid;
      if (lid && has(lid)) replay({ lid, at: null });
      return;
    }
    if (mode === 'off') {
      const next = new Set(off);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      setOffState({ devs: a.devs, set: next });
      haptic();
      return;
    }
    setPin(pin === i ? null : i);
  };

  const aimed = useRef('');
  const pull = useRef(0);
  const last = useRef({ x: 0, y: 0 });
  const aim = (x: number, y: number, lid: string): void => {
    const el = document.elementFromPoint(x, y);
    const free = el?.closest('.rail .dev-free')?.closest('.dr');
    const mates = free ? free.querySelectorAll<HTMLElement>('button[data-lid]') : null;
    const hit = mates ? mates[mates.length - 1] : el?.closest<HTMLElement>('.rail button[data-i],.ov [data-ov]');
    const to = hit?.dataset.lid;
    const key = to ?? (hit ? 'dev' + (hit.dataset.i ?? hit.dataset.ov) : free ? 'row' : '');
    if (key === aimed.current) return;
    aimed.current = key;
    setOver(to && to !== lid ? to : null);
    if (!key || to === lid) setVerdict(null);
    else if (to) {
      const zt = zoneOfLid(to).trim();
      const other = zones && zkey(zoneOfLid(lid)) !== zkey(zt);
      const grows = growText(check?.(lid, to, other ? zt : undefined));
      setVerdict({ ok: !grows, t: 'На место ' + groupNo(idx.get(to) ?? 0) + (other ? ', помещение «' + (zt || NO_ZONE) + '»' : '') + (grows ? '. ' + grows : '') });
    } else setVerdict({ ok: false, t: hit ? 'Место занято: ' + screenNo(a.devs[Number(hit.dataset.i ?? hit.dataset.ov)]?.title ?? '') : 'В пустой ряд нельзя: аппараты стоят подряд' });
  };
  const glide = (): void => {
    const g = grab.current;
    const box = roller();
    if (!pull.current || !g?.on || !box) {
      pull.current = 0;
      return;
    }
    box.scrollLeft += pull.current * GLIDE;
    aim(last.current.x, last.current.y, g.lid);
    window.requestAnimationFrame(glide);
  };
  const steer = (x: number, y: number): void => {
    const box = tight || zoom > 1 ? roller()?.getBoundingClientRect() : undefined;
    const inside = !!box && y > box.top && y < box.bottom;
    const next = !inside ? 0 : x < box.left + EDGE ? -1 : x > box.right - EDGE ? 1 : 0;
    const idle = pull.current === 0;
    pull.current = next;
    if (next && idle) window.requestAnimationFrame(glide);
  };
  const endGrab = (): void => {
    const g = grab.current;
    if (g) window.clearTimeout(g.timer);
    grab.current = null;
    pull.current = 0;
    setDrag(null);
    setOver(null);
    setGhost(null);
    setVerdict(null);
    aimed.current = '';
  };
  useEffect(() => {
    const stop = (e: TouchEvent) => {
      if (grab.current?.on && e.cancelable) e.preventDefault();
    };
    window.addEventListener('touchmove', stop, { passive: false });
    return () => window.removeEventListener('touchmove', stop);
  }, []);
  const begin = (g: Grab): void => {
    g.on = true;
    swallow.current = true;
    setDrag(g.lid);
    setGhost({ x: g.x, y: g.y });
    closePeek();
    haptic(18);
  };
  const onDown = (e: RPointer<HTMLDivElement>): void => {
    if (!movable || e.button > 0) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('button[data-lid]');
    const lid = el?.dataset.lid;
    if (!lid) return;
    swallow.current = false;
    const touch = e.pointerType !== 'mouse';
    const g: Grab = { lid, pid: e.pointerId, x: e.clientX, y: e.clientY, on: false, touch, timer: 0 };
    if (touch) g.timer = window.setTimeout(() => { if (grab.current === g) begin(g); }, 380);
    grab.current = g;
  };
  const onMoveP = (e: RPointer<HTMLDivElement>): void => {
    const g = grab.current;
    if (!g || g.pid !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - g.x, e.clientY - g.y);
    if (!g.on) {
      if (g.touch) {
        if (dist > 8) endGrab();
        return;
      }
      if (dist < 6) return;
      begin(g);
    }
    setGhost({ x: e.clientX, y: e.clientY });
    last.current = { x: e.clientX, y: e.clientY };
    aim(e.clientX, e.clientY, g.lid);
    steer(e.clientX, e.clientY);
  };
  const onUp = (e: RPointer<HTMLDivElement>): void => {
    const g = grab.current;
    if (!g || g.pid !== e.pointerId) return;
    if (g.on && over) tryMove(g.lid, over);
    endGrab();
  };

  type Cell = { key: string; n: number; node: ReactNode; lb: string; txt: string; i?: number; wires?: string[]; load?: number };
  const free1 = (key: string): Cell => ({ key, n: 1, node: <div key={key} style={{ ['--n' as string]: 1 }} className="dev dev-free" data-tip="Резерв" aria-hidden="true" />, lb: ' free', txt: '' });
  const cellOf = (i: number): Cell => {
    const d = a.devs[i];
    const lid = d.lid;
    const k = lid ? lids.indexOf(lid) : -1;
    const n = lid ? idx.get(lid) ?? -1 : -1;
    const t = lid ? typeOf.get(lid) : undefined;
    const txt = mini && d.kind === 'uzo' ? 'УЗО' : mini && d.kind === 'prio' ? (prioContactor(d) ? 'KM' : 'Реле') : n >= 0 ? groupNo(n) : (d.kind === 'in' ? 'Ввод' : (d.kind === 'uzo' || d.kind === 'rcd' ? (d.zone || 'УЗО') : (vrContactor(d) ? 'KM' : (EXTRA[d.kind]?.[0] ?? ''))));
    const isRel = rel.has(i);
    const row = n >= 0 ? a.rows[n] : undefined;
    const u = d.kind === 'uzo' ? a.uzos.find(z => z.zone === d.zone) : undefined;
    const ty = u ? u.rt + (u.sel ? ' S' : '') : (d.kind === 'rcd' && row ? row.r.rcdT : undefined);
    const lines = !lid ? [] : (d.ph === '3' ? ['L1', 'L2', 'L3'] : [d.ph ?? 'L1']);
    const wires = lines.map(x => x.toLowerCase()).concat(d.kind === 'rcd' ? ['n'] : []);
    const load = row && row.r.In ? Math.round(row.r.I / row.r.In * 100) : undefined;
    return {
      i,
      wires,
      load,
      key: lid ?? d.kind + i,
      n: d.mod,
      lb: ' k-' + d.kind + (t ? ' lt-' + t : '') + (lid ? lid === sel && (!onPin || pin === null) ? ' sel' : '' : onPin && pin === i ? ' sel' : '') + (isRel ? ' rel' : '') + (dead.has(i) ? ' dead' : ''),
      txt,
      node: <Module key={lid ?? d.kind + i} still={mini && !onPick} d={d} i={i} t={t} icu={d.kind === 'mcb' || d.kind === 'in' || d.kind === 'rcd' ? (row?.r.icu ?? autoIcu(c.zs)) : null} drag={drag} over={!!lid && over === lid} sel={!!lid && lid === sel && (!onPin || pin === null)} sign={marks[i] ?? null} hot={!!lid && lid === hot} rel={isRel} dead={dead.has(i)} off={off.has(i)} pinned={mode === 'kz' ? !!lid && lid === kzLid : pin === i} mark={mode === 'kz' ? markOf(i) : undefined} ty={ty} mode={mode} movable={movable} prev={k > 0 ? lids[k - 1] : undefined} next={k >= 0 ? lids[k + 1] : undefined} onPick={onPick} onMove={movable ? tryMove : undefined} onHov={hover} onAct={act} />
    };
  };
  const groups = phys.map((row, ri) => ({
    spare: row.spare,
    lines: row.chunks.map((ch, ci) => ch.map((x, k) => (x === null ? free1('f' + ri + '-' + ci + '-' + k) : cellOf(x))))
  }));
  type RowG = (typeof groups)[number];
  const boxOf = (gs: RowG[]): { g: RowG; gi: number }[][] => {
    if (mini) return [gs.map((g, gi) => ({ g, gi }))];
    const out: { g: RowG; gi: number }[][] = [];
    gs.forEach((g, gi) => {
      if (gi % per === 0) out.push([]);
      out[out.length - 1].push({ g, gi });
    });
    return out;
  };
  const rowSay = (lines: Cell[][]): string => lines.flat().filter(x => x.i !== undefined).map(x => x.txt).join(', ') || 'свободен';
  const asmBuses = live ? assembly(a).buses : [];
  const hotTerms = new Set<string>();
  if (focus >= 0) rel.forEach(j => { const k = idx.get(a.devs[j]?.lid ?? ''); if (k !== undefined) hotTerms.add('Г' + (k + 1)); });
  const buses: BusSpec[] = live && !cover && mode === 'pick' ? busesOf(asmBuses, hotTerms) : [];
  const dragDev = drag ? a.devs[devAt(drag)] : undefined;
  const peekDev = peek ? a.devs[peek.i] : undefined;
  const peekRow = peekDev?.lid ? a.rows.findIndex(x => x.l.id === peekDev.lid) : -1;
  const groupsTxt = out.groups.map(k => groupNo(k) + ' ' + (a.rows[k].l.name.trim() || 'Без названия')).join(', ');
  const toggleMode = (to: Mode = 'off'): void => {
    setMode(mode !== 'pick' ? 'pick' : to);
    if (to === 'kz' && mode === 'pick') {
      setKz({ lid: null, at: null, kind: 'ln', run: kz.run + 1 });
      setPhase(calmNow() ? 9 : 0);
    }
    setOffState({ devs: a.devs, set: new Set() });
    setPin(null);
    closePeek();
    endGrab();
  };
  return (
    <section className={'box pane-panel' + (mini ? ' mini' : '') + (mode === 'off' ? ' is-off' : '') + (mode === 'kz' ? ' is-kz' : '')} aria-label={mini ? 'Щиток' : 'Аппараты щитка'}>
      <div className="box-h">
        <h2>Щиток</h2>
        {!mini && <span className="note grow pp-rows">{a.rows.some(x => x.r.In) ? (boxes > 1 ? boxes + ' ' + plural(boxes, ['корпус', 'корпуса', 'корпусов']) + ' по ' : 'Корпус ') + a.size + ' мод. · ' + rows + ' ' + plural(rows, ['ряд', 'ряда', 'рядов']) + ' по ' + rl + ' · занято ' + a.modSum : ''}</span>}
        {mini && <span className="grow" />}
        {live && a.devs.length > 0 && mode === 'pick' && (
          <span className="pp-modes">
            {fLines.length > 0 && <Button size="sm" aria-pressed={false} onClick={() => toggleMode('kz')}>КЗ в группе</Button>}
            <Button size="sm" aria-pressed={false} onClick={() => toggleMode('off')}>Что отключится</Button>
          </span>
        )}
        {live && mode !== 'pick' && <Button size="sm" className="pp-mode" onClick={() => toggleMode()}>Готово</Button>}
        {mini && <span className="mono note">{a.size} мод.</span>}
        {mini && onMore && <Button size="sm" onClick={onMore}>Подробно</Button>}
      </div>
      <div className="pp-body">
        {!mini && mode === 'pick' && (a.rows.some(x => x.r.In) ? (!a.fits && (
          <p className="muted">
            Аппаратам на {a.modSum} мод. тесно даже в корпусе на <b>{a.size}</b> мод. с запасом 20 %: разделите щиток на два.
          </p>
        )) : <Empty>Щиток соберётся, когда в проекте появится группа с приборами.</Empty>)}
        {mode === 'off' && (
          <div className="pp-out" aria-live="polite">
            {out.groups.length ? (
              <>
                <p><b>{'Без питания ' + out.groups.length + ' ' + plural(out.groups.length, ['группа', 'группы', 'групп'])}</b>{': ' + groupsTxt + '.'}</p>
                <p className="muted">{'Помещения: ' + out.zones.join(', ') + '.'}</p>
                <Button size="sm" variant="tonal" onClick={() => setOffState({ devs: a.devs, set: new Set() })}>Включить всё</Button>
              </>
            ) : <p className="muted">Нажмите на вводной, УЗО или автомат, чтобы опустить рычажок и увидеть, какие группы и помещения останутся без питания.</p>}
          </div>
        )}
        {mode === 'kz' && fault && <FaultHead f={fault} />}
        {tight && (
          <div className="ov" style={{ ['--rc' as string]: cols }}>
            {boxOf(groups).map((part, bi) => (
              <div className="encl" key={bi}>
                {part.map(({ g, gi }) => (
                  <button key={gi} type="button" className="ov-r" aria-pressed={gi === curRow} onClick={e => { const at = (e.target as HTMLElement).closest<HTMLElement>('[data-ov]')?.dataset.ov; setRowPick({ row: gi, at: at === undefined ? -1 : Number(at), from: follow }); }}>
                    <span className="vh">{'Ряд ' + (gi + 1) + ' из ' + groups.length + ': ' + rowSay(g.lines)}</span>
                    <span className="ov-m" aria-hidden="true">{g.lines.flat().map(x => (
                      <span key={x.key} className={'ov-d' + (x.i !== undefined && x.i === curDev ? ' sel' : '') + (x.i !== undefined && dead.has(x.i) ? ' dead' : '') + (over && x.i !== undefined && a.devs[x.i].lid === over ? ' over' : '')} data-ov={x.i} data-lid={x.i === undefined ? undefined : a.devs[x.i].lid} style={{ ['--n' as string]: x.n }}>
                        {x.i !== undefined && <MarkedFace d={a.devs[x.i]} sub="" dead={dead.has(x.i)} mark={marks[x.i] ?? null} />}
                      </span>
                    ))}</span>
                    <span className="ov-s" aria-hidden="true">{g.lines.flat().map(x => <span key={x.key} style={{ ['--n' as string]: x.n }}>{x.txt}</span>)}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
        {tight && <p className="dr-cap">{'Ряд ' + (curRow + 1) + (groups[curRow]?.spare === rl ? ' · свободен' : '')}</p>}
        <div className={'rail-wrap' + (tight ? ' zoom' : '')} ref={wrapRef}>
          <div className={'rail' + (dim ? ' dim' : lit ? ' lit' : '') + (drag ? ' dragging' : '') + (cover ? ' lid' : '')} ref={mini ? fitRef : undefined} data-zoom="" data-rc={cols} style={{ ['--rc' as string]: cols, ['--z' as string]: zoom }} onPointerDown={onDown} onPointerMove={onMoveP} onPointerUp={onUp} onPointerCancel={endGrab} onClickCapture={e => { if (swallow.current) { e.stopPropagation(); e.preventDefault(); swallow.current = false; } }} onContextMenu={e => { if (grab.current) e.preventDefault(); }}>
            {(tight ? [[{ g: groups[curRow], gi: curRow }]] : boxOf(groups)).map((part, bi, all) => (
              <div className="encl" key={bi} ref={mini || bi ? undefined : zoomRef}>
                {part.map(({ g, gi }) => (
                  <Fragment key={gi}>
                    {split && groups.length > 1 && <p className="dr-cap">Ряд {gi + 1}{!g.lines.length ? ' · свободен, ' + g.spare + ' мод.' : (g.spare ? ' · ещё ' + g.spare + ' мод. свободно' : '')}</p>}
                    {g.lines.map((row, ri) => (
                      <div className="dr" key={ri}>
                        <div className="cut">
                          <div className="mods">
                            {row.map(x => x.node)}
                            {!mini && !cover && combRuns(a.devs, row.flatMap(x => (x.i === undefined ? [] : [x.i]))).map(run => {
                              const at = row.findIndex(x => x.i === run[0]);
                              const o = row.slice(0, at).reduce((m, x) => m + x.n, 0);
                              const w = run.reduce((m, j) => m + a.devs[j].mod, 0);
                              return <span key={'c' + run[0]} className="comb" aria-hidden="true" style={{ ['--o' as string]: o, ['--n' as string]: w }} />;
                            })}
                          </div>
                        </div>
                        {!mini && !cover && row.some(x => x.i !== undefined) && <div className="wire-row"><WireRow cells={row.map(x => ({ n: x.n, cores: x.wires ?? [], rel: (dim || lit) && x.i !== undefined && rel.has(x.i), dead: x.i !== undefined && dead.has(x.i) }))} /></div>}
                        {(mini || row.some(x => x.i !== undefined)) && <div className="strip" aria-hidden="true">{row.map(x => <span key={x.key} className={'lb' + x.lb} style={{ ['--n' as string]: x.n }}>{x.txt}{!mini && x.load !== undefined && <i className={'ld' + (x.load > 90 ? ' warn' : '')} style={{ width: Math.min(100, x.load) + '%' }} />}{!mini && x.load !== undefined && <small>{x.load}%</small>}</span>)}</div>}
                      </div>
                    ))}
                  </Fragment>
                ))}
                {!tight && bi === all.length - 1 && buses.length > 0 && <BusRow buses={buses} />}
              </div>
            ))}
          </div>
        </div>
        {tight && buses.length > 0 && <div className="encl bus-box"><BusRow buses={buses} /></div>}
        {mode === 'kz' && fault && <FaultBox a={a} lines={fLines} f={fault} onLid={id => replay({ lid: id, at: null })} onKind={k => replay({ kind: k })} onAt={m => { setKz({ ...kz, lid: kzLid, at: m }); setPhase(9); }} onRepeat={() => replay({ lid: kzLid })} />}
        {ask && (
          <div className="pp-ask" ref={askRef} role="alertdialog" aria-labelledby="pp-ask-t" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setAsk(null); } }}>
            <p id="pp-ask-t">{(ask.zone === undefined ? 'Переставить «' + ask.name + '»?' : 'Перенести «' + ask.name + '» в помещение «' + (ask.zone || NO_ZONE) + '»?') + (ask.uzo ? ' Группа встанет под УЗО этого помещения.' : '') + (ask.grows ? ' ' + ask.grows : '')}</p>
            <div className="pp-ask-b">
              <Button size="sm" variant="primary" onClick={() => { onMove?.(ask.id, ask.to, ask.zone); setAsk(null); }}>{ask.zone === undefined ? 'Переставить' : 'Перенести'}</Button>
              <Button size="sm" variant="quiet" onClick={() => setAsk(null)}>Отмена</Button>
            </div>
          </div>
        )}
      </div>
      {ghost && dragDev && (
        <div className={'pp-ghost' + (verdict && !verdict.ok ? ' is-no' : '')} aria-hidden="true" style={{ left: ghost.x, top: ghost.y }}>
          <b>{dragDev.label}</b>
          <span>{nameOf[groupNo(idx.get(drag as string) ?? 0)]}</span>
          {verdict && <em>{verdict.t}</em>}
        </div>
      )}
      {peek && peekDev && (peekRow >= 0
        ? <RowPeek x={a.rows[peekRow]} no={peekRow + 1} top={peek.top} left={peek.left} since={[]} notes={a.rows[peekRow].l.notes ?? []} />
        : <DevPeek a={a} d={peekDev} top={peek.top} left={peek.left} />)}
      {!mini && (
      <>
        {aside}
        <div className="pp-foot">
          <span className="pp-help">Обозначения<Tip label="Обозначения и как пользоваться щитком">
            <span className="legend">
              <span><i className="dev-in" />Ввод</span>
              {(['light', 'socket', 'power'] as const).filter(t => a.rows.some(x => x.l.type === t && x.r.In)).map(t => <span key={t}><i className="lg-ty" data-t={t} />{t === 'light' ? 'Свет' : (t === 'socket' ? 'Розетки' : 'Силовая')}</span>)}
              {kinds.has('uzo') && <span><i className="dev-uzo" />УЗО</span>}
              {kinds.has('vr') && <span><i className="dev-vr" />Реле напряжения</span>}
              {kinds.has('spd') && <span><i className="dev-spd" />УЗИП</span>}
              {a.devs.some(d => d.arc) && <span><i className="lg-arc" />УЗДП</span>}
              <span><i className="dev-free" />Резерв</span>
              {!cover && <span><i className="lg-comb" />Гребёнка</span>}
              {buses.length > 0 && <span><i className="lg-n" />Шина N</span>}
              {buses.length > 0 && <span><i className="lg-pe" />Шина PE</span>}
            </span>
            Нажмите на автомат, чтобы открыть группу, или на УЗО и вводной, чтобы увидеть, что они питают. Порядок групп меняется перетаскиванием (на телефоне удерживайте модуль), клавишами Alt и стрелка или в меню «Ещё: список, отводы, порядок» карточки группы. Автомат, перенесённый под другое УЗО, переходит в его помещение после подтверждения. «Что отключится» показывает, какие группы останутся без питания. «КЗ в группе» показывает, какие аппараты отключит короткое замыкание в выбранном месте линии и есть ли селективность с вводным. Без крышки видны гребёнки, провода групп с цветом фазы по ГОСТ 33542-2015 и шины N и PE: при наведении на аппарат подсвечиваются его провода и отверстия шин. С крышкой щиток выглядит так, как его увидит заказчик.
          </Tip></span>
          <Button size="sm" className="pp-cover" onClick={() => setCover(!cover)}>{cover ? 'Снять крышку' : 'Поставить крышку'}</Button>
        </div>
        <details className="bd-fold" open={listOpen} onToggle={e => setListOpen(e.currentTarget.open)}>
        <summary>{'Состав щитка: ' + a.devs.length + ' ' + plural(a.devs.length, ['аппарат', 'аппарата', 'аппаратов'])}</summary>
        <ul className="bd-list" aria-label="Состав щитка">
          {a.devs.map((d, i) => {
            const row = d.lid ? a.rows.find(y => y.l.id === d.lid) : undefined;
            const g = d.lid ? groupNo(a.rows.findIndex(y => y.l.id === d.lid)) : '';
            const load = d.kind === 'in' ? (a.inIn ? a.Itot / a.inIn * 100 : 0) : (row && row.r.In ? row.r.I / row.r.In * 100 : null);
            const cl = load === null ? '' : (load > 100 ? 'bad' : (load > 80 ? 'warn' : ''));
            const u = d.kind === 'uzo' ? a.uzos.find(z => z.zone === d.zone) : undefined;
            const extra = d.kind === 'spd' || d.kind === 'vr' || d.kind === 'prio';
            const name = d.kind === 'in' ? 'Вводной автомат' : (d.kind === 'uzo' ? 'УЗО: ' + d.zone : (prioContactor(d) ? 'Контактор ' + screenNo(d.sub) : (vrContactor(d) ? 'Контактор ввода' : (extra ? EXTRA[d.kind][1] : nameOf[g]))));
            const kind = deviceKind(d, c, row ? rcdTag(row.r.rcdT) : '', u ? uzoTag(u) : '');
            const body = (
              <>
                <span className={'bd-no k-' + d.kind}>{d.kind === 'in' ? 'Ввод' : (d.kind === 'uzo' ? 'УЗО' : (extra ? (d.kind === 'spd' ? 'FV' : (prioContactor(d) || vrContactor(d) ? 'KM' : 'KV')) : g))}</span>
                <span className="bd-main">
                  <span className="bd-name">{name}</span>
                  <span className="bd-sub">{kind}{row && row.r.S ? ', ' + fs(row.r.S) + ' мм²' : ''}{u ? ' · ' + u.groups.map(k => groupNo(k)).join(', ') : ''}</span>
                </span>
                <b className="bd-lbl">{d.label}</b>
                {load !== null && (
                  <span className="bd-load">
                    <span className="gl-bar" role="img" aria-label={'Загрузка ' + Math.round(load) + ' %'}><i className={cl} style={{ width: Math.min(100, load) + '%' }} /></span>
                    <small>{d.kind === 'in' ? fmt(a.Itot, 0) : fmt((row as NonNullable<typeof row>).r.I, 1)} / {d.kind === 'in' ? a.inIn : (row as NonNullable<typeof row>).r.In} А</small>
                  </span>
                )}
              </>
            );
            return (
              <li key={d.kind + i} className={'bd-r' + (d.kind === 'mcb' && d.zone ? ' sub' : '') + (d.lid && d.lid === sel ? ' sel' : '') + (d.lid && d.lid === hot ? ' hot' : '')}>
                {d.lid && onPick ? <button type="button" className="bd-b" aria-current={d.lid === sel ? 'true' : undefined} onMouseEnter={() => onHot(d.lid as string)} onMouseLeave={() => onHot(null)} onClick={() => onPick(d.lid as string)}>{body}</button> : <div className="bd-b">{body}</div>}
              </li>
            );
          })}
        </ul>
        </details>
      </>
      )}
    </section>
  );
});
