import { useId } from 'react';
import { numbered } from '../core/boards';
import type { Calc, Project } from '../core/types';
import type { CallLine, CallSym } from '../core/callout';
import { CALL_CAUSES, CALL_MARKS, CALL_STEPS, CALL_SYMS, callVerdict } from '../core/callout';
import { DATE_MAX, DATE_MIN, fieldErr } from '../core/limits';
import { screenNo } from '../core/format';
import { protFull } from '../core/protection';
import type { Action } from '../store/reducer';
import { ArmButton, Err, Seg, Sheet, errAttrs } from './common';
import { ChoiceField, Empty, SecTitle } from './fields';
import { IconAlert, IconDone } from './Icons';
import type { PrintMode } from './WorkSheet';
import { Button } from './kit';
import '../styles/service.css';
import { toastBack } from './toast';

const pillK = (k: string): string => (k === 'none' ? 'warn' : k === 'found' ? 'bad' : 'ok');

export function CallSheet({ open, onClose, p, a, dispatch, onPrint }: { open: boolean; onClose: () => void; p: Project; a: Calc; dispatch: (x: Action) => void; onPrint: (m: PrintMode) => void }) {
  const uid = useId();
  const c = p.call;
  const sym: CallSym = c?.sym ?? 'rcd';
  const v = callVerdict(c, a);
  const set = (id: string, field: keyof CallLine) => (value: string) => dispatch({ t: 'callLine', id, field, value });
  const causes = CALL_CAUSES.filter(x => x.sym.includes(sym));
  return (
    <Sheet open={open} onClose={onClose} title="Поиск неисправности" sub={p.name || 'Без названия'} footer={(
      <>
        <span className="foot-st" role="status">{v.label}</span>
        <Button onClick={onClose}>Готово</Button>
        <Button variant="primary" disabled={v.status === 'none'} onClick={() => onPrint('call')}>Печать заключения</Button>
      </>
    )} tip="Работа по вызову: что отключается, проверка групп по одной, замеры изоляции и утечки, найденная причина и заключение для заказчика. Группы берутся из проекта: внесите щиток как есть.">
      <div className="cl">
        <div className={'ow-head k-' + v.status}>
          <span className={'pill ' + pillK(v.status)}>{v.label}</span>
          <span className="muted">{v.total ? 'Проверено групп: ' + v.checked + ' из ' + v.total : 'В проекте нет групп'}</span>
        </div>
        <div className="ow-form">
          <ChoiceField<string> name={uid + 'sym'} label="Что случилось" value={sym} items={CALL_SYMS} onChange={x => dispatch({ t: 'callSym', sym: x as CallSym })} />
          <label className="f cl-date">
            <span className="lbl">Дата вызова</span>
            <input type="date" min={DATE_MIN} max={DATE_MAX} value={c?.date ?? ''} onChange={e => dispatch({ t: 'callText', field: 'date', value: e.target.value })} />
          </label>
        </div>
        <details className="cl-how" open>
          <summary>Как искать</summary>
          <ol>{CALL_STEPS[sym].map(s => <li key={s}>{s}</li>)}</ol>
        </details>
        <SecTitle tipLabel="Как отмечать группы" tip="После каждой проверки отметьте результат группы. Изоляцию меряйте мегаомметром на отключённой группе, утечку токовыми клещами на L и N вместе.">Группы щитка</SecTitle>
        {!a.rows.length ? (
          <Empty>В проекте нет групп. Внесите группы щитка как есть: «Добавить» в списке групп, помещение и автомат, тогда их можно проверять по одной.</Empty>
        ) : (
          <ul className="cl-list" aria-label="Группы щитка">
            {numbered(a).map(({ x, no }) => {
              const g = c?.lines?.[x.l.id] ?? {};
              const insErr = fieldErr('ins', g.ins);
              const leakErr = fieldErr('leak', g.leak);
              const leakOn = sym === 'rcd' && x.r.rcd;
              return (
                <li key={x.l.id} className={'cl-g' + (g.m ? ' m-' + g.m : '')}>
                  <div className="cl-gh">
                    <span className="cl-no">{no}</span>
                    <span className="cl-nm"><b>{x.l.name.trim() || 'Группа'}</b><small>{[(x.l.zone ?? '').trim(), x.r.In ? protFull(x.r) : ''].filter(Boolean).join(' · ') || 'без помещения'}</small></span>
                  </div>
                  <Seg<string> name={uid + 'm' + x.l.id} label={'Результат проверки группы ' + no} value={g.m ?? ''} items={CALL_MARKS[sym]} onChange={set(x.l.id, 'm')} />
                  {g.m === 'app' && (
                    <label className="f">
                      <span className="lbl">С каким прибором</span>
                      <input type="text" maxLength={60} autoComplete="off" placeholder="например, бойлер" value={g.app ?? ''} onChange={e => set(x.l.id, 'app')(e.target.value)} />
                    </label>
                  )}
                  {sym !== 'off' && (
                    <div className="ow-nums">
                      <label className="f">
                        <span className="lbl">Изоляция, МОм</span>
                        <input type="text" inputMode="decimal" maxLength={8} autoComplete="off" placeholder="не мерили" {...errAttrs(insErr, uid + 'ei' + x.l.id)} value={g.ins ?? ''} onChange={e => set(x.l.id, 'ins')(e.target.value)} />
                        <Err e={insErr} id={uid + 'ei' + x.l.id} />
                      </label>
                      {leakOn && (
                        <label className="f">
                          <span className="lbl">Утечка, мА</span>
                          <input type="text" inputMode="decimal" maxLength={8} autoComplete="off" placeholder="не мерили" {...errAttrs(leakErr, uid + 'el' + x.l.id)} value={g.leak ?? ''} onChange={e => set(x.l.id, 'leak')(e.target.value)} />
                          <Err e={leakErr} id={uid + 'el' + x.l.id} />
                        </label>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <fieldset className="ow-signs cl-causes">
          <legend className="lbl">Что нашли</legend>
          {causes.map(x => (
            <label key={x.id}>
              <input type="checkbox" checked={!!c?.causes?.includes(x.id)} onChange={e => dispatch({ t: 'callCause', id: x.id, on: e.target.checked })} />
              <span>{x.text}</span>
            </label>
          ))}
        </fieldset>
        <label className="f">
          <span className="lbl">Что сделано и что посоветовали</span>
          <textarea rows={3} maxLength={1000} placeholder="Например: заменён ТЭН водонагревателя, коробка на балконе просушена и загерметизирована" value={c?.done ?? ''} onChange={e => dispatch({ t: 'callText', field: 'done', value: e.target.value })} />
        </label>
        {v.findings.length > 0 && (
          <>
            <h3 className="sec-t">Вывод</h3>
            <ul className="ow-list">
              {v.findings.map(f => (
                <li key={f.id} className={'ow-f k-' + f.k}>
                  {f.k === 'ok' ? <IconDone className="ow-i" /> : <IconAlert className="ow-i" />}
                  <div>
                    <b>{screenNo(f.title)}</b>
                    <p>{f.text}</p>
                    {f.ref && <small>{f.ref}</small>}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {c && (
          <div className="copy-row">
            <ArmButton variant="quiet" label="Очистить вызов" armedLabel="Очистить данные вызова?" onRun={() => { dispatch({ t: 'callReset' }); toastBack('Данные вызова очищены', () => dispatch({ t: 'bringBack' })); }} />
          </div>
        )}
      </div>
    </Sheet>
  );
}
