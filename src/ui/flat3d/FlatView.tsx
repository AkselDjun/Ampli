import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Groups } from './groups';
import type { Line } from '../../core/types';
import type { SitePlan } from '../../core/planpoints';
import type { Flat3, Mark3 } from '../../core/flat3d';
import { flatOf } from '../../core/flat3d';
import { meshOf } from '../../core/flatmesh';
import { NB, fmt } from '../../core/format';
import { Seg } from '../common';
import { Button, IconButton } from '../kit';
import { IconClose } from '../Icons';
import { mediaMatches } from '../media';
import { MARK_NAME } from '../floorplan/PlanArt';
import { FlatScene, stepOf } from './scene';
import type { Spot, Step } from './scene';
import { colorsOf, makePainter } from './painter';
import '../../styles/flat3d.css';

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
const ROOM_H = 34;

export const markText = (m: Mark3): string => m.k === 'panel' ? 'Щиток' : m.k === 'box' ? 'Распределительная коробка' : (m.t ?? MARK_NAME[m.k]) + (m.n > 1 ? ' ×' + m.n : '');

export const highText = (m: Mark3, h: number): string => m.h >= h - 0.001 ? 'на потолке' : fmt(m.h * 100, 0) + NB + 'см от пола';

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

export function FlatView({ plan, i, lines, groups, sel, onSel, act, bare = false, spare }: Shared & {
  act?: { label: string; run: (id: string) => void };
  bare?: boolean;
  spare?: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const scene = useRef<FlatScene | null>(null);
  const [inside, setInside] = useState(false);
  const [room, setRoom] = useState(-1);
  const [through, setThrough] = useState(false);
  const [cable, setCable] = useState(true);
  const [group, setGroup] = useState('');
  const [fail, setFail] = useState(false);
  const [used, setUsed] = useState({ over: false, walk: false });
  const flat = useMemo(() => flatOf(plan, i, lines), [plan, i, lines]);
  const ids = useMemo(() => lines.map(l => l.id), [lines]);
  const mesh = useMemo(() => {
    const type = new Map(lines.map(l => [l.id, l.type]));
    return flat && meshOf(flat, id => type.get(id) ?? 'main', id => ids.indexOf(id), !bare);
  }, [flat, lines, ids, bare]);
  const on = flat?.marks.find(m => m.id === sel);
  const drawn = new Set([...(flat?.marks.map(m => m.line) ?? []), ...(flat?.cables.map(c => c.line) ?? [])]);
  const lit = drawn.has(group) ? group : '';

  const now = useRef({ flat, on, onSel });
  useEffect(() => { now.current = { flat, on, onSel }; });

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
        const s = sc.inside && !sc.flying ? sc.spotOf(m, true) : { x: 0, y: 0, on: false };
        put(q as HTMLElement, s, s.on && free(s, TAG_W, TAG_H));
      }
    };
    const sc = new FlatScene(canvas, first, {
      onMark: m => now.current.onSel(m?.id ?? ''),
      onRoom: (r, walk) => { setInside(walk); setRoom(r); },
      onFrame: place
    }, () => mediaMatches('(prefers-reduced-motion: reduce)'));
    scene.current = sc;
    const start = () => {
      const p = makePainter(canvas, colorsOf(el));
      sc.setPainter(p);
      setFail(!p);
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
    const lost = (e: Event) => { e.preventDefault(); sc.setPainter(null); };
    const away = () => sc.letGo();
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', start);
    window.addEventListener('blur', away);
    return () => {
      ro?.disconnect();
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', start);
      window.removeEventListener('blur', away);
      sc.stop();
      scene.current = null;
    };
  }, []);

  const level = useRef(-1);
  useEffect(() => {
    if (!flat || !mesh) return;
    scene.current?.setFlat(flat, mesh, level.current !== i);
    level.current = i;
  }, [flat, mesh, i]);
  useEffect(() => {
    scene.current?.setLook({ through, cable, active: lit ? ids.indexOf(lit) : -1 });
  }, [through, cable, lit, ids]);
  useEffect(() => { scene.current?.ask(); }, [sel, inside]);

  if (!flat) return null;
  const walk = inside && room >= 0;
  const mode = walk ? 'walk' : 'over';
  const seenHint = () => { if (!used[mode]) setUsed({ ...used, [mode]: true }); };
  const enter = (r: number) => {
    onSel('');
    scene.current?.enter(r);
    stage.current?.focus({ preventScroll: true });
  };
  const keys = (e: KeyboardEvent, down: boolean) => {
    const s = stepOf(e.code);
    if (!s || e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (down) seenHint();
    scene.current?.hold(s, down);
  };
  const drag = (e: PointerEvent) => { if (scene.current?.move(e.nativeEvent)) seenHint(); };
  const g = on && groups.get(on.line);
  const start = flat.rooms.reduce((b, r, k) => (flat.marks.filter(m => m.room === k).length > flat.marks.filter(m => m.room === b).length ? k : r.area > flat.rooms[b].area && !flat.marks.length ? k : b), 0);

  return (
    <div className="v3">
      <div className="v3-bar">
        <Seg<'over' | 'walk'> name="v3-mode" label="Откуда смотреть" value={mode} items={[['over', 'Сверху'], ['walk', 'Внутри']]} onChange={m => { if (m === 'walk') enter(on && on.room >= 0 ? on.room : start); else scene.current?.leave(); }} />
        <select aria-label="Помещение" value={walk ? room : ''} onChange={e => enter(Number(e.target.value))}>
          {!walk && <option value="" disabled>Войти в комнату</option>}
          {flat.rooms.map((r, k) => <option key={r.id} value={k}>{roomName(flat, k)}</option>)}
        </select>
        <select aria-label="Какую группу выделить" value={lit} onChange={e => setGroup(e.target.value)}>
          <option value="">Все группы</option>
          {ids.filter(id => drawn.has(id)).map(id => <option key={id} value={id}>{groups.get(id)?.no} {groups.get(id)?.name}</option>)}
        </select>
        <button type="button" className="chip" aria-pressed={through} onClick={() => setThrough(!through)}>Сквозь стены</button>
        <button type="button" className="chip" aria-pressed={cable} onClick={() => setCable(!cable)}>{bare ? 'Кабель' : 'Кабель и штробы'}</button>
      </div>
      <div
        className="v3-stage"
        ref={stage}
        role="group"
        aria-label={walk ? 'Вы внутри: ' + roomName(flat, room) + '. Стрелки двигают и поворачивают' : 'Квартира сверху. Стрелки поворачивают, плюс и минус меняют масштаб'}
        data-mode={mode}
        tabIndex={fail ? -1 : 0}
        onKeyDown={e => keys(e, true)}
        onKeyUp={e => keys(e, false)}
        onBlur={() => scene.current?.letGo()}
      >
        <canvas
          ref={cv}
          aria-hidden="true"
          onPointerDown={e => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            scene.current?.down(e.nativeEvent);
          }}
          onPointerMove={drag}
          onPointerUp={e => { scene.current?.up(e.nativeEvent); }}
          onPointerCancel={e => { scene.current?.up(e.nativeEvent, true); }}
          onContextMenu={e => e.preventDefault()}
        />
        {fail ? (
          <div className="v3-fail">
            <p>Этот браузер не показывает 3D. Обновите его или откройте план на другом устройстве. Точки с высотами есть в списке.</p>
            {spare}
          </div>
        ) : (
          <>
            <div className="v3-over" ref={names}>
              {flat.rooms.map((r, k) => ({ r, k })).sort((a, b) => b.r.area - a.r.area).map(({ r, k }) => (
                <button key={r.id} type="button" className="v3-room" data-i={k} aria-label={'Войти: ' + roomName(flat, k)} onClick={() => enter(k)}><span>{roomName(flat, k)}</span></button>
              ))}
            </div>
            <div className="v3-over" ref={tags} aria-hidden="true">
              {flat.marks.map((m, k) => {
                const t = groups.get(m.line);
                return t && m.k !== 'box' && (!lit || lit === m.line) ? <span key={m.id} className="v3-tag" data-i={k} data-t={t.type}><b>{t.no.replace(/^.* /, '')}</b></span> : null;
              })}
            </div>
            <div className="v3-over" aria-hidden="true">{on && <div className="v3-ring" ref={ring}><i /></div>}</div>
            {!used[mode] && !on && <p className="v3-hint">{walk ? 'Ведите по экрану, чтобы осмотреться. Нажмите на пол, чтобы подойти' : 'Нажмите на комнату, чтобы войти'}</p>}
            <div className={'v3-pad ' + mode} role="group" aria-label={walk ? 'Движение' : 'Поворот и масштаб'}>
              {(walk ? WALK : OVER).map(([s, label]) => (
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
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{STEP_ICON[s]}</svg>
                </button>
              ))}
            </div>
          </>
        )}
        {on && (
          <section className="v3-card" aria-label="Выбранная точка" aria-live="polite">
            <div>
              <b>{markText(on)}</b>
              <span>{[on.room >= 0 ? roomName(flat, on.room) : '', highText(on, flat.h)].filter(Boolean).join(', ')}</span>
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
    </div>
  );
}

export function FlatList({ plan, i, lines, groups, sel, onSel }: Shared) {
  const flat = useMemo(() => flatOf(plan, i, lines), [plan, i, lines]);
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
