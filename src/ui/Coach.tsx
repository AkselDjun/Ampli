import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Button } from './kit';
import { useStable } from './hold';
import { dismissToast } from './toast';
import { IconClose } from './Icons';
import { backStep, textFor, titleFor } from '../features/onboarding/model';
import type { TaskPlace, TaskStep, TourTask } from '../features/onboarding/model';
import { markSectionHint } from '../features/onboarding/storage';
import { needsRoom, placeNear, spotBox } from '../features/onboarding/placement';
import type { Box, Size } from '../features/onboarding/placement';
import { BP, useMedia } from './media';

const POLL_MS = 120;
const LIFTS = 2;
const LOST_AFTER = 6;
const PICK_TRIES = 12;
const TOP_EDGE = 72;
const BOTTOM_EDGE = 24;
const SUBPIXEL = 1;
const FIXED = '.tabs,.fab,.appbar,.sheet [role="tablist"],.sheet-foot,[popover]';

interface Layout {
  spot: Box | null;
  card: Size;
  view: Size;
}

const EMPTY: Layout = { spot: null, card: { width: 0, height: 0 }, view: { width: 0, height: 0 } };

const shown = (el: Element): boolean => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

const findTarget = (s: TaskStep): HTMLElement | null => {
  const all = Array.from(document.querySelectorAll<HTMLElement>(s.target)).filter(el => !el.closest('[hidden]') && (!s.label || s.label.test(el.textContent ?? '')));
  return all.find(shown) ?? all[0] ?? null;
};

const scrolls = (el: HTMLElement): boolean => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight;

const scrollerOf = (el: HTMLElement): HTMLElement | null => {
  for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) if (scrolls(up)) return up;
  return null;
};

const clipOf = (el: HTMLElement): { top: number; bottom: number } => {
  let top = TOP_EDGE;
  let bottom = window.innerHeight - BOTTOM_EDGE;
  for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
    if (!scrolls(up)) continue;
    const r = up.getBoundingClientRect();
    top = Math.max(top, r.top);
    bottom = Math.min(bottom, r.bottom);
  }
  return { top, bottom };
};

const boxOf = (s: TaskStep, el: HTMLElement): Box => {
  const all = [el, ...(s.zone ? Array.from(document.querySelectorAll(s.zone)).filter(shown) : [])].map(x => x.getBoundingClientRect());
  const left = Math.min(...all.map(r => r.left));
  const top = Math.min(...all.map(r => r.top));
  return { left, top, width: Math.max(...all.map(r => r.right)) - left, height: Math.max(...all.map(r => r.bottom)) - top };
};

const moving = (el: HTMLElement): boolean => {
  for (let up: HTMLElement | null = el; up && up !== document.body; up = up.parentElement) {
    if (up.getAnimations?.().some(a => a instanceof CSSAnimation && a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime))) return true;
  }
  return false;
};

const underToast = (el: HTMLElement): boolean => {
  const t = document.querySelector('.toast')?.getBoundingClientRect();
  if (!t) return false;
  const r = el.getBoundingClientRect();
  return t.left < r.right && t.right > r.left && t.top < r.bottom && t.bottom > r.top;
};

const viewOf = (): Size => {
  const v = window.visualViewport;
  return { width: window.innerWidth, height: v && v.scale === 1 ? Math.min(v.height, window.innerHeight) : window.innerHeight };
};

const fieldOf = (el: HTMLElement | null): HTMLInputElement | null => (el instanceof HTMLInputElement ? el : el?.querySelector('input') ?? null);

const typeInto = (el: HTMLInputElement, value: string): void => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

const press = (el: HTMLElement): void => {
  const inner = el.matches('button,a,input') ? el : el.querySelector<HTMLElement>('input,button');
  (inner ?? el).click();
};

const raise = (el: HTMLElement | null): void => {
  if (!el || typeof el.showPopover !== 'function') return;
  if (el.matches(':popover-open')) el.hidePopover();
  el.showPopover();
};

export function Coach({ task, onPlace, onDone, onMenu, onClose }: { task: TourTask; onPlace: (at: TaskPlace) => void; onDone: () => void; onMenu: () => void; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [layout, setLayout] = useState<Layout>(EMPTY);
  const [missed, setMissed] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const typed = useRef(false);
  const held = useRef(false);
  const compact = useMedia(BP.tablet);
  const total = task.steps.length;
  const cur = task.steps[step];
  const last = step === total - 1;
  const title = titleFor(cur, compact);
  const text = textFor(cur, compact);

  const advance = useStable((from: number) => {
    if (from !== step) return;
    if (last) onDone();
    else setStep(step + 1);
  });
  const back = () => (step === 0 ? onMenu() : setStep(backStep(task.steps, step)));

  const forward = () => {
    const el = findTarget(cur);
    if (cur.act === 'press' && !cur.own && el) {
      press(el);
      return;
    }
    const field = cur.act === 'fill' ? fieldOf(el) : null;
    if (field && cur.value !== undefined && !typed.current) typeInto(field, cur.value);
    const pick = cur.pick;
    if (!field || !pick) {
      advance(step);
      return;
    }
    const attempt = (left: number) => {
      const b = document.querySelector<HTMLElement>(pick);
      if (b) b.click();
      if (b || left <= 0) advance(step);
      else window.setTimeout(() => attempt(left - 1), 50);
    };
    window.setTimeout(() => attempt(PICK_TRIES), 0);
  };

  useEffect(() => {
    if (task.hint) markSectionHint(task.hint);
  }, [task]);

  useLayoutEffect(() => {
    typed.current = false;
    onPlace(cur.at);
    raise(root.current);
    primary.current?.focus({ preventScroll: true });
  }, [cur, onPlace]);

  const measure = useCallback((): HTMLElement | null => {
    const el = findTarget(cur);
    const view = viewOf();
    const now: Layout = {
      spot: el && shown(el) && !moving(el) ? spotBox(boxOf(cur, el), view) : null,
      card: { width: card.current?.offsetWidth ?? 0, height: card.current?.offsetHeight ?? 0 },
      view
    };
    setLayout(prev => (JSON.stringify(prev) === JSON.stringify(now) ? prev : now));
    return el;
  }, [cur]);

  useEffect(() => {
    let lost = 0;
    let retried = false;
    let steady = 0;
    let lifts = 0;
    const base = cur.done ? document.querySelectorAll(cur.done).length : 0;
    const look = () => {
      if (cur.done && document.querySelectorAll(cur.done).length > base) {
        advance(step);
        return;
      }
      const el = measure();
      if (!el) {
        lost++;
        if (lost < LOST_AFTER) return;
        if (cur.menu) setStep(s => Math.max(0, s - 1));
        else if (!retried) {
          retried = true;
          lost = 0;
          onPlace(cur.at);
        }
        return;
      }
      lost = 0;
      if (moving(el)) return;
      if (underToast(el)) dismissToast();
      if (steady >= LOST_AFTER) return;
      const r = el.getBoundingClientRect();
      if (el.closest('.tabs,.fab') && r.top >= window.innerHeight - 1) {
        (document.querySelector('.sheet:not([hidden]) .sheet-panel') ?? window).scrollTo({ top: 0 });
        return;
      }
      const clip = clipOf(el);
      const pinned = !!el.closest(FIXED) && r.top >= 0 && r.bottom <= window.innerHeight;
      if (!shown(el) || (r.top >= clip.top - SUBPIXEL && r.bottom <= clip.bottom + SUBPIXEL) || pinned) {
        const spot = shown(el) && lifts < LIFTS && !pinned ? spotBox(boxOf(cur, el), viewOf()) : null;
        if (spot && card.current && needsRoom(spot, viewOf(), { width: card.current.offsetWidth, height: card.current.offsetHeight })) {
          lifts++;
          (scrollerOf(el) ?? window).scrollBy({ top: lifts === 1 ? r.top - clip.top : r.bottom - clip.bottom });
          measure();
          return;
        }
        steady++;
        return;
      }
      const tall = r.height > clip.bottom - clip.top;
      steady = tall ? LOST_AFTER : 0;
      el.scrollIntoView?.({ block: tall ? 'start' : 'center' });
      measure();
    };
    const first = window.setTimeout(look, 0);
    const poll = window.setInterval(look, POLL_MS);
    const follow = () => { measure(); };
    window.addEventListener('resize', follow);
    document.addEventListener('scroll', follow, true);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener('resize', follow);
      document.removeEventListener('scroll', follow, true);
    };
  }, [cur, step, measure, onPlace, advance]);

  useEffect(() => {
    const inside = (t: EventTarget | null, sel: string) => t instanceof Element && !!t.closest(sel);
    const mine = (t: EventTarget | null) => t instanceof Node && !!root.current?.contains(t);
    const allowed = (t: EventTarget | null) => {
      if (!(t instanceof Node) || inside(t, '.toast')) return true;
      return !!findTarget(cur)?.contains(t) || (!!cur.zone && inside(t, cur.zone));
    };
    const guard = (e: Event) => {
      if (mine(e.target)) {
        if (e.type === 'pointerdown') e.stopPropagation();
        return;
      }
      const ok = allowed(e.target);
      if (e.type === 'pointerdown') held.current = ok;
      if (!ok && e.type === 'click' && held.current && cur.done) return;
      if (ok) {
        if (e.type === 'click' && cur.act === 'press' && !cur.done && findTarget(cur)?.contains(e.target as Node)) {
          dismissToast();
          window.setTimeout(() => advance(step), 0);
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'click') setMissed(n => n + 1);
    };
    const onInput = (e: Event) => {
      if (findTarget(cur)?.contains(e.target as Node)) typed.current = true;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !root.current) return;
      const el = findTarget(cur);
      const field = cur.act === 'fill' ? fieldOf(el) : null;
      const aim = field ?? (el && (el.matches('button,a,input') ? el : el.querySelector<HTMLElement>('button,input')));
      const picks = cur.zone ? Array.from(document.querySelectorAll<HTMLElement>(cur.zone)).flatMap(z => Array.from(z.querySelectorAll<HTMLElement>('button'))) : [];
      const ring = [...Array.from(root.current.querySelectorAll<HTMLElement>('button')), ...(aim ? [aim] : []), ...picks];
      const i = ring.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      e.stopPropagation();
      ring[(i + (e.shiftKey ? -1 : 1) + ring.length) % ring.length]?.focus();
    };
    const kinds = ['pointerdown', 'mousedown', 'click', 'pointerover', 'mouseover'] as const;
    for (const k of kinds) document.addEventListener(k, guard, true);
    document.addEventListener('input', onInput, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      for (const k of kinds) document.removeEventListener(k, guard, true);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [cur, step, advance, onClose]);

  const place = placeNear(layout.spot, layout.view, layout.card);
  const style = place ? { left: place.left, top: place.top, '--arrow': place.arrow + 'px' } as CSSProperties : undefined;

  return (
    <div ref={root} className="tour coach" popover="manual" data-place={place?.side ?? 'center'}>
      {layout.spot
        ? <div key={missed} className={'tour-spot' + (missed ? ' miss' : '')} style={{ left: layout.spot.left, top: layout.spot.top, width: layout.spot.width, height: layout.spot.height }} aria-hidden="true" />
        : <div className="tour-shade" aria-hidden="true" />}
      <section ref={card} className="tour-card tour-coach" style={style} role="dialog" aria-labelledby="tour-title" aria-describedby="tour-text">
        <div className="tour-top">
          <button type="button" className="link tour-task" onClick={onMenu}><span className="vh">Все задачи. Сейчас: </span>{task.title}</button>
          <span className="tour-num" aria-hidden="true">{step + 1} из {total}</span>
          <button className="tour-x" type="button" aria-label="Закрыть обучение" onClick={onClose}><IconClose /></button>
        </div>
        <h2 id="tour-title">{title}</h2>
        <p id="tour-text">{text}</p>
        <div className="tour-actions">
          <Button onClick={back}>Назад</Button>
          <Button ref={primary} variant="primary" onClick={forward}>{last ? 'Готово' : 'Дальше'}</Button>
        </div>
        <span className="vh" aria-live="polite">{'Шаг ' + (step + 1) + ' из ' + total + ': ' + title + '. ' + text}</span>
      </section>
    </div>
  );
}
