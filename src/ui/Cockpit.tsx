import type { JSX, ReactNode } from 'react';
import { memo, useState } from 'react';
import type { Calc, Project } from '../core/types';
import type { CheckFix } from '../core/checks';
import type { StageAct } from '../core/stage';
import type { Todo, TodoKind } from '../core/todo';
import '../styles/cockpit.css';
import { NB, fmt, groupNo, plural } from '../core/format';
import { inOf } from '../core/protection';
import { STAGES, showsStage, stageNext, stageOf } from '../core/stage';
import { pulse, stageCtx, todoList } from '../core/todo';
import { waitInfo } from '../core/nudge';
import { allocState } from './Totals';
import { FIX_LABEL } from './Checks';
import { IconChev, IconInfo, IconPanel, IconPlus, IconStBad, IconStOk, IconStWarn } from './Icons';
import { ArmButton, Sheet } from './common';
import { Button, KpiCell, KpiStrip } from './kit';
import { StageBar } from './StageBar';
import { whenLabel } from '../core/recent';
import { useNow } from './now';
import '../styles/kpis.css';

const KIND_IC: Record<TodoKind, JSX.Element> = { bad: <IconStBad />, warn: <IconStWarn />, tip: <IconInfo /> };
const KIND_NAME: Record<TodoKind, string> = { bad: 'Нарушение', warn: 'Замечание', tip: 'Совет' };

const CHECKS: { k: TodoKind; of: 'bad' | 'warn' | 'tips'; w: [string, string, string] }[] = [
  { k: 'bad', of: 'bad', w: ['нарушение', 'нарушения', 'нарушений'] },
  { k: 'warn', of: 'warn', w: ['замечание', 'замечания', 'замечаний'] },
  { k: 'tip', of: 'tips', w: ['совет', 'совета', 'советов'] }
];

const count = (n: number, w: [string, string, string]): string => n + NB + plural(n, w);
const kw = (v: number): string => fmt(v, 1).replace(/,0$/, '');

type Tone = '' | 'warn' | 'bad';

function Scale({ label, value, unit, pct, tone, left, right }: { label: string; value: string; unit: string; pct: number; tone: Tone; left: ReactNode; right: ReactNode }) {
  return (
    <>
      <span className="cp-h"><span className="cp-k">{label}</span> <span className="cp-v"><b>{value}</b> {unit}</span></span>
      <span className="track" aria-hidden="true"><i className={tone || undefined} style={{ transform: 'scaleX(' + Math.max(0, Math.min(100, pct)) / 100 + ')' }} /></span>
      <span className="ks-s cp-s"><span>{left}</span> <span>{right}</span></span>
    </>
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

export const ProjectStrip = memo(function ProjectStrip({ p, a, onAct, onNet, onTodo, onNew, onBlank }: {
  p: Project;
  a: Calc;
  onAct: (x: StageAct) => void;
  onNet: () => void;
  onTodo?: () => void;
  onNew?: () => void;
  onBlank: () => void;
}) {
  const n = stageOf(p);
  const now = useNow();
  const { next, act } = stageNext(n, stageCtx(a, waitInfo(p, now)));
  const s = pulse(a);
  const st = allocState(a);
  const three = a.c.supply === 3;
  const house = p.cfg.obj === 'house';
  const spareIn = a.inIn ? a.inIn - a.Itot : 0;
  const inTone: Tone = s.inPct > 100 ? 'bad' : s.inPct > 90 ? 'warn' : '';
  const checks = (
    <>
      <span className="cp-k">Проверки по нормам</span>
      <span className="cp-checks">
        {CHECKS.map(x => <span key={x.k} className={s[x.of] ? 'n-' + x.k : 'zero'}><b>{s[x.of]}</b> <small>{plural(s[x.of], x.w)}</small></span>)}
      </span>
    </>
  );
  return (
    <KpiStrip label="Сводка проекта" className="cp" data-tour="summary">
      <KpiCell className="cp-stage">
        {showsStage(p) ? (
          <>
            <span className="cp-h" aria-hidden="true"><b className="cp-now">{STAGES[n].name}</b><span className="ks-k">этап {n + 1} из {STAGES.length}</span></span>
            <ol className="cp-steps" aria-label="Этап проекта" data-stage={n}>
              {STAGES.map((x, i) => (
                <li key={x.name} className={i < n ? 'done' : (i === n ? 'cur' : undefined)} aria-current={i === n ? 'step' : undefined}>
                  <i aria-hidden="true" /><span className="vh">{x.name}</span>
                </li>
              ))}
            </ol>
            <div className="cp-next">
              <p><span className="vh">Следующий шаг: </span>{next}</p>
              {act && <Button variant="tonal" size="sm" onClick={() => onAct(act)}>{act.label}</Button>}
            </div>
          </>
        ) : (
          <>
            <span className="ks-k">Пример</span>
            <p className="cp-sample">{house ? 'Пример частного дома на этапе приёмки: замеры, акты и смета уже заполнены. Нажмите на группу, чтобы изменить её' : 'Пример двухкомнатной квартиры. Нажмите на группу, чтобы изменить её'}</p>
            <div className="cp-next">
              {onNew && <Button size="sm" variant="primary" className="sample-new" onClick={onNew}><IconPlus />Создать свой проект</Button>}
              {!house && <ArmButton link className="js-blank" label="Начать с нуля" onRun={onBlank} />}
            </div>
          </>
        )}
      </KpiCell>
      <button type="button" className="ks-c" onClick={onNet}>
        <Scale
          label="Мощность"
          value={fmt(a.P / 1000, 1)}
          unit="кВт"
          pct={s.pct}
          tone={st.k === 'ok' ? '' : st.k}
          left={a.P <= 0 ? 'Нет нагрузки' : s.spare < 0 ? <em>больше выделенной на {kw(-s.spare) + NB}кВт</em> : 'запас ' + kw(s.spare) + NB + 'кВт'}
          right={'выделено ' + kw(a.c.alloc) + NB + 'кВт'}
        />
        <span className="vh">. Изменить выделенную мощность</span>
      </button>
      <KpiCell>
        <Scale
          label={three ? 'Ток самой загруженной фазы' : 'Ток ввода'}
          value={fmt(a.Itot, 1)}
          unit="А"
          pct={s.inPct}
          tone={inTone}
          left={!a.inIn ? '' : spareIn < 0 ? <em>больше вводного на {fmt(-spareIn, 1) + NB}А</em> : 'запас ' + fmt(spareIn, 1) + NB + 'А'}
          right={<>вводной <span className={!a.inIn && a.P > 0 ? 'bad' : undefined}>{inOf(a)}</span></>}
        />
      </KpiCell>
      {onTodo ? <button type="button" className="ks-c" onClick={onTodo}>{checks}<span className="vh">. Открыть «Что сделать»</span></button> : <KpiCell>{checks}</KpiCell>}
    </KpiStrip>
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
  const ctx = stageCtx(a, waitInfo(p, now));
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
