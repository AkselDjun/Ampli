import { useId, useState } from 'react';
import type { Project } from '../core/types';
import type { Action } from '../store/reducer';
import type { PrintMode } from './WorkSheet';
import { NO_ZONE, WALK_ADD_MAX, WALK_CHECKS, walkExtras, walkPoints, walkStats } from '../core/walk';
import { EXTRA_MAX, extrasOf } from '../core/changes';
import { plural } from '../core/format';
import { Button, IconButton } from './kit';
import { MenuButton } from './MenuButton';
import { IconPrint, IconTrash } from './Icons';
import { SignPad } from './SignPad';
import { Err, Tip, errAttrs } from './common';
import { toast, toastBack, toastOk } from './toast';
import '../styles/client.css';
import '../styles/kpis.css';
import { Empty } from './fields';

function NoteInput({ id, label, value, onCommit }: { id: string; label: string; value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  return <input id={id} className="walk-note" type="text" maxLength={200} aria-label={label} placeholder="Куда перенести" value={text ?? value} onChange={e => setText(e.target.value)} onBlur={() => { if (text !== null && text !== value) onCommit(text); setText(null); }} />;
}

const toNote = (id: string): void => {
  window.setTimeout(() => document.getElementById(id)?.focus(), 0);
};

export function WalkTab({ p, dispatch, onPrint }: { p: Project; dispatch: (x: Action) => void; onPrint?: (m: PrintMode) => void }) {
  const [add, setAdd] = useState('');
  const fid = useId();
  const [asked, setAsked] = useState(false);
  const lack = asked && !add.trim() ? { msg: 'Напишите, какую точку добавить', hard: true } : null;
  const [pad, setPad] = useState(false);
  const items = walkPoints(p.lines);
  const w = p.walk;
  const st = walkStats(w, items);
  const zones = [...new Set(items.map(i => i.zone))];
  const due = walkExtras(w, items, extrasOf(p));
  const toFix = st.move + st.adds;
  const pre = WALK_CHECKS.filter(c => w?.checks?.[c.key]).length;
  const allOk = (list: typeof items) => {
    const open = list.filter(i => !w?.pts?.[i.key]);
    for (const i of open) dispatch({ t: 'walkPoint', key: i.key, s: 'ok' });
    toast('Отмечено на месте: ' + open.length, { label: 'Отменить', run: () => { for (const i of open) dispatch({ t: 'walkPoint', key: i.key, s: null }); } });
  };
  const addPoint = () => {
    const t = add.trim();
    setAsked(!t);
    if (!t) {
      document.getElementById(fid)?.focus();
      return;
    }
    dispatch({ t: 'walkAdd', text: t });
    setAdd('');
  };
  const toExtras = () => {
    dispatch({ t: 'extraAdd', items: due });
    if ((p.extras?.length ?? 0) + due.length <= EXTRA_MAX) toastOk('В изменения к смете добавлено: ' + due.length + ' ' + plural(due.length, ['работа', 'работы', 'работ']) + '. Цены впишите в «Смете»');
  };
  if (!items.length) return <Empty>Добавьте в группы приборы, и здесь появятся точки для обхода с заказчиком.</Empty>;
  return (
    <div className="ks-page">
      <section className="box walk-sum" aria-label="Итог обхода">
        <p><b>{st.done}</b> из {st.total} {plural(st.total, ['точки', 'точек', 'точек'])}</p>
        <p>перед штукатуркой <b>{pre}</b> из {WALK_CHECKS.length}</p>
        {toFix > 0 && <p>перенести <b>{st.move}</b>, добавить <b>{st.adds}</b></p>}
        {onPrint && due.length > 0 && <Button size="sm" variant="tonal" onClick={toExtras}>Перенести в доп. работы · {due.length}</Button>}
      </section>
      <div className="wk-ck">
        {zones.map(z => {
          const list = items.filter(i => i.zone === z);
          const done = list.filter(i => w?.pts?.[i.key]).length;
          return (
            <section key={z} className="box wk-sec" aria-label={z}>
              <div className="wk-sec-h">
                <h3>{z === NO_ZONE ? 'Без помещения' : z} <span className="sec-n">{done} из {list.length}</span></h3>
                {done < list.length && <Button size="sm" variant="ghost" aria-label={(done ? 'Остальные на месте: ' : 'Все на месте: ') + z} onClick={() => allOk(list)}>{done ? 'Остальные на месте' : 'Все на месте'}</Button>}
              </div>
              <ul className="walk-list">
                {list.map(i => {
                  const m = w?.pts?.[i.key];
                  return (
                    <li key={i.key} className={m ? 'walk-' + m.s : undefined}>
                      <label>
                        <input type="checkbox" aria-label={'На месте: ' + i.name} checked={m?.s === 'ok'} onChange={() => dispatch({ t: 'walkPoint', key: i.key, s: m?.s === 'ok' ? null : 'ok' })} />
                        <span className="walk-t">{i.name}{i.n > 1 && <small> × {i.n}</small>}</span>
                      </label>
                      {m?.s === 'move' && <span className="pill warn">Перенести</span>}
                      <MenuButton end className="icon-btn" box="walk-m" label={'Действия: ' + i.name} trigger={<span aria-hidden="true" className="walk-dots">•••</span>} groups={[{ id: 'go', items: [m?.s === 'move'
                        ? { id: 'stay', label: 'Отменить перенос', run: () => dispatch({ t: 'walkPoint', key: i.key, s: null }) }
                        : { id: 'move', label: 'Перенести точку', hint: 'Впишите, куда', run: () => { dispatch({ t: 'walkPoint', key: i.key, s: 'move' }); toNote(fid + i.key); } }] }]} />
                      {m?.s === 'move' && <NoteInput id={fid + i.key} label={'Куда перенести: ' + i.name} value={m.note ?? ''} onCommit={v => dispatch({ t: 'walkPoint', key: i.key, s: 'move', note: v })} />}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        <section className="box wk-sec" aria-labelledby="walk-pre-h">
          <div className="wk-sec-h">
            <h3 id="walk-pre-h">Перед штукатуркой</h3>
            <span className={'pill ' + (pre === WALK_CHECKS.length ? 'ok' : 'none')}>{pre}/{WALK_CHECKS.length}</span>
          </div>
          <ul className="ck" aria-label="Перед штукатуркой">
            {WALK_CHECKS.map(c => (
              <li key={c.key} className={w?.checks?.[c.key] ? 'on' : undefined}>
                <label>
                  <input type="checkbox" checked={!!w?.checks?.[c.key]} onChange={e => dispatch({ t: 'walkCheck', key: c.key, on: e.target.checked })} />
                  <span className="ck-t"><b>{c.label}</b><small>{c.hint}</small></span>
                </label>
              </li>
            ))}
          </ul>
        </section>
        <section className="box wk-sec" aria-labelledby="walk-add-h">
          <div className="wk-sec-h">
            <h3 id="walk-add-h">Добавить точки<Tip label="О новых точках">Точки, которых нет в проекте: розетка у дивана, ещё один светильник. {onPrint ? 'Их можно перенести в доп. работы, а в проект добавить приборами в группах.' : 'Руководитель увидит их в проекте и внесёт в смету.'}</Tip></h3>
            <span className="pill none">{st.adds}</span>
          </div>
          {(w?.adds?.length ?? 0) > 0 && (
            <ul className="walk-adds">
              {w?.adds?.map((t, i) => (
                <li key={i}><span>{t}</span><IconButton label={'Удалить: ' + t} onClick={() => { dispatch({ t: 'walkAddDel', i }); toastBack('Точка удалена: ' + t, () => dispatch({ t: 'walkAdd', text: t })); }}><IconTrash /></IconButton></li>
              ))}
            </ul>
          )}
          <form className="walk-new" onSubmit={e => { e.preventDefault(); addPoint(); }}>
            <input id={fid} type="text" maxLength={120} aria-label="Новая точка" {...errAttrs(lack, fid + 'e')} placeholder="Например, розетка у дивана" value={add} onChange={e => setAdd(e.target.value)} disabled={st.adds >= WALK_ADD_MAX} />
            <Button size="sm" type="submit" disabled={st.adds >= WALK_ADD_MAX}>Добавить</Button>
          </form>
          <Err e={lack} id={fid + 'e'} />
        </section>
        {onPrint && (
          <section className="box wk-sec" aria-labelledby="walk-act-h">
            <div className="wk-sec-h">
              <h3 id="walk-act-h">Акт обхода</h3>
              <span className={'pill ' + (w?.signs?.client ? 'ok' : 'none')}>{w?.signs?.client ? 'Подписан заказчиком' : 'Без подписи'}</span>
            </div>
            <div className="walk-act">
              <Button size="sm" variant={w?.signs?.client ? 'quiet' : 'tonal'} onClick={() => setPad(true)}>{w?.signs?.client ? 'Подписать заново' : 'Подпись заказчика'}</Button>
              <Button size="sm" onClick={() => onPrint('walk')}><IconPrint />Печать акта обхода</Button>
            </div>
          </section>
        )}
      </div>
      {pad && <SignPad role="client" open onClose={() => setPad(false)} onSave={img => { dispatch({ t: 'walkSign', role: 'client', img }); setPad(false); toastOk('Заказчик подписал акт обхода'); }} />}
    </div>
  );
}
