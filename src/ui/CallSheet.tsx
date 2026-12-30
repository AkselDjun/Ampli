import { useId, useState } from 'react';
import { numbered } from '../core/boards';
import type { Calc, Project } from '../core/types';
import type { CallLine, CallSym } from '../core/callout';
import { CALL_CAUSES, CALL_MARKS, CALL_STEPS, CALL_SYMS, callVerdict } from '../core/callout';
import { DATE_MAX, DATE_MIN, fieldErr } from '../core/limits';
import { numIn, plural, screenNo } from '../core/format';
import { protFull } from '../core/protection';
import type { Action } from '../store/reducer';
import { ArmButton, Err, Seg, Sheet, errAttrs } from './common';
import { ChoiceField, Empty, SecTitle } from './fields';
import { Fold } from './report/Fold';
import { IconAlert, IconDone, IconSearch } from './Icons';
import type { PrintMode } from './WorkSheet';
import { Button } from './kit';
import { keepFocus } from './keepFocus';
import '../styles/service.css';
import { toastBack } from './toast';

type Show = 'all' | 'left' | 'bad';

const pillK = (k: string): string => (k === 'none' ? 'warn' : k === 'found' ? 'bad' : 'ok');

export function CallSheet({ open, onClose, p, a, dispatch, onPrint }: { open: boolean; onClose: () => void; p: Project; a: Calc; dispatch: (x: Action) => void; onPrint: (m: PrintMode) => void }) {
  const uid = useId();
  const c = p.call;
  const sym: CallSym = c?.sym ?? 'rcd';
  const v = callVerdict(c, a);
  const set = (id: string, field: keyof CallLine) => (value: string) => dispatch({ t: 'callLine', id, field, value });
  const [show, setShow] = useState<Show>('all');
  const [find, setFind] = useState('');
  const [more, setMore] = useState<readonly string[]>([]);
  const groups = numbered(a).map(({ x, no }) => ({ x, no, g: c?.lines?.[x.l.id] ?? {} }));
  const kinds: [Show, string, number][] = [
    ['all', 'Все', groups.length],
    ['left', 'Не проверены', groups.filter(o => !o.g.m).length],
    ['bad', 'С неисправностью', groups.filter(o => o.g.m === 'trip' || o.g.m === 'app').length]
  ];
  const words = find.trim().toLowerCase();
  const seen = groups.filter(({ x, no, g }) => (show === 'all' || (show === 'left' ? !g.m : g.m === 'trip' || g.m === 'app')) && (!words || (no + ' ' + x.l.name + ' ' + (x.l.zone ?? '')).toLowerCase().includes(words)));
  const causes = CALL_CAUSES.filter(x => x.sym.includes(sym));
  return (
    <Sheet open={open} onClose={onClose} title="Поиск неисправности" sub={p.name || 'Без названия'} footer={(
      <>
        <span className={'pill cl-st ' + pillK(v.status)} role="status">{v.label}</span>
        <Button onClick={onClose}>Готово</Button>
        <Button variant="primary" disabled={v.status === 'none'} onClick={() => onPrint('call')}>Печать заключения</Button>
      </>
    )} tip="Работа по вызову: что отключается, проверка групп по одной, замеры изоляции и утечки, найденная причина и заключение для заказчика. Группы берутся из проекта: внесите щиток как есть.">
      <div className="cl">
        <ChoiceField<string> name={uid + 'sym'} label="Что случилось" value={sym} items={CALL_SYMS} onChange={x => { dispatch({ t: 'callSym', sym: x as CallSym }); setShow('all'); }} />
        <Fold on title="Как искать" value={<span className="muted">{CALL_STEPS[sym].length + ' ' + plural(CALL_STEPS[sym].length, ['шаг', 'шага', 'шагов'])}</span>}>
          <ol className="cl-how">{CALL_STEPS[sym].map(s => <li key={s}>{s}</li>)}</ol>
        </Fold>
        <div className="cl-cols">
        <section className="cl-main" aria-label="Проверка групп">
        <SecTitle tipLabel="Как отмечать группы" tip="После каждой проверки отметьте результат группы. Изоляцию меряйте мегаомметром на отключённой группе, утечку токовыми клещами на L и N вместе.">Проверка групп <span className="sec-n">{v.checked} из {v.total}</span></SecTitle>
        {groups.length > 0 && (
          <div className="cl-bar">
            <div className="search"><IconSearch /><input type="search" aria-label="Найти группу" placeholder="Номер, название, помещение" value={find} onChange={e => setFind(e.target.value)} /></div>
            <div className="cl-kinds" role="group" aria-label="Какие группы показать">
              {kinds.map(([k, name, n]) => (k === 'all' || n > 0 || show === k) && <button key={k} type="button" className="chip" aria-pressed={show === k} onClick={() => setShow(k)}>{name} <span className="mono">{n}</span></button>)}
            </div>
          </div>
        )}
        {!a.rows.length ? (
          <Empty>В проекте нет групп. Внесите группы щитка как есть: «Добавить» в списке групп, помещение и автомат, тогда их можно проверять по одной.</Empty>
        ) : !seen.length ? (
          <Empty>{words ? 'Такой группы нет. Проверьте номер или название.' : show === 'left' ? 'Все группы проверены.' : 'Неисправных групп не отмечено.'}</Empty>
        ) : (
          <ul className="cl-list" aria-label="Группы щитка">
            {seen.map(({ x, no, g }) => {
              const insErr = fieldErr('ins', g.ins);
              const leakErr = fieldErr('leak', g.leak);
              const leakOn = sym === 'rcd' && x.r.rcd;
              const nums = !!g.m || !!g.ins || !!g.leak || more.includes(x.l.id);
              return (
                <li key={x.l.id} className="cl-g">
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
                  {sym !== 'off' && !nums && <Button variant="quiet" size="sm" className="cl-more" onClick={() => { setMore(m => [...m, x.l.id]); keepFocus('#' + CSS.escape(uid + 'i' + x.l.id)); }}>Вписать замеры</Button>}
                  {sym !== 'off' && (
                    <div className={'cl-nums' + (nums ? '' : ' idle')}>
                      <label className="f">
                        <span className="lbl">Изоляция, МОм</span>
                        <input id={uid + 'i' + x.l.id} type="text" inputMode="decimal" maxLength={8} autoComplete="off" placeholder="—" {...errAttrs(insErr, uid + 'ei' + x.l.id)} value={numIn(g.ins ?? '')} onChange={e => set(x.l.id, 'ins')(e.target.value)} />
                        <Err e={insErr} id={uid + 'ei' + x.l.id} />
                      </label>
                      {leakOn && (
                        <label className="f">
                          <span className="lbl">Утечка, мА</span>
                          <input type="text" inputMode="decimal" maxLength={8} autoComplete="off" placeholder="—" {...errAttrs(leakErr, uid + 'el' + x.l.id)} value={numIn(g.leak ?? '')} onChange={e => set(x.l.id, 'leak')(e.target.value)} />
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
        </section>
        <section className="cl-side" aria-label="Заключение">
        <SecTitle>Заключение</SecTitle>
        {v.findings.length > 0 && (
          <>
            <h3 className="vh">Вывод</h3>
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
        <label className="f cl-date">
          <span className="lbl">Дата вызова</span>
          <input type="date" min={DATE_MIN} max={DATE_MAX} value={c?.date ?? ''} onChange={e => dispatch({ t: 'callText', field: 'date', value: e.target.value })} />
        </label>
        {c && (
          <div className="copy-row">
            <ArmButton variant="quiet" label="Очистить вызов" armedLabel="Очистить данные вызова?" onRun={() => { dispatch({ t: 'callReset' }); toastBack('Данные вызова очищены', () => dispatch({ t: 'bringBack' })); }} />
          </div>
        )}
        </section>
        </div>
      </div>
    </Sheet>
  );
}
