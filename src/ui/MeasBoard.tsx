import { Fragment, useEffect, useRef, useState } from 'react';
import { panelNo } from '../core/boards';
import type { ReactNode } from 'react';
import type { Calc } from '../core/types';
import { fmt, groupNo, plural, screenNo } from '../core/format';
import { ROWLEN } from '../core/norms';
import { railCells, useFitCols } from './railfit';
import { VERDICT, protocolRows } from '../core/protocol';
import type { ProtoRow } from '../core/protocol';
import { cableName, inPoles } from '../core/protection';
import type { Action, MeasField } from '../store/reducer';
import { Err, errAttrs } from './common';
import { mediaMatches } from './media';
import { MEAS_MAX, fieldErr } from '../core/limits';
import { useRawText } from './rawText';
import { Button, IconButton, Kpi, KpiStrip, Meter } from './kit';
import { IconBack, IconChev, IconClose } from './Icons';
import { DevFinder } from './DevFinder';
import { Fold } from './report/Fold';
import { DevFace } from './DevFace';
import { autoIcu } from '../core/devset';
import '../styles/panel-live.css';
import '../styles/kpis.css';

const FIELDS: { f: MeasField; label: string; unit: string; step: number }[] = [
  { f: 'zs', label: 'Петля фаза-нуль', unit: 'Ом', step: 0.01 },
  { f: 'ins', label: 'Изоляция', unit: 'МОм', step: 0.1 },
  { f: 'leak', label: 'Утечка', unit: 'мА', step: 0.1 },
  { f: 'rcd', label: 'Отключение УЗО', unit: 'мс', step: 1 }
];

const STRIP: Record<string, [string, string]> = { in: ['Ввод', 'весь щиток'], uzo: ['УЗО', ''], spd: ['УЗИП', 'перенапряж.'], vr: ['Реле U', 'напряжение'], prio: ['Приор.', 'нагрузка'], rcd: ['', ''], mcb: ['', ''] };

const measText = (r: ProtoRow): string => [
  r.zs === null ? '' : 'петля ' + fmt(r.zs, 2) + ' Ом, ток КЗ ' + fmt(r.ik as number, 0) + ' А из нужных ' + fmt(r.need, 0) + ' А',
  r.ins === null ? '' : 'изоляция ' + fmt(r.ins, 2) + ' МОм',
  r.leak === null ? '' : 'утечка ' + fmt(r.leak, 1) + (r.leakLim > 0 ? ' / ' + fmt(r.leakLim, 1) : '') + ' мА',
  r.rcdT === null ? '' : 'УЗО ' + fmt(r.rcdT, 0) + ' / ' + fmt(r.rcdLim, 0) + ' мс'
].filter(Boolean).join(' · ');

const pillOf = (v: ProtoRow['verdict']): string => (v === 'ok' ? 'ok' : (v === 'bad' ? 'bad' : 'none'));

export function MeasBoard({ open, a, dispatch, children }: { open: boolean; a: Calc; dispatch: (x: Action) => void; children?: ReactNode }) {
  const nos = a.rows.map((_, i) => panelNo(a, groupNo(i)));
  const own = new Set(nos);
  const rows = protocolRows(a).map(r => ({ ...r, no: screenNo(r.no) })).filter(r => own.has(r.no));
  const byNo = new Map(rows.map(r => [r.no, r]));
  const noOf = (lid: string): string => nos[a.rows.findIndex(x => x.l.id === lid)] ?? '';
  const order = a.devs.filter(d => d.lid && byNo.has(noOf(d.lid))).map(d => d.lid as string);
  const firstOpen = order.find(id => byNo.get(noOf(id))?.verdict === 'none') ?? order[0];
  const [pick, setPick] = useState<string | null>(null);
  const [shut, setShut] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setPick(null);
      setShut(false);
    }
  }
  const cur = pick && order.includes(pick) ? pick : (firstOpen ?? null);
  const done = rows.filter(r => r.verdict !== 'none').length;
  const ok = rows.filter(r => r.verdict === 'ok').length;
  const bad = rows.filter(r => r.verdict === 'bad').length;
  const rl = ROWLEN[a.size];
  const [railRef, cols] = useFitCols<HTMLDivElement>(rl, 42, 2);
  const { gapBefore, free } = railCells(a.devs, cols, rl, a.size);
  const x = cur ? a.rows.find(y => y.l.id === cur) : undefined;
  const r = cur ? byNo.get(noOf(cur)) : undefined;
  const at = cur ? order.indexOf(cur) : -1;
  const raw = useRawText();
  const typed = (f: MeasField): string => (x ? raw.shown(x.l.id + f, x.l.meas?.[f]) : '');
  const wantFocus = useRef(false);
  useEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    document.querySelector<HTMLInputElement>('.pm-in input')?.focus();
  }, [cur]);
  const choose = (id: string) => {
    setPick(id);
    setShut(false);
  };
  const hide = () => {
    setShut(true);
    document.querySelector<HTMLElement>('.pmb-dev.sel')?.focus({ preventScroll: true });
  };
  const go = (k: number, focus = false) => {
    wantFocus.current = focus;
    choose(order[k]);
    requestAnimationFrame(() => {
      const el = document.querySelector('.pmb-dev.sel');
      if (el && 'scrollIntoView' in el) (el as HTMLElement).scrollIntoView({ block: 'nearest', behavior: mediaMatches('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth' });
    });
  };
  const nextOpen = at >= 0 ? [...order.slice(at + 1), ...order.slice(0, at)].find(id => byNo.get(noOf(id))?.verdict === 'none') : undefined;
  const onEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const all = Array.from(document.querySelectorAll<HTMLInputElement>('.pm-in input'));
    const k = all.indexOf(e.currentTarget);
    if (k >= 0 && k < all.length - 1) all[k + 1].focus();
    else if (at < order.length - 1) go(at + 1, true);
  };
  const hint = (f: MeasField): string => {
    if (!x) return '';
    if (f === 'zs') return 'до ' + fmt(230 / x.r.ikNeed, 2);
    if (f === 'ins') return 'от 0,5';
    if (f === 'leak') return x.r.leakLim > 0 ? 'до ' + fmt(x.r.leakLim, 1) : '';
    return 'до ' + fmt(x.r.rcdLim, 0);
  };
  const fit = (f: MeasField): boolean | null => {
    if (!x) return null;
    const r = x.r;
    if (f === 'zs') return r.zsMeas === null ? null : r.ik >= r.ikNeed;
    if (f === 'ins') return r.insMeas === null ? null : r.insMeas >= 0.5;
    if (f === 'leak') return r.leakMeas === null || !(r.leakLim > 0) ? null : r.leakMeas <= r.leakLim;
    return r.rcdMeas === null ? null : r.rcdMeas <= r.rcdLim;
  };
  const tone = bad ? 'bad' : (done === rows.length ? 'ok' : 'none');
  const plate = (key: string) => <div key={key} className="pmb-dev pmb-free" aria-hidden="true" />;
  return (
    <div className="mb">
      {rows.length === 0 && <p className="muted">Добавьте группы с приборами, они появятся здесь.</p>}
      {rows.length > 0 && (
        <>
          <KpiStrip label="Итог замеров" className="pmb-top">
            <Kpi label="Измерено" value={done} unit={'из ' + rows.length + ' ' + plural(rows.length, ['группы', 'групп', 'групп'])} tone={tone === 'ok' ? 'ok' : undefined} sub={bad ? <em>Не соответствуют: {bad}</em> : (done === rows.length ? 'Все группы измерены' : 'Осталось ' + (rows.length - done))} meter={<Meter done={done} total={rows.length} tone={tone} label={'Измерено ' + done + ' из ' + rows.length} />} />
            <Kpi label={<><i className="pmb-sw v-ok" aria-hidden="true" />Соответствуют</>} value={ok} sub="рычажок зелёный" />
            <Kpi label={<><i className="pmb-sw v-bad" aria-hidden="true" />Не соответствуют</>} value={bad} tone={bad ? 'bad' : undefined} sub={bad ? 'рычажок красный, проверьте группы' : 'нарушений по замерам нет'} />
            <Kpi label={<><i className="pmb-sw v-none" aria-hidden="true" />Не измерено</>} value={rows.length - done} sub={rows.length - done ? 'рычажок серый' : 'все группы с замерами'} />
          </KpiStrip>
          <DevFinder a={a} lines onPick={i => { const k = order.indexOf(a.devs[i].lid ?? ''); if (k >= 0) go(k, true); }} />
          <div className="pmb-box">
            <div className="pmb-rail" ref={railRef} data-rc={cols} style={{ ['--rc' as string]: cols }}>
              {a.devs.map((d, i) => {
                const gaps = Array.from({ length: gapBefore[i] }, (_, g) => plate('g' + i + '-' + g));
                const style = { gridColumn: 'span ' + d.mod };
                if (!d.lid) {
                  return (
                    <Fragment key={d.kind + i}>
                      {gaps}
                      <div className={'pmb-dev k-' + d.kind} style={style} data-tip={screenNo(d.title)}>
                        <span className="pmb-strip"><b>{STRIP[d.kind][0]}</b><span>{d.kind === 'uzo' ? d.zone : STRIP[d.kind][1]}</span></span>
                        <span className="pmb-face"><DevFace d={d} sub={d.kind === 'in' ? inPoles(a.c) : screenNo(d.sub)} dead={false} ty={d.kind === 'uzo' ? a.uzos.find(z => z.zone === d.zone)?.rt : undefined} icu={d.kind === 'in' ? autoIcu(a.c.zs) : null} /></span>
                      </div>
                    </Fragment>
                  );
                }
                const lid = d.lid;
                const no = noOf(lid);
                const pr = byNo.get(no);
                const name = a.rows.find(y => y.l.id === lid)?.l.name.trim() || 'Без названия';
                if (!pr) return <Fragment key={lid}>{gaps}</Fragment>;
                return (
                  <Fragment key={lid}>
                    {gaps}
                    <button
                      type="button"
                      className={'pmb-dev k-' + d.kind + ' v-' + pr.verdict + (cur === lid ? ' sel' : '')}
                      style={style}
                      aria-pressed={cur === lid}
                      data-tip={no + ' ' + name}
                      onClick={() => choose(lid)}
                    >
                      <span className="pmb-strip"><b>{no}{pr.verdict !== 'none' && <i className="pmb-mark" aria-hidden="true">{pr.verdict === 'ok' ? '✓' : '✕'}</i>}</b>{d.mod > 1 && <>{' '}<span>{name}</span></>}</span>{' '}
                      <span className="pmb-face"><DevFace d={d} sub={d.kind === 'rcd' ? (d.ma ?? '') + 'мА' : ''} dead={false} ty={d.kind === 'rcd' ? a.rows.find(y => y.l.id === lid)?.r.rcdT : undefined} icu={d.kind === 'mcb' || d.kind === 'rcd' ? (a.rows.find(y => y.l.id === lid)?.r.icu ?? autoIcu(a.c.zs)) : null} /></span>
                      <span className="vh">{'. ' + no + ' ' + name + ', ' + d.label + ', ' + VERDICT[pr.verdict]}</span>
                    </button>
                  </Fragment>
                );
              })}
              {Array.from({ length: free }, (_, i) => plate('f' + i))}
            </div>
          </div>
        </>
      )}
      {x && r && (
        <section className={'pm ' + r.verdict + (shut ? ' shut' : '')} aria-label={'Замеры ' + r.no}>
          <div className="pm-head">
            <span className="no">{r.no}</span>
            <span className="pm-name">{r.name}</span>
            <span className={'pill ' + pillOf(r.verdict)}>{VERDICT[r.verdict]}</span>
            <IconButton className="pm-x" label="Скрыть замеры группы" onClick={hide}><IconClose /></IconButton>
          </div>
          <div className="pm-prot">
            <b className="mono">{r.prot}</b>
            <span className="mono">{x.r.In ? cableName(x.r) : ''}</span>
            {x.l.zone?.trim() && <span className="pm-where">{x.l.zone.trim()}</span>}
          </div>
          <div className="pm-in">
            {FIELDS.filter(fd => fd.f !== 'rcd' || x.r.rcd).map(fd => (
              <label key={fd.f} className="f">
                <span className="lbl">{fd.label}, {fd.unit}{hint(fd.f) && <span className="pm-lim"> · {hint(fd.f)}</span>}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  min={0}
                  step={fd.step}
                  aria-label={r.no + ': ' + fd.label + ', ' + fd.unit}
                  enterKeyHint="next"
                  onKeyDown={onEnter}
                  {...errAttrs(fieldErr(fd.f, typed(fd.f)), 'e-pm-' + fd.f)}
                  value={typed(fd.f)}
                  onChange={e => {
                    setPick(x.l.id);
                    raw.typed(x.l.id + fd.f, e.target.value, fd.f, MEAS_MAX, value => dispatch({ t: 'lineMeas', id: x.l.id, field: fd.f, value }));
                  }}
                />
                <Err e={fieldErr(fd.f, typed(fd.f))} id={'e-pm-' + fd.f} />
                {String((x.l.meas ?? {})[fd.f] ?? '').trim() !== '' && hint(fd.f) && <small className={'pm-norm' + (fit(fd.f) === true ? ' ok' : (fit(fd.f) === false ? ' bad' : ''))}>{fit(fd.f) === true ? 'В норме, ' : (fit(fd.f) === false ? 'Не в норме, нужно ' : 'Норма ')}{hint(fd.f)}</small>}
              </label>
            ))}
          </div>
          <div className="pm-note">
            {r.zs !== null && <span>Ток КЗ {fmt(r.ik as number, 0)} А, нужно не меньше {fmt(r.need, 0)} А</span>}
            {r.leak !== null && r.leakLim > 0 && <span>Утечка до {fmt(r.leakLim, 1)} мА</span>}
            {r.rcdT !== null && <span>УЗО до {fmt(r.rcdLim, 0)} мс</span>}
          </div>
          {x.r.measTip && <p className="pm-tip" role="note"><b>Замер расходится с расчётом</b>{x.r.measTip}</p>}
          <div className="pm-nav">
            {at > 0 && <Button onClick={() => go(at - 1)}><IconBack />Назад: {noOf(order[at - 1])}</Button>}
            {at < order.length - 1 && <Button variant="primary" onClick={() => go(at + 1)}>Дальше: {noOf(order[at + 1])}<IconChev /></Button>}
          </div>
          {nextOpen && nextOpen !== order[at + 1] && (
            <Button size="sm" variant="tonal" className="pm-skip" onClick={() => go(order.indexOf(nextOpen), true)}>К неизмеренной: {noOf(nextOpen)}</Button>
          )}
          {done < 3 && <p className="pm-kb muted"><span className="pm-kb-t">Кнопка «Далее» на клавиатуре</span><span className="pm-kb-d">Enter</span> переходит к следующему полю, после последнего к следующей группе.</p>}
        </section>
      )}
      {rows.length > 0 && (
        <Fold on title="Результаты списком" value={done + ' из ' + rows.length}>
          <ul className="ms-list">
            {rows.map(row => {
              const lid = a.rows[nos.indexOf(row.no)]?.l.id;
              const k = lid ? order.indexOf(lid) : -1;
              return (
                <li key={row.no}>
                  <button type="button" className={'ms-r' + (lid === cur ? ' sel' : '')} aria-pressed={lid === cur} disabled={k < 0} onClick={() => go(k, true)}>
                    <span className="ms-no">{row.no}</span>
                    <span className="ms-main">
                      <b>{row.prot}</b>
                      <small>{measText(row) || row.name}</small>
                    </span>
                    <span className={'pill ' + pillOf(row.verdict)}>{VERDICT[row.verdict]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Fold>
      )}
      {children}
    </div>
  );
}
