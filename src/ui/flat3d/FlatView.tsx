import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Groups } from './groups';
import type { Line } from '../../core/types';
import type { ItemKind, PlanLevel, SitePlan } from '../../core/planpoints';
import type { Flat3, Item3, Mark3, V2, V3 } from '../../core/flat3d';
import type { Body } from '../../core/furnish';
import type { DayTime } from '../../core/flatlight';
import type { Dressing, Steps } from '../../core/flatedit';
import type { View } from './painter';
import { PLAN_ITEMS } from '../../core/planpoints';
import { flatFor } from '../../core/flat3d';
import { alone, dressOf, meshOf } from '../../core/flatmesh';
import { bakeLight } from '../../core/flatlight';
import { CLASH_TEXT, WARES, clashOf, cornersOf, furnishFlat, placeNew, snapItem, toPlan } from '../../core/furnish';
import { NO_STEPS, dressingOf, remember, stepBack, stepOn, wear, withBody, withItems, withSkin } from '../../core/flatedit';
import { nid } from '../../core/ids';
import { NB, fmt } from '../../core/format';
import { Seg } from '../common';
import { Button, IconButton } from '../kit';
import { IconClose, IconSun } from '../Icons';
import { Pop } from '../Popover';
import { mediaMatches } from '../media';
import { MARK_NAME } from '../floorplan/PlanArt';
import { FurnishPanel } from './FurnishPanel';
import { FlatScene, stepOf } from './scene';
import type { Spot, Step, Tool3 } from './scene';
import '../../styles/linecards.css';
import '../../styles/flat3d.css';

export interface FlatBadge {
  sign: string;
  act: string;
  text: string;
  hot?: true;
}

interface Shared {
  plan: SitePlan;
  i: number;
  lines: Line[];
  groups: Groups;
  sel: string;
  onSel: (id: string) => void;
}

const TAG_W = 34;
const TAG_H = 20;
const ROOM_H = 44;

export const markText = (m: Mark3): string => m.k === 'panel' ? 'Щиток' : m.k === 'box' ? 'Распределительная коробка' : (m.t ?? MARK_NAME[m.k]) + (m.n > 1 ? ' ×' + m.n : '');

export const highText = (m: Mark3, h: number): string => m.h >= h - 0.001 ? 'на потолке' : fmt(m.h * 100, 0) + NB + 'см от пола';

const VIEWS: [View, string][] = [['top', 'Сверху'], ['doll', 'Макет'], ['walk', 'Прогулка']];
const DAY: [DayTime, string][] = [['morning', 'Утро'], ['day', 'День'], ['evening', 'Вечер']];
const FULL = <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />;
const BACK = <path d="M4 9h11a5 5 0 0 1 0 10h-4M8 5 4 9l4 4" />;
const AGAIN = <path d="M20 9H9a5 5 0 0 0 0 10h4M16 5l4 4-4 4" />;

const Icon = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;

type State = 'load' | 'ok' | 'net' | 'old';

const roomName = (f: Flat3, i: number): string => f.rooms[i]?.name || 'Без названия';

const STEP_ICON: Record<Step, ReactNode> = {
  fwd: <path d="M12 20V5M5 11l7-7 7 7" />,
  back: <path d="M12 4v15M5 13l7 7 7-7" />,
  left: <path d="M20 12H5M11 5l-7 7 7 7" />,
  right: <path d="M4 12h15M13 5l7 7-7 7" />,
  turnL: <path d="M20 17A8.5 8.5 0 0 0 4.6 12M3 6.5l1.4 5.6 5.4-1.8" />,
  turnR: <path d="M4 17a8.5 8.5 0 0 1 15.4-5M21 6.5l-1.4 5.6-5.4-1.8" />,
  up: <path d="m6 15 6-6 6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  in: <path d="M12 5v14M5 12h14" />,
  out: <path d="M5 12h14" />
};

const WALK: [Step, string][] = [['turnL', 'Повернуться влево'], ['fwd', 'Вперёд'], ['turnR', 'Повернуться вправо'], ['left', 'Шаг влево'], ['back', 'Назад'], ['right', 'Шаг вправо']];
const OVER: [Step, string][] = [['turnL', 'Повернуть влево'], ['turnR', 'Повернуть вправо'], ['in', 'Приблизить'], ['out', 'Отдалить']];

const put = (el: HTMLElement, s: Spot, on: boolean): void => {
  el.style.visibility = on ? 'visible' : 'hidden';
  if (on) el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px)`;
};

function lightDress(flat: Flat3, items: Item3[]) {
  const goods = dressOf(items);
  bakeLight(flat, goods);
  return goods;
}

export function FlatView({ plan, i, lines, groups, sel, onSel, act, bare = false, badges, spare, onLevel }: Shared & {
  badges?: Map<string, FlatBadge>;
  act?: { label: string; run: (id: string) => void };
  bare?: boolean;
  spare?: ReactNode;
  onLevel?: (v: Partial<PlanLevel>) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPolylineElement>(null);
  const foot = useRef<SVGPolygonElement>(null);
  const said = useRef<HTMLDivElement>(null);
  const scene = useRef<FlatScene | null>(null);
  const lv = plan.levels[i];
  const [inside, setInside] = useState(false);
  const [over, setOver] = useState<'top' | 'doll'>('doll');
  const [room, setRoom] = useState(-1);
  const [through, setThrough] = useState(false);
  const [cable, setCable] = useState(!lv.items?.length);
  const [time, setTime] = useState<DayTime>('day');
  const [group, setGroup] = useState('');
  const [state, setState] = useState<State>('load');
  const [built, setBuilt] = useState(false);
  const [round, setRound] = useState(0);
  const [used, setUsed] = useState<Record<string, true>>({});
  const [tool, setTool] = useState<Tool3>('look');
  const [picked, setPicked] = useState('');
  const [zone, setZone] = useState(-1);
  const [note, setNote] = useState('');
  const [steps, setSteps] = useState<Steps & { lv: string }>({ ...NO_STEPS, lv: lv.id });
  const [rule, setRule] = useState<V3[]>([]);
  const [full, setFull] = useState(false);
  const flat = useMemo(() => flatFor(plan, i, lines), [plan, i, lines]);
  const ids = useMemo(() => lines.map(l => l.id), [lines]);
  const frame = flat?.walls;
  const on = flat?.marks.find(m => m.id === sel);
  const item = tool === 'edit' ? flat?.items.find(q => q.id === picked) : undefined;
  const drawn = new Set([...(flat?.marks.map(m => m.line) ?? []), ...(flat?.cables.map(c => c.line) ?? [])]);
  const lit = drawn.has(group) ? group : '';
  const history = steps.lv === lv.id ? steps : { ...NO_STEPS, lv: lv.id };

  const save = (d: Dressing) => {
    setSteps({ ...remember(history, dressingOf(lv)), lv: lv.id });
    onLevel?.(wear(lv, d));
  };
  const leap = (to: ReturnType<typeof stepBack>, text: string) => {
    if (!to) return;
    setSteps({ ...to.steps, lv: lv.id });
    onLevel?.(wear(lv, to.to));
    setNote(text);
  };
  const others = (id: string): Item3[] => flat?.items.filter(q => q.id !== id) ?? [];
  const settle = (id: string, b: Body, free = false): boolean => {
    if (!flat) return false;
    const next = free ? b : snapItem(flat, b, others(id));
    const bad = clashOf(flat, next, others(id));
    setNote(bad ? CLASH_TEXT[bad] : '');
    if (bad) return false;
    save(withBody(dressingOf(lv), flat, id, next));
    return true;
  };
  const drag = (id: string, at: V2, end: boolean, free = false) => {
    const own = flat?.items.find(q => q.id === id);
    const sc = scene.current;
    if (!flat || !own || !sc) return;
    if (end) {
      sc.hold3(null);
      held.current = null;
      setPicked(id);
      const ok = settle(id, { ...own, at }, free);
      if (!ok) sc.setDress(flat, lightDress(flat, flat.items));
      return;
    }
    const next = snapItem(flat, { ...own, at }, others(id));
    if (!held.current) {
      setPicked(id);
      sc.setDress(flat, lightDress(flat, others(id)));
      sc.hold3(alone(own));
    }
    held.current = next;
    sc.place3(next);
    foot.current?.setAttribute('data-bad', String(!!clashOf(flat, next, others(id))));
  };
  const held = useRef<Body | null>(null);

  const now = useRef({ flat, on, onSel, item, rule, drag, badges });
  useEffect(() => { now.current = { flat, on, onSel, item, rule, drag, badges }; });

  useEffect(() => {
    const el = stage.current;
    const canvas = cv.current;
    const first = now.current.flat;
    if (!el || !canvas || !first) return;
    const place = () => {
      const f = now.current.flat;
      if (!f) return;
      const taken: [number, number, number, number][] = [];
      const free = (s: Spot, w: number, h: number): boolean => {
        if (taken.some(([x, y, tw, th]) => Math.abs(x - s.x) < (w + tw) / 2 && Math.abs(y - s.y) < (h + th) / 2)) return false;
        taken.push([s.x, s.y, w, h]);
        return true;
      };
      const mark = now.current.on;
      const spot = mark && sc.spotOf(mark);
      if (ring.current && spot) put(ring.current, spot, spot.on);
      for (const q of names.current?.children ?? []) {
        const s = sc.roomSpot(Number((q as HTMLElement).dataset.i));
        put(q as HTMLElement, s, s.on && free(s, (q as HTMLElement).offsetWidth + 4, ROOM_H));
      }
      for (const q of tags.current?.children ?? []) {
        const m = f.marks[Number((q as HTMLElement).dataset.i)];
        if (!m) continue;
        const s = (sc.inside || now.current.badges) && !sc.flying ? sc.spotOf(m, sc.inside) : { x: 0, y: 0, on: false };
        put(q as HTMLElement, s, s.on && free(s, TAG_W, TAG_H));
      }
      const dots = now.current.rule.map(p => sc.pointSpot(p));
      const seen = dots.length > 0 && dots.every(d => d.on);
      line.current?.setAttribute('points', seen ? dots.map(d => d.x.toFixed(1) + ',' + d.y.toFixed(1)).join(' ') : '');
      if (said.current && dots.length === 2) put(said.current, { x: (dots[0].x + dots[1].x) / 2, y: (dots[0].y + dots[1].y) / 2, on: true }, seen);
      const own = held.current ?? now.current.item;
      const base = own ? cornersOf(own, 0.03).map(([x, z]) => sc.pointSpot([x, 0.01, z])) : [];
      foot.current?.setAttribute('points', base.every(d => d.on) ? base.map(d => d.x.toFixed(1) + ',' + d.y.toFixed(1)).join(' ') : '');
    };
    const sc = new FlatScene(canvas, first, {
      onMark: m => now.current.onSel(m?.id ?? ''),
      onRoom: (r, walk) => { setInside(walk); setRoom(r); if (r >= 0) setZone(r); },
      onFrame: place,
      onItem: (id, r) => { setPicked(id); setNote(''); if (r >= 0) setZone(r); },
      onDrag: (id, at, end, loose) => now.current.drag(id, at, end, loose),
      onRuler: p => setRule(was => (was.length === 1 ? [...was, p] : [p]))
    }, () => mediaMatches('(prefers-reduced-motion: reduce)'));
    scene.current = sc;
    let gone = false;
    const start = () => {
      import('./painter').then(({ colorsOf, makePainter }) => {
        if (gone) return;
        const p = makePainter(canvas, colorsOf(el));
        sc.setPainter(p);
        setState(p ? 'ok' : 'old');
      }).catch(() => { if (!gone) setState('net'); });
    };
    start();
    const measure = () => sc.resize(el.clientWidth, el.clientHeight);
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      e.preventDefault();
      sc.wheel(e);
    };
    const lost = (e: Event) => { e.preventDefault(); sc.setPainter(null); setState('load'); };
    const away = () => sc.letGo();
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', start);
    window.addEventListener('blur', away);
    return () => {
      gone = true;
      ro?.disconnect();
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', start);
      window.removeEventListener('blur', away);
      sc.stop();
      scene.current = null;
    };
  }, [round]);

  const shown = useRef<{ i: number; frame?: unknown }>({ i: -1 });
  useEffect(() => { shown.current = { i: -1 }; }, [round]);
  useEffect(() => {
    if (!flat) return;
    if (shown.current.frame === flat.walls) {
      scene.current?.setDress(flat, lightDress(flat, flat.items));
      return;
    }
    const wait = setTimeout(() => {
      const type = new Map(lines.map(l => [l.id, l.type]));
      const mesh = meshOf(flat, id => type.get(id) ?? 'main', id => ids.indexOf(id), !bare);
      bakeLight(flat, mesh);
      scene.current?.setFlat(flat, mesh, lightDress(flat, flat.items), shown.current.i !== i);
      shown.current = { i, frame: flat.walls };
      setBuilt(true);
    }, 0);
    return () => clearTimeout(wait);
  }, [flat, frame, lines, ids, bare, i, round]);
  useEffect(() => {
    scene.current?.setLook({ through, cable, time, active: lit ? ids.indexOf(lit) : -1 });
  }, [through, cable, time, lit, ids, round]);
  useEffect(() => { scene.current?.setTool(tool, picked); }, [tool, picked, round]);
  useEffect(() => { scene.current?.ask(); }, [sel, inside, over, picked, rule, tool, state, flat]);
  useEffect(() => {
    if (full) box.current?.showPopover?.();
    scene.current?.ask();
  }, [full]);

  if (!flat) return null;
  const walk = inside && room >= 0;
  const mode: View = walk ? 'walk' : over;
  const fail = state === 'old' || state === 'net';
  const hintKey = tool === 'look' ? mode : tool;
  const seenHint = () => { if (!used[hintKey]) setUsed({ ...used, [hintKey]: true }); };
  const enter = (r: number) => {
    onSel('');
    scene.current?.enter(r);
    stage.current?.focus({ preventScroll: true });
  };
  const start = flat.rooms.reduce((b, r, k) => (flat.marks.filter(m => m.room === k).length > flat.marks.filter(m => m.room === b).length ? k : r.area > flat.rooms[b].area && !flat.marks.length ? k : b), 0);
  const area = zone >= 0 && zone < flat.rooms.length ? zone : room >= 0 ? room : start;
  const here = item && item.room >= 0 ? item.room : area;
  const look = (v: View) => {
    if (v === 'walk') {
      enter(on && on.room >= 0 ? on.room : tool === 'edit' ? area : start);
      return;
    }
    setOver(v);
    scene.current?.setView(v);
  };
  const take = (t: Tool3) => {
    const next = tool === t ? 'look' : t;
    setTool(next);
    setPicked('');
    setRule([]);
    setNote('');
    onSel('');
    if (next === 'edit' && !full && (box.current?.clientHeight ?? 999) < 520) setFull(true);
  };
  const furnish = (all: boolean) => {
    const got = furnishFlat(flat, all ? undefined : area);
    if (!got.length) {
      setNote(all ? 'Для новой мебели нет места' : 'В эту комнату больше ничего не поставить так, чтобы остались проходы');
      return;
    }
    const was = dressingOf(lv);
    const room4 = PLAN_ITEMS - was.items.length;
    save(withItems(was, [...was.items, ...got.map(b => toPlan(flat, b))]));
    setPicked('');
    setCable(false);
    setNote(got.length > room4 ? 'На этаже может быть до ' + PLAN_ITEMS + ' предметов, лишние не поставлены' : 'Поставлено предметов: ' + got.length);
  };
  const add = (k: ItemKind) => {
    if (flat.items.length >= PLAN_ITEMS) {
      setNote('На этаже уже ' + PLAN_ITEMS + ' предметов, это предел');
      return;
    }
    const b = placeNew(flat, area, k);
    if (clashOf(flat, b, flat.items)) {
      setNote(WARES[k].name + ': в комнате нет свободного места');
      return;
    }
    const id = nid();
    save(withBody(dressingOf(lv), flat, id, b));
    setPicked(id);
    setNote('');
  };
  const drop = (id: string) => {
    const d = dressingOf(lv);
    save(withItems(d, d.items.filter(q => q.id !== id)));
    setPicked('');
    setNote('Предмет убран');
    stage.current?.focus({ preventScroll: true });
  };
  const keys = (e: KeyboardEvent, down: boolean) => {
    if (e.target !== e.currentTarget) return;
    if (down && tool === 'edit' && (e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (down && item && e.key === 'Delete') {
      e.preventDefault();
      drop(item.id);
      return;
    }
    const s = stepOf(e.code);
    if (!s || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (down) seenHint();
    scene.current?.hold(s, down, true);
  };
  const undo = () => leap(stepBack(history, dressingOf(lv)), 'Действие отменено');
  const redo = () => leap(stepOn(history, dressingOf(lv)), 'Действие возвращено');
  const pull = (e: PointerEvent) => { if (scene.current?.move(e.nativeEvent)) seenHint(); };
  const g = on && groups.get(on.line);
  const far = rule.length === 2 ? Math.hypot(rule[0][0] - rule[1][0], rule[0][1] - rule[1][1], rule[0][2] - rule[1][2]) : 0;
  const hint = tool === 'ruler' ? (rule.length === 1 ? 'Нажмите на вторую точку' : rule.length ? '' : 'Нажмите на две точки, чтобы измерить расстояние')
    : tool === 'edit' ? (used.edit || !flat.items.length ? '' : 'Тяните предмет. К стене он встанет сам')
    : used[mode] || on ? '' : walk ? 'Ведите по экрану, чтобы осмотреться. Нажмите на пол, чтобы подойти' : mode === 'top' ? 'Ведите по экрану, чтобы сдвинуть план. Нажмите на комнату, чтобы войти' : 'Ведите по экрану, чтобы повернуть. Нажмите на комнату, чтобы войти';

  return (
    <div className={'v3' + (full ? ' full' : '')} ref={box} popover={full ? 'manual' : undefined} data-tool={tool} onKeyDown={e => {
      if (e.key !== 'Escape' || !full) return;
      e.preventDefault();
      e.stopPropagation();
      setFull(false);
    }}>
      <div className="v3-bar">
        <Seg<View> name="v3-mode" label="Откуда смотреть" value={mode} items={VIEWS} onChange={look} />
        <select aria-label="Помещение" value={walk ? room : ''} onChange={e => enter(Number(e.target.value))}>
          {!walk && <option value="" disabled>Войти в комнату</option>}
          {flat.rooms.map((r, k) => <option key={r.id} value={k}>{roomName(flat, k)}</option>)}
        </select>
        <button type="button" className="chip" aria-pressed={cable} onClick={() => setCable(!cable)}>{bare ? 'Кабель' : 'Кабель и штробы'}</button>
        {onLevel && <button type="button" className="chip" aria-pressed={tool === 'edit'} onClick={() => take('edit')}>Мебель</button>}
        <button type="button" className="chip" aria-pressed={tool === 'ruler'} onClick={() => take('ruler')}>Линейка</button>
        <Pop label={'Свет и вид: ' + (DAY.find(d => d[0] === time)?.[1] ?? '')} className="chip" face={<><IconSun />{DAY.find(d => d[0] === time)?.[1]}</>}>
          <div className="v3-set">
            <Seg<DayTime> name="v3-time" label="Время суток" value={time} items={DAY} onChange={setTime} />
            <label className="v3-chk"><input type="checkbox" checked={through} onChange={e => setThrough(e.target.checked)} /><span>Сквозь стены</span></label>
            <label className="v3-f"><span>Выделить группу</span>
              <select aria-label="Какую группу выделить" value={lit} onChange={e => { setGroup(e.target.value); if (e.target.value) setCable(true); }}>
                <option value="">Все группы</option>
                {ids.filter(id => drawn.has(id)).map(id => <option key={id} value={id}>{groups.get(id)?.no} {groups.get(id)?.name}</option>)}
              </select>
            </label>
          </div>
        </Pop>
        <IconButton className="v3-full" label={full ? 'Выйти из полного экрана' : 'На весь экран'} aria-pressed={full} onClick={() => setFull(!full)}><Icon>{FULL}</Icon></IconButton>
      </div>
      <div className="v3-body">
        <div
          className="v3-stage"
          ref={stage}
          role="group"
          aria-label={walk ? 'Вы внутри: ' + roomName(flat, room) + '. Стрелки двигают и поворачивают' : mode === 'top' ? 'План сверху. Стрелки сдвигают, плюс и минус меняют масштаб' : 'Макет квартиры. Стрелки поворачивают, плюс и минус меняют масштаб'}
          aria-busy={!built || state === 'load'}
          data-mode={mode}
          data-time={time}
          tabIndex={fail ? -1 : 0}
          onKeyDown={e => keys(e, true)}
          onKeyUp={e => keys(e, false)}
          onBlur={() => scene.current?.letGo()}
        >
          <canvas
            key={round}
            ref={cv}
            aria-hidden="true"
            onPointerDown={e => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              scene.current?.down(e.nativeEvent);
            }}
            onPointerMove={pull}
            onPointerUp={e => { scene.current?.up(e.nativeEvent); }}
            onPointerCancel={e => { scene.current?.up(e.nativeEvent, true); }}
            onContextMenu={e => e.preventDefault()}
          />
          {fail ? (
            <div className="v3-fail" role="alert">
              <p>{state === 'net' ? '3D не загрузилось. Проверьте интернет и попробуйте ещё раз.' : 'Этот браузер не показывает 3D. Обновите его или откройте план на другом устройстве. Точки с высотами есть в списке.'}</p>
              {state === 'net' && <Button variant="primary" onClick={() => { setState('load'); setBuilt(false); setRound(round + 1); }}>Загрузить ещё раз</Button>}
              {spare}
            </div>
          ) : (
            <>
              {(!built || state === 'load') && <div className="v3-wait" role="status"><i aria-hidden="true" />Строим комнаты…</div>}
              <svg className="v3-draw" aria-hidden="true">
                <polygon ref={foot} />
                <polyline ref={line} />
              </svg>
              <div className="v3-over" ref={names}>
                {flat.rooms.map((r, k) => ({ r, k })).sort((a, b) => b.r.area - a.r.area).map(({ r, k }) => (
                  <button key={r.id} type="button" className="v3-room" data-i={k} tabIndex={walk ? -1 : undefined} onClick={() => { if (tool === 'edit') { setZone(k); setPicked(''); } else enter(k); }}><span><span className="vh">{tool === 'edit' ? 'Выбрать: ' : 'Войти: '}</span>{roomName(flat, k)}{' '}<small>{fmt(r.area, 1)}{NB}м²</small></span></button>
                ))}
              </div>
              <div className="v3-over" ref={tags} aria-hidden="true">
                {(cable || badges) && flat.marks.map((m, k) => {
                  const t = groups.get(m.line);
                  const b = badges?.get(m.id);
                  if (badges) return b ? <span key={m.id} className="v3-tag" data-i={k} data-t={t?.type} data-act={b.act} data-hot={b.hot}><b>{b.sign}{t?.no && ' ' + t.no}</b></span> : null;
                  return t && m.k !== 'box' && (!lit || lit === m.line) ? <span key={m.id} className="v3-tag" data-i={k} data-t={t.type}><b>{t.no.replace(/^.* /, '')}</b></span> : null;
                })}
              </div>
              <div className="v3-over" aria-hidden="true">
                {on && <div className="v3-ring" ref={ring}><i /></div>}
                {rule.length === 2 && <div className="v3-len" ref={said}><b>{fmt(far, 2)}{NB}м</b></div>}
              </div>
              <p className="v3-hint" role="status" hidden={!hint && !far}>{far ? <span className="vh">Расстояние {fmt(far, 2)} м</span> : hint}</p>
              <div className={'v3-pad ' + (walk ? 'walk' : 'over')} role="group" aria-label={walk ? 'Движение' : mode === 'top' ? 'Масштаб' : 'Поворот и масштаб'}>
                {(walk ? WALK : mode === 'top' ? OVER.slice(2) : OVER).map(([s, label]) => (
                  <button
                    key={s}
                    type="button"
                    aria-label={label}
                    data-tip={label}
                    onPointerDown={e => { if (e.button === 0) { e.currentTarget.setPointerCapture?.(e.pointerId); seenHint(); scene.current?.hold(s, true); } }}
                    onPointerUp={() => scene.current?.hold(s, false)}
                    onPointerCancel={() => scene.current?.hold(s, false)}
                    onContextMenu={e => e.preventDefault()}
                    onClick={e => { if (e.detail === 0) { seenHint(); scene.current?.nudge(s); } }}
                  >
                    <Icon>{STEP_ICON[s]}</Icon>
                  </button>
                ))}
              </div>
              {onLevel && built && !flat.items.length && tool === 'look' && !on && !cable && (
                <div className="v3-empty"><span>Комнаты пустые.</span><Button size="sm" variant="tonal" onClick={() => take('edit')}>Обставить</Button></div>
              )}
            </>
          )}
          {on && tool === 'look' && (
            <section className="v3-card" aria-label="Выбранная точка" aria-live="polite">
              <div>
                <b>{markText(on)}</b>
                <span>{[on.room >= 0 ? roomName(flat, on.room) : '', highText(on, on.room >= 0 ? flat.rooms[on.room].h : flat.h)].filter(Boolean).join(', ')}</span>
                {badges?.get(on.id) && <span>{badges.get(on.id)?.text}</span>}
                {g && <span>{g.no} {g.name}{g.dev && ', ' + g.dev}</span>}
              </div>
              <IconButton label="Закрыть карточку точки" onClick={() => onSel('')}><IconClose /></IconButton>
              {(!fail && on.room >= 0) || (act && on.k !== 'box') ? (
                <div className="v3-acts">
                  {!fail && on.room >= 0 && <Button size="sm" onClick={() => scene.current?.face(on.id)}>Подойти</Button>}
                  {act && on.k !== 'box' && <Button size="sm" variant="ghost" onClick={() => act.run(on.id)}>{act.label}</Button>}
                </div>
              ) : null}
            </section>
          )}
        </div>
        {tool === 'edit' && onLevel && !fail && (
          <FurnishPanel
            flat={flat}
            room={here}
            item={item}
            note={note}
            history={<>
              <IconButton label="Отменить" disabled={!history.past.length} onClick={undo}><Icon>{BACK}</Icon></IconButton>
              <IconButton label="Вернуть" disabled={!history.next.length} onClick={redo}><Icon>{AGAIN}</Icon></IconButton>
            </>}
            onRoom={k => { setZone(k); setPicked(''); }}
            onFloor={f => save(withSkin(dressingOf(lv), flat.rooms[here].id, { f }))}
            onWall={c => save(withSkin(dressingOf(lv), flat.rooms[here].id, { c }))}
            onAdd={add}
            onFill={furnish}
            onClear={() => { save(withItems(dressingOf(lv), [])); setPicked(''); setNote('Мебель убрана'); }}
            onSize={v => { if (item) settle(item.id, { ...item, ...v }); }}
            onTurn={() => { if (item) settle(item.id, { ...item, a: item.a + Math.PI / 2 }, true); }}
            onPush={s => scene.current?.carry(s)}
            onDrop={() => { if (item) drop(item.id); }}
            onPick={setPicked}
            onClose={() => take('edit')}
          />
        )}
      </div>
    </div>
  );
}

export function FlatList({ plan, i, lines, groups, sel, onSel }: Shared) {
  const flat = useMemo(() => flatFor(plan, i, lines), [plan, i, lines]);
  if (!flat) return null;
  const marks = flat.marks.filter(m => m.k !== 'box');
  const rooms = [...flat.rooms.map((r, k) => ({ id: r.id, k, name: roomName(flat, k) })), { id: 'out', k: -1, name: 'Вне комнат' }];
  return (
    <section className="v3-list" aria-label="Точки по комнатам">
      <h3>Точки <span className="sec-n">{marks.length}</span></h3>
      {!marks.length && <p>Точек на плане ещё нет.</p>}
      {rooms.map(r => {
        const own = marks.filter(m => m.room === r.k);
        return own.length > 0 && (
          <details key={r.id} open={own.some(m => m.id === sel) || undefined}>
            <summary>{r.name} <span className="sec-n">{own.length}</span></summary>
            <ul>
              {own.map(m => {
                const t = groups.get(m.line);
                return (
                  <li key={m.id}>
                    <button type="button" aria-pressed={m.id === sel} onClick={() => onSel(m.id === sel ? '' : m.id)}>
                      <span className="no" data-t={t?.type}>{t?.no.replace(/^.* /, '') ?? ''}</span>
                      <span>{markText(m)}</span>
                      <small>{highText(m, flat.h)}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </section>
  );
}
