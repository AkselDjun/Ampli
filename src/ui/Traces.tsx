import { useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { Photo, Trace, WallRef } from '../core/types';
import { REF_MM_MAX, REF_MM_MIN, TRACE_GRID, TRACE_MAX, TRACE_NOTE_MAX, addPoint, dropPoint } from '../core/traces';
import { orderCorners, refProblem, wallPlane, wallSnap } from '../core/wallsize';
import type { Bound } from '../core/limits';
import { rangeErr } from '../core/limits';
import { pn } from '../core/format';
import { Err, Seg, Sheet, errAttrs } from './common';
import { Button, Field } from './kit';
import { RefShape, TraceNums, TraceOverlay, TraceSizes } from './TraceOverlay';

type Mode = 'trace' | 'ref';
type SizeKey = 'w' | 'h' | 'up' | 'side';
type Sizes = Record<SizeKey, string>;

const CM = 10;
const LOUPE = 120;
const LOUPE_ZOOM = 3;
const GRAB = 28;

const SIZE_FIELDS: { k: SizeKey; label: string; hint?: string; b: Bound }[] = [
  { k: 'w', label: 'Ширина, см', b: { min: REF_MM_MIN / CM, max: REF_MM_MAX / CM, u: 'см', low: 'размер нужен в сантиметрах', why: 'размер нужен в сантиметрах' } },
  { k: 'h', label: 'Высота, см', b: { min: REF_MM_MIN / CM, max: REF_MM_MAX / CM, u: 'см', low: 'размер нужен в сантиметрах', why: 'размер нужен в сантиметрах' } },
  { k: 'up', label: 'От пола до низа, см', hint: 'У дверного проёма 0', b: { min: 0, max: REF_MM_MAX / CM, u: 'см', why: 'размер нужен в сантиметрах' } },
  { k: 'side', label: 'От левого угла стены, см', hint: 'До левого края эталона', b: { min: 0, max: REF_MM_MAX / CM, u: 'см', why: 'размер нужен в сантиметрах' } }
];

const cmText = (mm: number | undefined): string => (mm === undefined ? '' : String(mm / CM).replace('.', ','));

const mmOf = (k: SizeKey, v: string): number | undefined => {
  const f = SIZE_FIELDS.find(x => x.k === k)!;
  return v.trim() && !rangeErr(v, f.b) ? Math.round(pn(v, 0) * CM) : undefined;
};

function buildRef(pts: number[], s: Sizes): WallRef {
  const up = mmOf('up', s.up);
  const side = mmOf('side', s.side);
  return { pts, w: mmOf('w', s.w) ?? 0, h: mmOf('h', s.h) ?? 0, ...(up === undefined ? {} : { up }), ...(side === undefined ? {} : { side }) };
}

interface Aim {
  x: number;
  y: number;
  w: number;
  h: number;
  corner: number;
}

export function TraceSheet({ photo, url, onSave, onClose }: { photo: Photo; url: string; onSave: (traces: Trace[], ref?: WallRef) => void; onClose: () => void }) {
  const [list, setList] = useState<Trace[]>(() => (photo.traces?.length ? photo.traces : [{ pts: [], note: '' }]));
  const [cur, setCur] = useState(() => (photo.traces?.length ?? 1) - 1);
  const [square, setSquare] = useState(true);
  const [mode, setMode] = useState<Mode>('trace');
  const [corners, setCorners] = useState<number[]>(() => photo.ref?.pts ?? []);
  const [sizes, setSizes] = useState<Sizes>(() => ({ w: cmText(photo.ref?.w), h: cmText(photo.ref?.h), up: cmText(photo.ref?.up), side: cmText(photo.ref?.side) }));
  const [aim, setAim] = useState<Aim | null>(null);
  const live = useRef<Aim | null>(null);
  const [blocked, setBlocked] = useState(false);
  const ref = useMemo(() => buildRef(corners, sizes), [corners, sizes]);
  const problem = refProblem(ref);
  const badSize = SIZE_FIELDS.some(f => rangeErr(sizes[f.k], f.b));
  const plane = useMemo(() => wallPlane(ref), [ref]);
  const t = list[cur];
  const put = (i: number, next: Trace) => setList(l => l.map((x, k) => (k === i ? next : x)));

  const aimAt = (e: ReactPointerEvent<HTMLDivElement>, corner: number): Aim | null => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
    return { x: clamp(e.clientX - box.left, box.width), y: clamp(e.clientY - box.top, box.height), w: box.width, h: box.height, corner };
  };
  const show = (a: Aim | null) => {
    live.current = a;
    setAim(a);
  };
  const cornerNear = (a: Aim): number => {
    const far = (i: number) => Math.hypot(corners[i * 2] / TRACE_GRID * a.w - a.x, corners[i * 2 + 1] / TRACE_GRID * a.h - a.y);
    const n = corners.length / 2;
    let best = 0;
    for (let i = 1; i < n; i++) if (far(i) < far(best)) best = i;
    return n === 4 || (n > 0 && far(best) <= GRAB) ? best : n;
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary && live.current) return;
    const a = aimAt(e, -1);
    if (!a) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    show(mode === 'ref' ? { ...a, corner: cornerNear(a) } : a);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (live.current) show(aimAt(e, live.current.corner));
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const a = live.current && aimAt(e, live.current.corner);
    show(null);
    if (!a) return;
    const x = a.x / a.w * TRACE_GRID;
    const y = a.y / a.h * TRACE_GRID;
    if (a.corner >= 0) {
      setCorners(c => {
        const next = [...c];
        next[a.corner * 2] = Math.round(x * 10) / 10;
        next[a.corner * 2 + 1] = Math.round(y * 10) / 10;
        return next.length === 8 ? orderCorners(next) : next;
      });
      return;
    }
    const n = t.pts.length;
    if (plane && square && n >= 2) {
      const [sx, sy] = wallSnap(plane, [t.pts[n - 2], t.pts[n - 1]], x, y);
      put(cur, addPoint(t, sx, sy, false));
    } else {
      put(cur, addPoint(t, x, y, square));
    }
  };
  const nudge = (i: number, e: ReactKeyboardEvent) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    setCorners(c => c.map((v, k) => (k >> 1 === i ? Math.max(0, Math.min(TRACE_GRID, v + d[k & 1])) : v)));
  };

  const fresh = () => {
    if (list.length >= TRACE_MAX) return;
    setList(l => [...l, { pts: [], note: '' }]);
    setCur(list.length);
  };
  const remove = () => {
    const next = list.filter((_x, k) => k !== cur);
    setList(next.length ? next : [{ pts: [], note: '' }]);
    setCur(Math.max(0, Math.min(cur, next.length - 1)));
  };
  const clearRef = () => {
    setCorners([]);
    setSizes({ w: '', h: '', up: '', side: '' });
    setBlocked(false);
  };
  const started = corners.length > 0 || Object.values(sizes).some(v => v.trim());
  const done = () => {
    if (started && (problem || badSize)) {
      setMode('ref');
      setBlocked(true);
      return;
    }
    const full = list.filter(x => x.pts.length >= 4);
    if (started) onSave(full, ref);
    else onSave(full);
    onClose();
  };
  const ready = list.filter(x => x.pts.length >= 4);
  const status = problem || (badSize ? 'Проверьте размеры эталона' : 'Эталон готов. Размеры трасс показаны под их привязкой');
  return (
    <Sheet open onClose={onClose} title="Разметка трасс" footer={(
      <>
        <span className="foot-st">Готовых трасс: <b>{ready.length}</b></span>
        <Button variant="ghost" onClick={onClose}>Отмена</Button>
        <Button variant="primary" onClick={done}>Сохранить</Button>
      </>
    )} tip="Нажимайте на фото по ходу кабеля: от коробки или щитка до розетки. Не отпускайте палец, чтобы навести точку по увеличенному кружку. С включёнными прямыми углами каждый отрезок идёт строго по горизонтали или вертикали, как кабель в штробе.">
      <div className="tr-mode"><Seg<Mode> name="tr-mode" label="Что отмечать на фото" value={mode} items={[['trace', 'Трассы'], ['ref', 'Эталон']]} onChange={setMode} /></div>
      <div
        className="tr-wrap"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => show(null)}
      >
        <img src={url} alt={'Фото стены, трасс: ' + ready.length} draggable={false} />
        <RefShape pts={corners} />
        <TraceOverlay traces={list} cur={mode === 'trace' ? cur : -1} />
        <TraceNums traces={list.filter(x => x.pts.length >= 2)} />
        {mode === 'ref' && Array.from({ length: corners.length / 2 }, (_x, i) => (
          <button
            key={i}
            type="button"
            className="tr-corner"
            aria-label={'Угол эталона ' + (i + 1) + ', двигается стрелками'}
            style={{ left: corners[i * 2] / TRACE_GRID * 100 + '%', top: corners[i * 2 + 1] / TRACE_GRID * 100 + '%' }}
            onKeyDown={e => nudge(i, e)}
          />
        ))}
        {aim && (
          <span
            className={'tr-loupe' + (aim.x < aim.w / 2 && aim.y < LOUPE * 1.5 ? ' right' : '')}
            aria-hidden="true"
            style={{
              backgroundImage: 'url("' + url + '")',
              backgroundSize: aim.w * LOUPE_ZOOM + 'px ' + aim.h * LOUPE_ZOOM + 'px',
              backgroundPosition: LOUPE / 2 - aim.x * LOUPE_ZOOM + 'px ' + (LOUPE / 2 - aim.y * LOUPE_ZOOM) + 'px'
            }}
          />
        )}
      </div>
      {mode === 'ref' ? (
        <div className="tr-ref">
          <p className="tr-help">Отметьте 4 угла проёма, окна или меток, поставленных по рулетке, и впишите их размер. Чем больше эталон, тем точнее. Лист A4 подходит только для трасс рядом с ним. Снимайте обычной камерой, не широкоугольной.</p>
          <div className="tr-sizes">
            {SIZE_FIELDS.map(f => {
              const id = 'tr-size-' + f.k;
              const e = rangeErr(sizes[f.k], f.b);
              return (
                <Field key={f.k} id={id} label={f.label} hint={f.hint}>
                  <input id={id} type="text" inputMode="decimal" maxLength={7} value={sizes[f.k]} onChange={ev => setSizes({ ...sizes, [f.k]: ev.target.value })} {...errAttrs(e, id + '-err')} />
                  <Err e={e} id={id + '-err'} />
                </Field>
              );
            })}
          </div>
          <div className="tr-bar">
            <p className={'tr-state' + (blocked && (problem || badSize) ? ' bad' : '')} role="status">{started ? status : 'Без эталона трассы сохранятся без размеров'}</p>
            <Button size="sm" variant="ghost" disabled={!started} onClick={clearRef}>Убрать эталон</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="tr-bar">
            <label className="tr-sq">
              <input type="checkbox" checked={square} onChange={e => setSquare(e.target.checked)} />
              <span>Прямые углы</span>
            </label>
            <Button size="sm" variant="ghost" disabled={t.pts.length === 0} onClick={() => put(cur, dropPoint(t))}>Убрать точку</Button>
            <Button size="sm" variant="ghost" disabled={list.length >= TRACE_MAX || t.pts.length < 4} onClick={fresh}>Новая трасса</Button>
            <Button size="sm" variant="ghost" disabled={list.length === 1 && t.pts.length === 0} onClick={remove}>Удалить трассу</Button>
          </div>
          <ol className="tr-list">
            {list.map((x, i) => (
              <li key={i} className={i === cur ? 'cur' : ''}>
                <button type="button" className="tr-pick" aria-pressed={i === cur} onClick={() => setCur(i)}>Трасса {i + 1}{x.pts.length < 4 ? ', нужно ещё ' + (x.pts.length ? '1 точка' : '2 точки') : ''}</button>
                <input type="text" maxLength={TRACE_NOTE_MAX} aria-label={'Привязка трассы ' + (i + 1)} placeholder="Например: 15 см от потолка, 40 см от угла" value={x.note} onChange={e => put(i, { ...x, note: e.target.value })} />
                {plane && !badSize && <TraceSizes t={x} wall={ref} />}
              </li>
            ))}
          </ol>
          {plane && !badSize && <p className="tr-help">Размеры приблизительные: они посчитаны по фото. Важные места измерьте рулеткой и впишите в привязку.</p>}
        </>
      )}
    </Sheet>
  );
}
