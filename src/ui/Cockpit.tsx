import type { JSX } from 'react';
import { memo, useState } from 'react';
import type { Calc, Project } from '../core/types';
import type { CheckFix } from '../core/checks';
import type { StageAct, StageCtx } from '../core/stage';
import type { Todo, TodoKind } from '../core/todo';
import '../styles/cockpit.css';
import { NB, fmt, groupNo, plural } from '../core/format';
import { inOf } from '../core/protection';
import { STAGES, showsStage, stageNext, stageOf } from '../core/stage';
import { pulse, todoList } from '../core/todo';
import { allocState } from './Totals';
import { FIX_LABEL } from './Checks';
import { IconChev, IconInfo, IconPanel, IconPlus, IconStBad, IconStOk, IconStWarn } from './Icons';
import { ArmButton, Sheet } from './common';
import { Button } from './kit';
import { StageBar } from './StageBar';
import { whenLabel } from '../core/recent';
import { useNow } from './now';

const KIND_IC: Record<TodoKind, JSX.Element> = { bad: <IconStBad />, warn: <IconStWarn />, tip: <IconInfo /> };
const KIND_NAME: Record<TodoKind, string> = { bad: 'Нарушение', warn: 'Замечание', tip: 'Совет' };

const count = (n: number, w: [string, string, string]): string => n + NB + plural(n, w);
const kw = (v: number): string => fmt(v, 1).replace(/,0$/, '');
const ctxOf = (a: Calc): StageCtx => ({ live: a.rows.filter(x => !x.r.empty).length, bad: a.rows.filter(x => !x.r.empty && x.r.status === 'bad').length });
const shortName = (s: string): string => s.split(' ')[0];

function Ring({ pct, k }: { pct: number; k: 'ok' | 'warn' | 'bad' }) {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <span className={'cp-ring ' + k} aria-hidden="true">
      <svg viewBox="0 0 48 48">
        <circle className="cp-ring-t" cx="24" cy="24" r="20" pathLength="100" />
        <circle className="cp-ring-v" cx="24" cy="24" r="20" pathLength="100" strokeDasharray={v + ' 100'} transform="rotate(-90 24 24)" />
      </svg>
      <b className="mono">{Math.round(pct)}<small>%</small></b>
    </span>
  );
}

export function TodoItems({ list, a, onGroup, onFix }: { list: Todo[]; a: Calc; onGroup: (id: string) => void; onFix: (f: CheckFix) => void }) {
  const no = (id: string): string => groupNo(a.rows.findIndex(x => x.l.id === id));
  return (
    <ol className="td-l">
      {list.map((x, i) => {
        const own = x.k !== 'tip' && x.title !== 'Щиток' && x.groups.length === 1;
        return (
          <li key={i} className={'td ' + x.k}>
            <span className={'td-ic ' + x.k}>{KIND_IC[x.k]}<span className="vh">{KIND_NAME[x.k]}: </span></span>
            <span className="td-b">
              {own ? <button type="button" className="td-t" onClick={() => onGroup(x.groups[0])}>{x.title}</button> : <span className="td-t">{x.title}</span>}
              {x.text && <span className="td-s">{x.text}</span>}
              {!own && x.groups.length > 0 && (
                <span className="td-g" role="group" aria-label="Группы">
                  {x.groups.map(id => <button key={id} type="button" className="td-n mono" aria-label={'Группа ' + no(id)} onClick={() => onGroup(id)}>{no(id)}</button>)}
                </span>
              )}
              {x.fix && <Button size="sm" variant="tonal" onClick={() => onFix(x.fix as CheckFix)}>{FIX_LABEL[x.fix]}</Button>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const toneOf = (list: Todo[]): string => (list.some(x => x.k === 'bad') ? 'bad' : list.some(x => x.k === 'warn') ? 'warn' : 'none');

export const TodoBox = memo(function TodoBox({ a, onGroup, onFix }: { a: Calc; onGroup: (id: string) => void; onFix: (f: CheckFix) => void }) {
  const list = todoList(a);
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, 3);
  const rest = list.length - shown.length;
  return (
    <section className="box todo" aria-labelledby="todo-h">
      <div className="box-h">
        <h2 id="todo-h">Что сделать</h2>
        {list.length > 0 && <span className={'pill ' + toneOf(list)}>{list.length}<span className="vh"> {plural(list.length, ['пункт', 'пункта', 'пунктов'])}</span></span>}
        <span className="note td-ord">сначала важное</span>
      </div>
      {list.length ? (
        <>
          <TodoItems list={shown} a={a} onGroup={onGroup} onFix={onFix} />
          {(rest > 0 || all) && list.length > 3 && (
            <button type="button" className="td-more" aria-expanded={all} onClick={() => setAll(v => !v)}>
              <span>{all ? 'Свернуть' : 'Ещё ' + rest + ': ' + list.slice(3).map(x => x.title).join(', ')}</span>
              <IconChev />
            </button>
          )}
        </>
      ) : <p className="note td-clean"><span className="st ok"><IconStOk /></span>Нарушений и советов нет.</p>}
    </section>
  );
});

export function TodoSheet({ open, onClose, a, onGroup, onFix }: { open: boolean; onClose: () => void; a: Calc; onGroup: (id: string) => void; onFix: (f: CheckFix) => void }) {
  const list = todoList(a);
  const go = (id: string) => { onClose(); onGroup(id); };
  const fix = (f: CheckFix) => { onClose(); onFix(f); };
  return (
    <Sheet open={open} onClose={onClose} title="Что сделать" kind="dialog" sub={list.length ? 'Сначала нарушения, затем замечания и советы' : undefined}>
      {list.length ? <TodoItems list={list} a={a} onGroup={go} onFix={fix} /> : <p className="note td-clean"><span className="st ok"><IconStOk /></span>Нарушений и советов нет.</p>}
    </Sheet>
  );
}

export const ProjectStrip = memo(function ProjectStrip({ p, a, onAct, onNet, onNew, onBlank }: {
  p: Project;
  a: Calc;
  onAct: (x: StageAct) => void;
  onNet: () => void;
  onNew?: () => void;
  onBlank: () => void;
}) {
  const n = stageOf(p);
  const { next, act } = stageNext(n, ctxOf(a));
  const s = pulse(a);
  const st = allocState(a);
  const three = a.c.supply === 3;
  const house = p.cfg.obj === 'house';
  return (
    <section className="cp" aria-label="Сводка проекта" data-tour="summary">
      <div className="cp-c cp-stage">
        {showsStage(p) ? (
          <>
            <span className="cp-k" id="cp-stage-k">Этап проекта</span>
            <ol className="cp-steps" aria-labelledby="cp-stage-k" data-stage={n}>
              {STAGES.map((x, i) => (
                <li key={x.name} className={i < n ? 'done' : (i === n ? 'cur' : undefined)} aria-current={i === n ? 'step' : undefined}>
                  <i aria-hidden="true" /><span>{shortName(x.name)}</span>
                </li>
              ))}
            </ol>
            <div className="cp-next">
              <p><b>Следующий шаг.</b> {next}</p>
              {act && <Button variant="tonal" size="sm" onClick={() => onAct(act)}>{act.label}</Button>}
            </div>
          </>
        ) : (
          <>
            <span className="cp-k">Пример</span>
            <p className="cp-sample">{house ? 'Пример частного дома на этапе приёмки: замеры, акты и смета уже заполнены. Нажмите на группу, чтобы изменить её' : 'Пример двухкомнатной квартиры. Нажмите на группу, чтобы изменить её'}</p>
            <div className="cp-next">
              {onNew && <Button size="sm" variant="primary" className="sample-new" onClick={onNew}><IconPlus />Создать свой проект</Button>}
              {!house && <ArmButton link className="js-blank" label="Начать с нуля" onRun={onBlank} />}
            </div>
          </>
        )}
      </div>
      <button type="button" className="cp-c cp-pow" onClick={onNet}>
        <span className="cp-k">Мощность</span>
        <span className="cp-row">
          <Ring pct={s.pct} k={st.k} />
          <span className="cp-v">
            <span className="cp-big mono">{fmt(a.P / 1000, 1)}<small>из {kw(a.c.alloc)}{NB}кВт</small></span>
            <span className={'cp-s' + (s.spare < 0 ? ' bad' : '')}>{a.P <= 0 ? 'Нет нагрузки' : s.spare < 0 ? 'больше выделенной на ' + kw(-s.spare) + NB + 'кВт' : 'запас ' + kw(s.spare) + NB + 'кВт'}</span>
          </span>
        </span>
        <span className="vh">. Изменить выделенную мощность</span>
      </button>
      <div className="cp-c">
        <span className="cp-k">{three ? 'Ток самой загруженной фазы' : 'Ток ввода'}</span>
        <span className="cp-big mono">{fmt(a.Itot, 1)}<small>А</small></span>
        <span className="cp-s">вводной <b className={'mono' + (!a.inIn && a.P > 0 ? ' bad' : '')}>{inOf(a)}</b> · {three ? '3 фазы' : '1 фаза'}</span>
        <span className="track" aria-hidden="true"><i className={s.inPct > 90 ? 'warn' : ''} style={{ transform: 'scaleX(' + Math.min(100, s.inPct) / 100 + ')' }} /></span>
      </div>
      <div className="cp-c">
        <span className="cp-k">Проверки по нормам</span>
        <span className={'cp-big mono' + (s.bad ? ' bad' : '')}>
          <span className={'st ' + (s.bad ? 'bad' : 'ok')} aria-hidden="true">{s.bad ? <IconStBad /> : <IconStOk />}</span>
          {s.bad}<small>{plural(s.bad, ['нарушение', 'нарушения', 'нарушений'])}</small>
        </span>
        <span className="cp-s">{[s.warn ? count(s.warn, ['замечание', 'замечания', 'замечаний']) : '', s.tips ? count(s.tips, ['совет', 'совета', 'советов']) : '', 'ТКП 339-2022'].filter(Boolean).join(' · ')}</span>
      </div>
    </section>
  );
});

export const HomeCard = memo(function HomeCard({ p, a, onNet, onStage, onAct, onPanel, onTodo }: {
  p: Project;
  a: Calc;
  onNet: () => void;
  onStage: (n: number) => void;
  onAct: (x: StageAct) => void;
  onPanel: () => void;
  onTodo: () => void;
}) {
  const now = useNow();
  const n = stageOf(p);
  const ctx = ctxOf(a);
  const { next, act } = stageNext(n, ctx);
  const s = pulse(a);
  const st = allocState(a);
  const list = todoList(a);
  const three = a.c.supply === 3;
  const staged = showsStage(p);
  return (
    <>
      <section className="hc" aria-label="Сводка проекта" data-tour="summary">
        {staged && (
          <div className="hc-st">
            <StageBar n={n} ctx={ctx} sentAt={p.sent ? whenLabel(p.sent.at, now) : undefined} onStage={onStage} onAct={onAct} />
            <span className="hc-dots" aria-hidden="true">{STAGES.map((_, i) => <i key={i} className={i <= n ? 'on' : undefined} />)}</span>
            <span className="hc-of">{n + 1} из {STAGES.length}</span>
          </div>
        )}
        <button type="button" className="hc-nums" onClick={onNet}>
          <span className="vh">Итоги, открыть параметры сети. </span>
          <span className="hc-n"><span className="hc-k">Расчётная</span><b className="mono">{fmt(a.P / 1000, 1)}<small>кВт</small></b></span>
          <span className="hc-n"><span className="hc-k">{three ? 'Макс. фаза' : 'Ток ввода'}</span><b className="mono">{fmt(a.Itot, 1)}<small>А</small></b></span>
          <span className="hc-n"><span className="hc-k">Вводной</span><b className={'mono' + (!a.inIn && a.P > 0 ? ' bad' : '')}>{a.inIn ? 'C' + a.inIn : '—'}</b></span>
          <span className="track" aria-hidden="true"><i className={st.k === 'ok' ? '' : st.k} style={{ transform: 'scaleX(' + Math.min(100, st.pct) / 100 + ')' }} /></span>
          <span className="hc-of2">{Math.round(st.pct)} % от выделенных {kw(a.c.alloc)}{NB}кВт{a.P > 0 ? (s.spare < 0 ? ' · больше на ' + kw(-s.spare) : ' · запас ' + kw(s.spare)) + NB + 'кВт' : ''}</span>
        </button>
        {staged && (
          <div className="hc-next">
            <p><span className="vh">Следующий шаг: </span>{next}</p>
            {act && <Button variant="tonal" className="hc-go" onClick={() => onAct(act)}>{act.label}</Button>}
          </div>
        )}
      </section>
      <div className="hc-pair">
        <button type="button" className="hc-b" onClick={onPanel}><IconPanel /><span className="hc-bt">Щиток</span><span className="hc-bm mono">{a.size}{NB}мод.</span></button>
        <button type="button" className="hc-b" onClick={onTodo}>
          <span className={'st ' + (s.bad ? 'bad' : s.warn ? 'warn' : list.length ? 'warn' : 'ok')} aria-hidden="true">{s.bad ? <IconStBad /> : list.length ? <IconInfo /> : <IconStOk />}</span>
          <span className="hc-bt">Что сделать</span>
          {list.length > 0 && <span className={'pill ' + toneOf(list)}>{list.length}</span>}
          <span className="vh">{list.length ? ': ' + count(list.length, ['пункт', 'пункта', 'пунктов']) : ': нарушений и советов нет'}</span>
        </button>
      </div>
    </>
  );
});
