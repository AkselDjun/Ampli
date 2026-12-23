import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Calc, Project } from '../core/types';
import type { BuildPlan, BuildStep, StepKind } from '../core/buildsteps';
import { buildSteps, partState, stepView } from '../core/buildsteps';
import { assembly } from '../core/assembly';
import { plural } from '../core/format';
import { MountSvg, WireKey } from './MountView';
import { AsmBuses, AsmLines, AsmNotes, AsmRails, AsmWires } from './AssemblyView';
import { Button, Facts, cx } from './kit';
import { BP, useMedia } from './media';
import '../styles/assembly.css';
import '../styles/buildsteps.css';

const SWIPE = 48;

const stepTitle = (p: BuildPlan, i: number): string => 'Шаг ' + (i + 1) + ' из ' + p.steps.length + ': ' + p.steps[i].title;

const CHAPTERS: [string, StepKind[]][] = [
  ['Корпус', ['box']],
  ['Аппараты', ['input', 'guard', 'prio', 'zone', 'rcbo', 'mcb']],
  ['Соединения', ['comb', 'bus']],
  ['Кабели', ['feed', 'line']],
  ['Маркировка и проверка', ['mark', 'check']]
];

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

function Sec({ title, n, children }: { title: string; n?: ReactNode; children: ReactNode }) {
  return (
    <details className="bv-sec">
      <summary><span>{title}</span>{n !== undefined && <span className="bv-sec-n">{n}</span>}</summary>
      <div className="bv-sec-b">{children}</div>
    </details>
  );
}

export function BuildStepsView({ a, start = -1 }: { a: Calc; start?: number }) {
  const plan = buildSteps(a);
  const [raw, setCur] = useState(start);
  const [whole, setWhole] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [linesOpen, setLinesOpen] = useState(false);
  const uid = useId();
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const desk = useMedia(BP.desktop);
  if (!plan) return null;
  const asm = assembly(a);
  const last = plan.steps.length - 1;
  const cur = Math.max(-1, Math.min(raw, last));
  const s = cur < 0 ? null : plan.steps[cur];
  const go = (i: number) => {
    setCur(Math.max(-1, Math.min(last, i)));
    setTocOpen(false);
  };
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
    if (e.pointerType === 'mouse' || cur < 0) return;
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
  const idx = plan.steps.map((x, i) => ({ x, i }));
  const lines = idx.filter(({ x }) => x.kind === 'line');
  const showLines = linesOpen || (s?.kind === 'line');
  const item = (i: number, label: ReactNode, key?: string) => (
    <li key={key ?? i}>
      <button type="button" className={cx('bv-it', i < cur && 'done')} aria-current={i === cur ? 'step' : undefined} onClick={() => go(i)}>
        {i >= 0 && (i < cur
          ? <span className="bv-it-n"><svg className="bv-ok" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.5l2.5 2.5 4.5-5" /></svg><span className="vh">{i + 1}, сделано</span></span>
          : <span className="bv-it-n">{i + 1}</span>)}
        <span className="bv-it-t">{label}</span>
      </button>
    </li>
  );
  const nDev = asm.rails.reduce((n, r) => n + r.devs.length, 0);
  const nComb = asm.rails.reduce((n, r) => n + r.combs.length, 0);
  const nBus = asm.buses.reduce((n, b) => n + b.count, 0);
  const nCombs = s?.kind === 'comb' ? nComb : 0;
  const body = (() => {
    if (!s) {
      return (
        <>
          <Facts items={[
            ['Рядов', asm.rails.length],
            ['Аппаратов', nDev],
            ['Гребёнок', nComb || 'нет'],
            ['Шин N и PE', nBus],
            ['Перемычек', asm.wires.length || 'нет'],
            ['Кабелей групп', asm.lines.length]
          ]} />
          <div className="bv-secs">
            <Sec title="Ряды щитка" n={asm.rails.length + ' ' + plural(asm.rails.length, ['ряд', 'ряда', 'рядов'])}><AsmRails a={a} asm={asm} /></Sec>
            <Sec title="Шины N и PE" n={nBus}><AsmBuses asm={asm} /></Sec>
            {asm.wires.length > 0 && <Sec title="Перемычки" n={asm.wires.length}><AsmWires asm={asm} /></Sec>}
            <Sec title="Подключение групп" n={asm.lines.length}><AsmLines a={a} asm={asm} /></Sec>
            {asm.notes.length > 0 && <Sec title="Важно при сборке" n={asm.notes.length}><AsmNotes asm={asm} /></Sec>}
          </div>
        </>
      );
    }
    if (s.kind === 'bus') {
      const rest = s.items.slice(asm.buses.length);
      return (
        <>
          <p className="bs-lead">{s.lead}</p>
          <AsmBuses asm={asm} />
          {rest.length > 0 && <ul className="bs-items">{rest.map(t => <li key={t}>{t}</li>)}</ul>}
        </>
      );
    }
    if (s.kind === 'comb') {
      const combs = s.items.slice(0, nCombs);
      return (
        <>
          <p className="bs-lead">{s.lead}</p>
          {combs.length > 0 && <ul className="bs-items">{combs.map(t => <li key={t}>{t}</li>)}</ul>}
          {asm.wires.length > 0 && <AsmWires asm={asm} />}
        </>
      );
    }
    return <StepText s={s} />;
  })();
  return (
    <div className="bv">
      <nav className={cx('box bv-toc', tocOpen && 'open')} aria-label="Порядок сборки">
        <div className="box-h bv-toc-h">
          <h3>Порядок сборки</h3>
          <span>{plan.steps.length} {plural(plan.steps.length, ['шаг', 'шага', 'шагов'])}</span>
        </div>
        <button type="button" className="bv-toc-btn" aria-expanded={tocOpen} aria-controls={uid + 'toc'} onClick={() => setTocOpen(!tocOpen)}>
          <span className="bv-toc-k">{cur < 0 ? 'Обзор' : (cur + 1) + ' из ' + plan.steps.length}</span>
          <b>{cur < 0 ? 'Весь щиток' : s?.title}</b>
          <span className="bv-chev" aria-hidden="true" />
        </button>
        <ol id={uid + 'toc'} className="bv-list">
          {item(-1, 'Весь щиток', 'all')}
          {CHAPTERS.map(([name, kinds]) => {
            const inCh = idx.filter(({ x }) => kinds.includes(x.kind));
            if (!inCh.length) return null;
            const plain = inCh.filter(({ x }) => x.kind !== 'line');
            const hasLines = inCh.length > plain.length;
            const lineCur = lines.some(({ i }) => i === cur);
            return (
              <li key={name} className="bv-ch">
                <span className="bv-ch-t">{name}</span>
                <ol>
                  {plain.map(({ x, i }) => item(i, x.title))}
                  {hasLines && (
                    <li>
                      <button type="button" className={cx('bv-it bv-grp', lines[lines.length - 1].i < cur && 'done', lineCur && 'cur')} aria-expanded={showLines} onClick={() => setLinesOpen(!showLines)}>
                        <span className="bv-it-n">{lines[0].i + 1}–{lines[lines.length - 1].i + 1}</span>
                        <span className="bv-it-t">Кабели групп</span>
                        <span className="bv-chev" aria-hidden="true" />
                      </button>
                      {showLines && <ol className="bv-sub">{lines.map(({ x, i }) => item(i, x.title))}</ol>}
                    </li>
                  )}
                </ol>
              </li>
            );
          })}
        </ol>
      </nav>
      <section className="box bv-main" aria-labelledby={uid + 'h'}>
        <div className="box-h bv-head">
          <h3 id={uid + 'h'} className="bv-t" aria-live="polite">
            {cur >= 0 && <span className="bs-no">Шаг <b>{cur + 1}</b> из {plan.steps.length}</span>}
            <span className="bv-tt">{cur < 0 ? 'Весь щиток' : s?.title}</span>
          </h3>
          <div className="bv-nav">
            {cur >= 0 && <Button size="sm" onClick={() => go(cur - 1)}>Назад</Button>}
            {cur < 0
              ? <Button size="sm" variant="primary" onClick={() => go(0)}>Собрать по шагам</Button>
              : cur === last ? <Button size="sm" onClick={() => go(-1)}>К обзору щитка</Button> : <Button size="sm" variant="primary" onClick={() => go(cur + 1)}>Следующий шаг</Button>}
          </div>
        </div>
        <div
          className={cx('bv-pic', !s && 'all')}
          role="region"
          aria-label="Схема щитка, стрелки влево и вправо листают шаги"
          tabIndex={0}
          onKeyDown={onKey}
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={() => { swipe.current = null; }}
        >
          {s
            ? <MountSvg m={plan.m} title={stepTitle(plan, cur)} st={k => partState(plan, cur, k)} view={whole ? undefined : stepView(plan, cur)} />
            : <MountSvg m={plan.m} wide={!desk} title={'Монтажная схема щитка: ' + plan.m.devs.length + ' аппаратов на ' + plan.m.rails.length + ' DIN-рейках, шины N и PE, провода фаз, нуля и защитного проводника'} />}
        </div>
        <div className="bv-keys">
          {s && <Button size="sm" variant="tonal" aria-pressed={whole} onClick={() => setWhole(!whole)}>Показать целиком</Button>}
          {s && <Legend />}
          <WireKey three={a.c.supply === 3} />
        </div>
        <div className="bv-body">{body}</div>
      </section>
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
          <p className="pd-sub">{p.name || 'Без названия'}{p.address ? ', ' + p.address : ''} · Сборка {a.c.sub ? 'подщитка «' + a.c.sub.name + '»' : 'щитка'} по шагам</p>
          <h2>Шаг {i + 1} из {plan.steps.length}. {s.title}</h2>
          <div className="mnt-wrap"><MountSvg m={plan.m} title={stepTitle(plan, i)} st={k => partState(plan, i, k)} view={stepView(plan, i)} /></div>
          <StepText s={s} />
          <Legend />
        </section>
      ))}
    </>
  );
}
