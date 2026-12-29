import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent, ReactNode } from 'react';
import { IconButton } from './kit';
import { IconMinus, IconPlus } from './Icons';
import { mediaMatches } from './media';

export const ZOOM_MAX = 5;
const STEP = 1.35;
const PAN = 5;
const SETTLE = 140;

export const clampZoom = (z: number, max = ZOOM_MAX): number => Math.round(Math.max(1, Math.min(max, z)) * 100) / 100;

export function ZoomCtl({ z, max = ZOOM_MAX, onZoom }: { z: number; max?: number; onZoom: (z: number) => void }) {
  return (
    <div className="zm-ctl" role="group" aria-label="Масштаб щитка">
      <IconButton label="Уменьшить" disabled={z <= 1} onClick={() => onZoom(clampZoom(z / STEP, max))}><IconMinus /></IconButton>
      <button type="button" className="zm-v mono" aria-label={'Масштаб ' + Math.round(z * 100) + ' %. Показать целиком'} data-tip="Показать целиком" onClick={() => onZoom(1)}>{Math.round(z * 100)}%</button>
      <IconButton label="Увеличить" disabled={z >= max} onClick={() => onZoom(clampZoom(z * STEP, max))}><IconPlus /></IconButton>
    </div>
  );
}

export function usePinch(el: HTMLElement | null, z: number, onZoom: (z: number) => void, max = ZOOM_MAX): void {
  const now = useRef({ z, onZoom });
  useEffect(() => { now.current = { z, onZoom }; });
  useEffect(() => {
    if (!el) return;
    let from: { d: number; z: number } | null = null;
    let body: HTMLElement | null = null;
    let next = 0;
    let frame = 0;
    let rest = 0;
    const gap = (t: TouchList): number => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const paint = () => {
      frame = 0;
      if (body && next) body.style.transform = 'scale(' + next / now.current.z + ')';
    };
    const grip = (x: number, y: number) => {
      body = el.querySelector<HTMLElement>('[data-zoom]');
      if (!body) return;
      const r = body.getBoundingClientRect();
      body.style.transformOrigin = x - r.left + 'px ' + (y - r.top) + 'px';
      body.style.willChange = 'transform';
    };
    const want = (z: number) => {
      next = clampZoom(z, max);
      frame ||= window.requestAnimationFrame(paint);
    };
    const settle = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(rest);
      frame = 0;
      from = null;
      if (body) {
        body.style.transform = '';
        body.style.transformOrigin = '';
        body.style.willChange = '';
      }
      body = null;
      if (next) now.current.onZoom(next);
      next = 0;
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (!body) grip(e.clientX, e.clientY);
      want((next || now.current.z) * Math.exp(-e.deltaY / 240));
      window.clearTimeout(rest);
      rest = window.setTimeout(settle, SETTLE);
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      from = { d: gap(e.touches), z: now.current.z };
      grip((e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
    };
    const move = (e: TouchEvent) => {
      if (!from || e.touches.length !== 2 || !from.d) return;
      if (e.cancelable) e.preventDefault();
      want(from.z * gap(e.touches) / from.d);
    };
    const end = () => { if (from) settle(); };
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(rest);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [el, max]);
}

export interface ZoomFocus {
  key: string;
  x: number;
  y: number;
}

export function ZoomBox({ label, z, min, onZoom, focus, onDev, children }: { label: string; z: number | null; min: number; onZoom: (z: number) => void; focus: ZoomFocus | null; onDev: (i: number) => void; children: ReactNode }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [avail, setAvail] = useState(0);
  const zz = z ?? 1;
  const seen = useRef({ z: 0, key: '' });
  const pan = useRef<{ x: number; y: number; l: number; t: number; on: boolean } | null>(null);
  const skip = useRef(false);
  usePinch(el, zz, onZoom);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setAvail(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  useEffect(() => {
    if (z === null && avail > 0) onZoom(clampZoom(min / avail));
  }, [z, avail, min, onZoom]);
  const key = focus?.key ?? '';
  const fx = focus?.x ?? 0;
  const fy = focus?.y ?? 0;
  useLayoutEffect(() => {
    if (!el || z === null) return;
    const was = seen.current;
    seen.current = { z, key };
    const box = el.firstElementChild as HTMLElement | null;
    if (!box) return;
    if (was.key !== key || !was.z) {
      if (key) el.scrollTo?.({ left: box.offsetWidth * fx - el.clientWidth / 2, top: box.offsetHeight * fy - el.clientHeight / 2, behavior: !was.z || mediaMatches('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth' });
      return;
    }
    if (was.z === z) return;
    const k = z / was.z;
    el.scrollTo?.({ left: (el.scrollLeft + el.clientWidth / 2) * k - el.clientWidth / 2, top: (el.scrollTop + el.clientHeight / 2) * k - el.clientHeight / 2 });
  }, [el, z, key, fx, fy]);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    skip.current = false;
    if (e.pointerType !== 'mouse' || e.button > 0 || !el) return;
    pan.current = { x: e.clientX, y: e.clientY, l: el.scrollLeft, t: el.scrollTop, on: false };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const p = pan.current;
    if (!p || !el) return;
    if (!p.on && Math.hypot(e.clientX - p.x, e.clientY - p.y) < PAN) return;
    if (!p.on) {
      p.on = true;
      el.setPointerCapture?.(e.pointerId);
    }
    el.scrollTo?.({ left: p.l - (e.clientX - p.x), top: p.t - (e.clientY - p.y) });
  };
  const up = () => {
    skip.current = !!pan.current?.on;
    pan.current = null;
  };
  const click = (e: MouseEvent<HTMLDivElement>) => {
    if (skip.current) return;
    const hit = (e.target as Element).closest<HTMLElement | SVGElement>('[data-dev]');
    if (hit?.dataset.dev !== undefined) onDev(Number(hit.dataset.dev));
  };
  return (
    <div className="zm" ref={setEl} role="region" aria-label={label} tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click}>
      <div className="zm-in" data-zoom="" style={{ width: zz * 100 + '%' }}>{children}</div>
    </div>
  );
}
