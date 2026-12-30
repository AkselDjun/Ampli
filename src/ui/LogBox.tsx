import { useId, useState } from 'react';
import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { workHistory } from '../core/panelpass';
import type { HistoryItem } from '../core/panelpass';
import { LOG_MAX, LOG_TEXT_MAX } from '../core/worklog';
import { localDay } from '../core/acts';
import { DATE_MAX, DATE_MIN, dateErr } from '../core/limits';
import { Err, Tip, errAttrs } from './common';
import { IconTrash } from './Icons';
import { Button, Field, IconButton } from './kit';
import { WorkHistory } from './WorkHistory';
import { toast } from './toast';
import '../styles/client.css';

export function LogBox({ p, a, dispatch }: { p: Project; a: Calc; dispatch: (x: Action) => void }) {
  const id = useId();
  const [date, setDate] = useState(() => localDay(Date.now()));
  const [text, setText] = useState('');
  const [asked, setAsked] = useState(false);
  const lack = asked && !text.trim() ? { msg: 'Напишите, что сделано', hard: true } : null;
  const items = workHistory(p, a);
  const err = date ? dateErr(date) : { msg: 'Укажите дату работы', hard: true };
  const full = (p.log?.length ?? 0) >= LOG_MAX;
  const add = () => {
    setAsked(true);
    if (err || !text.trim()) {
      document.getElementById(id + (err ? 'd' : 't'))?.focus();
      return;
    }
    dispatch({ t: 'logAdd', date, text });
    setText('');
    setAsked(false);
  };
  const drop = (x: HistoryItem) => {
    const entry = p.log?.find(e => e.id === x.own);
    if (!entry) return;
    dispatch({ t: 'logDel', id: entry.id });
    toast('Запись удалена', { label: 'Вернуть', run: () => dispatch({ t: 'logBack', id: p.id, entry }) });
  };
  return (
    <section className="box signs-box" aria-labelledby={id + 'h'}>
      <h3 id={id + 'h'}>История работ<Tip label="Об истории работ">Владелец видит её на странице паспорта и в печатном паспорте. Сдача, замеры, вызов и изменения к смете попадают сюда сами, остальное запишите вручную.</Tip></h3>
      {items.length > 0
        ? <WorkHistory items={items} act={x => x.own && <IconButton label={'Удалить запись: ' + x.title} tip="Удалить" onClick={() => drop(x)}><IconTrash /></IconButton>} />
        : <p className="muted">Записей пока нет.</p>}
      {full ? <p className="muted">Записано {LOG_MAX} работ, это предел. Удалите старую запись, чтобы добавить новую.</p> : (
        <form className="log-new" onSubmit={e => { e.preventDefault(); add(); }}>
          <Field id={id + 'd'} label="Дата"><input id={id + 'd'} type="date" min={DATE_MIN} max={DATE_MAX} {...errAttrs(err, id + 'e')} value={date} onChange={e => setDate(e.target.value)} /></Field>
          <Field id={id + 't'} label="Что сделано"><input id={id + 't'} type="text" autoComplete="off" maxLength={LOG_TEXT_MAX} value={text} placeholder="Например: протянуты клеммы, заменено УЗО кухни" {...errAttrs(lack, id + 'l')} onChange={e => setText(e.target.value)} /></Field>
          <Button type="submit">Добавить запись</Button>
          <Err e={err} id={id + 'e'} />
          <Err e={err ? null : lack} id={id + 'l'} />
        </form>
      )}
    </section>
  );
}
