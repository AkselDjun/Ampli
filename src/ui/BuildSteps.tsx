import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { Calc, Project } from '../core/types';
import type { BuildPlan, BuildStep } from '../core/buildsteps';
import { buildSteps, partState, stepView } from '../core/buildsteps';
import { MountSvg, WireKey } from './MountView';
import { Button } from './kit';
import '../styles/assembly.css';
import '../styles/buildsteps.css';

const SWIPE = 48;

const stepTitle = (p: BuildPlan, i: number): string => 'Шаг ' + (i + 1) + ' из ' + p.steps.length + ': ' + p.steps[i].title;

function StepText({ s }: { s: BuildStep }) {
  return (
    <>
      <p className="bs-lead">{s.lead}</p>
      {s.items.length > 0 && (
        <ul className="bs-items">
          {s.items.map(t => <li key={t}>{t}</li>)}
        </ul>
      )}
    </>
  );
}

function Legend() {
  return (
    <ul className="bs-legend" aria-label="Обозначения шагов">
      <li><i className="bs-sw bs-sw-new" aria-hidden="true" />Новое на этом шаге</li>
      <li><i className="bs-sw bs-sw-focus" aria-hidden="true" />Куда подключать</li>
      <li><i className="bs-sw bs-sw-done" aria-hidden="true" />Уже сделано</li>
    </ul>
  );
}

export function BuildStepsView({ a }: { a: Calc }) {
  const plan = buildSteps(a);
  const [raw, setCur] = useState(0);
  const [whole, setWhole] = useState(false);
  const uid = useId();
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  if (!plan) return null;
  const last = plan.steps.length - 1;
  const cur = Math.min(raw, last);
  const s = plan.steps[cur];
  const go = (i: number) => setCur(Math.max(0, Math.min(last, i)));
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      go(cur + (e.key === 'ArrowRight' ? 1 : -1));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      go(e.key === 'Home' ? 0 : last);
    }
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const t = swipe.current;
    swipe.current = null;
    if (!t || t.id !== e.pointerId) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    go(cur + (dx < 0 ? 1 : -1));
  };
  return (
    <div className="bs">
      <div className="bs-stage">
        <div
          className="bs-pic"
          role="region"
          aria-label="Схема шага, стрелки влево и вправо листают шаги"
          tabIndex={0}
          onKeyDown={onKey}
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={() => { swipe.current = null; }}
        >
          <MountSvg m={plan.m} title={stepTitle(plan, cur)} st={k => partState(plan, cur, k)} view={whole ? undefined : stepView(plan, cur)} />
        </div>
        <Button size="sm" variant="tonal" className="bs-whole" aria-pressed={whole} onClick={() => setWhole(!whole)}>Весь щиток</Button>
      </div>
      <section className="bs-card" aria-labelledby={uid + 'h'}>
        <div className="bs-head">
          <div className="bs-meter" aria-hidden="true"><i style={{ transform: 'scaleX(' + (cur + 1) / plan.steps.length + ')' }} /></div>
          <p className="bs-no">Шаг <b>{cur + 1}</b> из {plan.steps.length}</p>
          <h3 id={uid + 'h'} className="bs-t" aria-live="polite">{s.title}</h3>
          <p className="bs-lead">{s.lead}</p>
        </div>
        <div className="bs-side">
          <div className="bs-nav">
            <Button disabled={cur === 0} onClick={() => go(cur - 1)}>Назад</Button>
            {cur === last ? <Button onClick={() => go(0)}>К первому шагу</Button> : <Button variant="primary" onClick={() => go(cur + 1)}>Следующий шаг</Button>}
          </div>
          {s.items.length > 0 && (
            <ul className="bs-items">
              {s.items.map(t => <li key={t}>{t}</li>)}
            </ul>
          )}
          <label className="bs-jump">
            <span>Перейти к шагу</span>
            <select value={cur} onChange={e => go(Number(e.target.value))}>
              {plan.steps.map((x, i) => <option key={i} value={i}>{i + 1}. {x.title}</option>)}
            </select>
          </label>
          <p className="muted bs-hint">Схему можно листать: пальцем влево и вправо или стрелками на клавиатуре.</p>
        </div>
      </section>
      <div className="bs-keys">
        <Legend />
        <WireKey three={a.c.supply === 3} />
      </div>
    </div>
  );
}

export function BuildStepsDoc({ p, a }: { p: Project; a: Calc }) {
  const plan = buildSteps(a);
  if (!plan) return null;
  return (
    <>
      {plan.steps.map((s, i) => (
        <section key={i} className="bs-page">
          <p className="pd-sub">{p.name || 'Без названия'}{p.address ? ', ' + p.address : ''} · Сборка щитка по шагам</p>
          <h2>Шаг {i + 1} из {plan.steps.length}. {s.title}</h2>
          <div className="mnt-wrap"><MountSvg m={plan.m} title={stepTitle(plan, i)} st={k => partState(plan, i, k)} view={stepView(plan, i)} /></div>
          <StepText s={s} />
          <Legend />
        </section>
      ))}
    </>
  );
}
