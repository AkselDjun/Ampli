import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyEvent, TouchEvent as ReactTouchEvent } from 'react';
import '../styles/onboarding.css';
import { Button } from './kit';
import { ACCOUNT_ON, useAccount } from './account';
import { openAccount } from './accountDialog';
import { IconChev, IconClose, IconList, IconPlug, IconRooms } from './Icons';
import { TOUR_MODE, TOUR_SCENE, clampStep, factsFor, minutesFor, stepsFor, titleFor } from '../features/onboarding/model';
import type { TourMode, TourScene } from '../features/onboarding/model';
import { ONBOARDING_STEPS } from '../features/onboarding/steps';
import { markOnboardingDone, markSectionHint } from '../features/onboarding/storage';
import { placeCard, spotBox } from '../features/onboarding/placement';
import type { Box } from '../features/onboarding/placement';
import { useMedia } from './media';

export type TourFinish = 'create' | 'house' | 'stay';

interface Layout {
  spot: Box | null;
  width: number;
  view: { width: number; height: number };
}

const EMPTY: Layout = { spot: null, width: 0, view: { width: 0, height: 0 } };

const sameLayout = (a: Layout, b: Layout): boolean => a.width === b.width && a.view.width === b.view.width && a.view.height === b.view.height
  && (a.spot === b.spot || (!!a.spot && !!b.spot && a.spot.left === b.spot.left && a.spot.top === b.spot.top && a.spot.width === b.spot.width && a.spot.height === b.spot.height));

function Board() {
  const devs = [
    { x: 14, k: 'in', w: 34 },
    { x: 52, k: 'rcd', w: 34 },
    { x: 90, k: 'light', w: 17 },
    { x: 111, k: 'socket', w: 17 },
    { x: 132, k: 'socket', w: 17 },
    { x: 153, k: 'power', w: 17 },
    { x: 174, k: 'free', w: 17 },
    { x: 195, k: 'free', w: 17 }
  ];
  return (
    <svg className="tour-art" viewBox="0 0 226 92" aria-hidden="true" focusable="false">
      <rect className="ta-box" x="2" y="2" width="222" height="88" rx="12" />
      <rect className="ta-rail" x="8" y="40" width="210" height="12" rx="2" />
      {devs.map((d, i) => (
        <g key={i} className={'ta-dev ta-' + d.k} style={{ '--i': i } as CSSProperties}>
          <rect className="ta-body" x={d.x} y="16" width={d.w} height="60" rx="3" />
          {d.k !== 'free' && <rect className="ta-lever" x={d.x + d.w / 2 - 4} y="36" width="8" height="18" rx="2" />}
          {d.k !== 'free' && <rect className="ta-tag" x={d.x + 2} y="66" width={d.w - 4} height="5" rx="1" />}
        </g>
      ))}
    </svg>
  );
}

export function Onboarding({ onScene, onClose, onFinish, mode = TOUR_MODE.FULL, first = false, own = false }: { first?: boolean; own?: boolean; onScene: (scene: TourScene) => void; onClose: () => void; onFinish?: (choice: TourFinish) => void; mode?: TourMode }) {
  const account = useAccount();
  const fresh = mode === TOUR_MODE.FRESH;
  const steps = stepsFor(ONBOARDING_STEPS, mode, ACCOUNT_ON);
  const total = steps.length;
  const [start, setStart] = useState(first && !fresh);
  const [step, setStep] = useState(0);
  const [layout, setLayout] = useState<Layout>(EMPTY);
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const touch = useRef<number | null>(null);
  const compact = useMedia('(max-width: 760px)');
  const current = steps[step];
  const title = titleFor(current, compact);
  const facts = factsFor(current, mode, ACCOUNT_ON);
  const last = step === total - 1;
  const create = last && !own && !fresh;
  const scene: TourScene = start ? TOUR_SCENE.HOME : current.scene;
  const target = start ? null : current.target;

  const finish = (choice: TourFinish) => {
    markOnboardingDone();
    onClose();
    onFinish?.(choice);
  };
  const go = (i: number) => setStep(clampStep(steps, i));
  const next = () => {
    if (start) setStart(false);
    else if (last) finish(create ? 'create' : 'stay');
    else go(step + 1);
  };

  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    const opener = document.activeElement as HTMLElement | null;
    html.style.overflow = 'hidden';
    const keepFocus = (e: FocusEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) primary.current?.focus({ preventScroll: true });
    };
    document.addEventListener('focusin', keepFocus);
    return () => {
      html.style.overflow = before;
      document.removeEventListener('focusin', keepFocus);
      if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    onScene(scene);
  }, [scene, onScene]);

  useEffect(() => {
    primary.current?.focus({ preventScroll: true });
  }, [start, step]);

  const seen = start ? undefined : current.hint;
  useEffect(() => {
    if (seen) markSectionHint(seen);
  }, [seen]);

  useLayoutEffect(() => {
    let frame = 0;
    const measure = () => {
      const r = target ? document.querySelector(target)?.getBoundingClientRect() : undefined;
      const view = { width: window.innerWidth, height: window.innerHeight };
      const spot = r ? spotBox({ left: r.left, top: r.top, width: r.width, height: r.height }, view) : null;
      const now = { spot, width: card.current?.offsetWidth ?? 0, view };
      setLayout(prev => (sameLayout(prev, now) ? prev : now));
    };
    const plan = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    };
    plan();
    const bar = document.querySelector('.appbar');
    const observer = new MutationObserver(plan);
    if (bar) observer.observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', plan);
    document.addEventListener('transitionend', plan, true);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', plan);
      document.removeEventListener('transitionend', plan, true);
    };
  }, [target]);

  const onKey = (e: ReactKeyEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finish('stay');
      return;
    }
    if (e.key === 'ArrowRight' && !last) {
      e.preventDefault();
      next();
      return;
    }
    if (e.key === 'ArrowLeft' && !start) {
      e.preventDefault();
      go(step - 1);
      return;
    }
    if (e.key !== 'Tab') return;
    const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]'));
    const head = controls[0];
    const tail = controls[controls.length - 1];
    if (e.shiftKey && document.activeElement === head) {
      e.preventDefault();
      tail.focus();
    } else if (!e.shiftKey && document.activeElement === tail) {
      e.preventDefault();
      head.focus();
    }
  };

  const swipe = {
    onTouchStart: (e: ReactTouchEvent) => { touch.current = e.touches[0]?.clientX ?? null; },
    onTouchEnd: (e: ReactTouchEvent) => {
      const x0 = touch.current;
      touch.current = null;
      const x1 = e.changedTouches[0]?.clientX;
      if (x0 === null || x1 === undefined) return;
      if (x1 - x0 < -60) go(step + 1);
      else if (x1 - x0 > 60) go(step - 1);
    }
  };

  const spot = start ? null : layout.spot;
  const place = placeCard(spot, layout.view, layout.width);
  const style = place ? { left: place.left, [place.side === 'bottom' ? 'top' : 'bottom']: place.edge, '--room': place.room + 'px', '--arrow': place.arrow + 'px' } as CSSProperties : undefined;

  return (
    <div ref={root} className="tour" data-place={place?.side ?? 'center'} onKeyDown={onKey}>
      {spot ? <div className="tour-spot" style={{ left: spot.left, top: spot.top, width: spot.width, height: spot.height }} aria-hidden="true" /> : <div className="tour-shade" aria-hidden="true" />}

      {start && (
        <section ref={card} key="start" className="tour-card tour-hero" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
          <button className="tour-x" type="button" aria-label="Закрыть и остаться в примере" onClick={() => finish('stay')}><IconClose /></button>
          <Board />
          <h2 id="tour-title">Добро пожаловать в Ampli</h2>
          <p id="tour-text">Ampli считает электропроводку по нормам РБ: автоматы, кабели, УЗО, щиток, смету и документы для сдачи.</p>
          <div className="tour-chapters" role="group" aria-label="С чего начать">
            <button ref={primary} type="button" className="tour-ch main" onClick={() => finish('create')}>
              <span className="tour-ch-n" aria-hidden="true"><IconRooms /></span>
              <span className="tour-ch-t"><b>Новая квартира</b><small>По фото планировки, описанию или шаблону</small></span>
              <IconChev className="tour-ch-c" />
            </button>
            <button type="button" className="tour-ch" onClick={() => finish('house')}>
              <span className="tour-ch-n" aria-hidden="true"><IconPlug /></span>
              <span className="tour-ch-t"><b>Новый дом</b><small>Ввод СИП, заземление, уличные группы</small></span>
              <IconChev className="tour-ch-c" />
            </button>
            <button type="button" className="tour-ch" onClick={() => finish('stay')}>
              <span className="tour-ch-n" aria-hidden="true"><IconList /></span>
              <span className="tour-ch-t"><b>Посмотреть пример</b><small>Готовый расчёт двухкомнатной квартиры</small></span>
              <IconChev className="tour-ch-c" />
            </button>
          </div>
          <button type="button" className="link tour-learn" onClick={() => setStart(false)}>{'Как устроен Ampli · ' + minutesFor(total) + ' мин'}</button>
          {ACCOUNT_ON && !account && <p className="tour-acc"><button type="button" className="link" onClick={() => openAccount('up')}>Создать аккаунт</button> или <button type="button" className="link" onClick={() => openAccount('in')}>войти</button></p>}
        </section>
      )}

      {!start && (
        <section ref={card} key="step" className="tour-card tour-step" style={style} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text" {...swipe}>
          <div className="tour-top">
            <h2 id="tour-title">{title}</h2>
            {fresh && <span className="tour-new">Новое</span>}
            <span className="tour-num" aria-hidden="true">{step + 1} из {total}</span>
            <button className="tour-x" type="button" aria-label="Закрыть обучение" onClick={() => finish('stay')}><IconClose /></button>
          </div>
          <div key={step} className="tour-body">
            {!fresh && <p id="tour-text">{current.text}</p>}
            <dl className="tour-facts" id={fresh ? 'tour-text' : undefined}>
              {facts.map(f => <div key={f.name}><dt>{f.name}</dt><dd>{f.text}</dd></div>)}
            </dl>
          </div>
          <div className="tour-actions">
            <span className="tour-dots" role="progressbar" aria-label="Прогресс обучения" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1} aria-valuetext={'Шаг ' + (step + 1) + ' из ' + total}>
              {steps.map((s, i) => <i key={s.id} className={i === step ? 'on' : undefined} />)}
            </span>
            {step === 0 ? <Button variant="ghost" onClick={() => finish('stay')}>Пропустить</Button> : <Button onClick={() => go(step - 1)}>Назад</Button>}
            <Button ref={primary} variant="primary" onClick={next}>{create ? 'Создать проект' : last ? 'Готово' : 'Далее'}</Button>
          </div>
          <span className="vh" aria-live="polite">{'Шаг ' + (step + 1) + ' из ' + total + ': ' + title}</span>
        </section>
      )}
    </div>
  );
}
