import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Line } from '../../core/types';
import type { PlanGap } from '../../core/planpoints';
import type { Target } from '../../core/planedit';
import type { RoomView, WallMark, WallView } from '../../core/wallview';
import { isBare, wallName } from '../../core/wallview';
import { NB, fmt } from '../../core/format';
import { Glyph } from './PlanArt';
import { RoomMini, WallArt, WallTable, cm, cutTexts, markName, wallFrame } from './WallArt';

const targetOf = (m: WallMark): Target => m.k === 'panel' ? { k: 'panel', board: m.line } : { k: 'pt', id: m.id };

export const markOf = (t: Target | null): string | undefined => t?.k === 'pt' ? t.id : t?.k === 'panel' ? 'panel:' + t.board : undefined;

export function WallBar({ rooms, room, wall, onRoom, onWall }: { rooms: RoomView[]; room?: RoomView; wall?: WallView; onRoom: (id: string) => void; onWall: (no: number) => void }) {
  if (!room) return null;
  return (
    <div className="fp-tools wd-bar">
      <select aria-label="Помещение" value={room.id} onChange={e => onRoom(e.target.value)}>
        {rooms.map(r => <option key={r.id} value={r.id}>{r.name || 'Без названия'}</option>)}
      </select>
      <div className="wd-walls" role="group" aria-label="Стена">
        {room.walls.map(w => (
          <button key={w.no} type="button" className="chip" aria-pressed={w.no === wall?.no} aria-label={'Стена ' + w.no + ', ' + wallName(w) + (isBare(w) ? ', точек нет' : '')} data-bare={isBare(w) || undefined} onClick={() => onWall(w.no)}>
            Стена {w.no}
          </button>
        ))}
      </div>
    </div>
  );
}

export function WallDraw({ v, title, lines, nos, sel, onSel }: { v: WallView; title: string; lines: Line[]; nos: Map<string, string>; sel: Target | null; onSel: (t: Target) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number]>([800, 460]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => { if (el.clientWidth && el.clientHeight) setSize([el.clientWidth, el.clientHeight]); };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const f = wallFrame(v, size[0], size[1], true);
  const on = markOf(sel);
  const typeOf = (id: string) => lines.find(l => l.id === id)?.type;
  return (
    <div className="pl-stage wd-stage" ref={box} role="group" aria-label={title} tabIndex={f.w > size[0] || f.h > size[1] ? 0 : undefined}>
      <div className="wd-sheet" style={{ width: f.w, height: f.h } as CSSProperties}>
        <WallArt v={v} f={f} on={on} typeOf={typeOf} />
        {v.marks.map(m => {
          const style = { left: f.x(m.x), top: f.y(m.h) } as CSSProperties;
          const no = m.k === 'panel' && !m.line ? '' : nos.get(m.line) ?? '';
          const body = (
            <>
              <span className="pl-mk-b"><Glyph k={m.k} />{m.n > 1 && <span className="pl-mk-n" data-n={m.n} />}</span>
              {no && <span className="pl-mk-no">{no.replace(/^.* /, '')}</span>}
            </>
          );
          return m.k === 'box'
            ? <span key={m.id} className="pl-mk box" data-t={typeOf(m.line)} style={style} aria-hidden="true">{body}</span>
            : <button key={m.id} type="button" className={'pl-mk' + (m.k === 'panel' ? ' panel' : '') + (m.id === on ? ' on' : '') + (m.h * f.s < 42 ? ' up' : '')} data-t={typeOf(m.line)} style={style} aria-pressed={m.id === on} aria-label={markName(m) + (no ? ', группа ' + no : '') + ', ' + cm(m.x) + ' см от левого угла, ' + cm(m.h) + ' см от пола'} onClick={() => onSel(targetOf(m))}>{body}</button>;
        })}
      </div>
    </div>
  );
}

export function WallBox({ r, v, gaps, nos, sel, open }: { r: RoomView; v: WallView; gaps: PlanGap[]; nos: Map<string, string>; sel: Target | null; open: boolean }) {
  return (
    <section className="fp-sec" aria-label="Стена на чертеже">
      <div className="wd-head">
        <div>
          <h3>{r.name || 'Без названия'}, стена {v.no}</h3>
          <p className="fp-note">{wallName(v)}, {fmt(v.len / 1000, 2)}{NB}м, потолок {fmt(v.ceil / 1000, 2)}{NB}м</p>
        </div>
        <RoomMini r={r} gaps={gaps} on={v.no} w={120} h={96} />
      </div>
      {isBare(v)
        ? <p className="fp-note">На этой стене нет точек и щитка.</p>
        : v.marks.length > 0 && <><p className="fp-note">Размеры в сантиметрах, от углов комнаты</p><WallTable v={v} nos={nos} on={markOf(sel)} /></>}
      {v.cuts.length > 0 && (
        <>
          <h4 className="wd-h">{open ? 'Кабель по стене' : 'Штробы'}</h4>
          <ul className="fp-lack">{cutTexts(v, nos).map(c => <li key={c.text} className={c.over && 'wd-over'}>{c.text}</li>)}</ul>
        </>
      )}
    </section>
  );
}
