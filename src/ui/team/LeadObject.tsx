import type { Dispatch } from 'react';
import { useId, useMemo, useState } from 'react';
import type { Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import type { TeamBox } from '../../store/teambox';
import type { TeamSay } from '../../core/team';
import type { TaskView } from '../../core/teamwork';
import { SAY_TEXT_MAX, TASKS_MAX, TEAM_NOTE_MAX, line } from '../../core/team';
import { COPY_MAX_BYTES } from '../../core/teamtypes';
import { crewStats, journal, roleName, tasksOf, teamCopy } from '../../core/teamwork';
import { answerSay, backTask, closeCrew, delTask, openCrew, putNote, putTask, putWho, tickTask } from '../../core/teamedit';
import { localDay } from '../../core/acts';
import { ymd } from '../../core/format';
import { momentLabel } from '../../core/recent';
import { ArmButton } from '../common';
import { Empty } from '../fields';
import { Button, Field, Kpi, KpiStrip, Meter, Pill } from '../kit';
import { useNow } from '../now';
import { toastBack, toastOk } from '../toast';
import { TaskForm } from './TaskForm';

const JOURNAL = 8;
const JOURNAL_MAX = 60;

function Task({ t, now, names, onTick, onEdit }: { t: TaskView; now: number; names: (uid: string) => string; onTick: (on: boolean) => void; onEdit: () => void }) {
  const info = [t.who ? names(t.who) : 'Любому на объекте', t.due && 'до ' + ymd(t.due), t.done && t.at && 'сделано ' + momentLabel(t.at, now) + (t.by && t.by === t.who ? '' : ', ' + names(t.by ?? ''))].filter(Boolean).join(', ');
  return (
    <li className={t.done ? 'on' : undefined}>
      <label>
        <input type="checkbox" checked={t.done} onChange={e => onTick(e.target.checked)} />
        <span className="ck-t"><b>{t.text}</b><small>{info}</small></span>
      </label>
      <div className="tm-do">
        {t.late && <Pill tone="warn">Просрочена</Pill>}
        <Button size="sm" variant="ghost" aria-label={'Изменить задачу: ' + t.text} onClick={onEdit}>Изменить</Button>
      </div>
    </li>
  );
}

function Say({ x, who, now, onAnswer }: { x: TeamSay; who: string; now: number; onAnswer: (text: string) => void }) {
  const id = useId();
  const [text, setText] = useState('');
  return (
    <li className="tm-say">
      <p><b>{who}</b> <small>{momentLabel(x.at, now)}</small></p>
      <p>{x.text}</p>
      {x.re ? <p className="tm-re"><b>Ваш ответ</b> {x.re}</p> : (
        <form onSubmit={e => { e.preventDefault(); if (line(text, SAY_TEXT_MAX)) onAnswer(text); }}>
          <Field id={id} label="Ответ"><input id={id} type="text" autoComplete="off" maxLength={SAY_TEXT_MAX} value={text} onChange={e => setText(e.target.value)} /></Field>
          <Button type="submit" variant="tonal" disabled={!line(text, SAY_TEXT_MAX)}>Ответить</Button>
        </form>
      )}
    </li>
  );
}

export function LeadObject({ box, p, dispatch, onOpen, onHome }: { box: TeamBox; p: Project; dispatch: Dispatch<Action>; onOpen: () => void; onHome: () => void }) {
  const id = useId();
  const now = useNow();
  const today = localDay(now);
  const [form, setForm] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const people = box.lead?.people ?? [];
  const team = p.team ?? { who: [], names: {} };
  const s = useMemo(() => crewStats(p, today), [p, today]);
  const tasks = useMemo(() => tasksOf(p, today), [p, today]);
  const items = useMemo(() => journal(p, JOURNAL_MAX), [p]);
  const big = useMemo(() => new TextEncoder().encode(JSON.stringify(teamCopy(p))).length > COPY_MAX_BYTES, [p]);
  const says = [...(team.says ?? [])].sort((a, b) => Number(!!a.re) - Number(!!b.re) || b.at - a.at);
  const shared = team.who.length > 0;
  const crew = people.filter(x => team.who.includes(x.uid));
  const nameOf = (uid: string): string => (uid ? people.find(x => x.uid === uid)?.name ?? team.names[uid] ?? 'Бывший участник' : 'вы');
  const edit = (run: (q: Project) => Project) => dispatch({ t: 'edit', id: p.id, run });
  const saveNote = () => {
    if (note !== null && note.trim() !== (team.note ?? '')) edit(q => putNote(q, note.trim()));
    setNote(null);
  };
  const state = p.demo ? 'В примере отметки уже заполнены. Их можно менять, наружу ничего не уходит.'
    : !shared ? 'Объект видите только вы. Отметьте людей, и он появится у них в Ampli.'
    : p.archived ? 'Проект в архиве, бригаде он закрыт.'
      : big ? 'Проект слишком большой для бригады. Уменьшите число групп или разделите проект на два.'
        : box.pub[p.id] ? 'Бригада видит щиток, задачи и отметки. Правки уходят сами.'
          : 'Отправляем объект бригаде. Если нет интернета, он уйдёт, когда появится связь.';
  const list = (xs: { key: string; who: string; at: number; text: string }[]) => (
    <ul className="tm-log">{xs.map(x => <li key={x.key}><span>{x.text}</span><small>{x.who}, {momentLabel(x.at, now)}</small></li>)}</ul>
  );
  return (
    <div className="ks-page">
      <KpiStrip label="Ход работ на объекте">
        <Kpi label="Задачи" value={s.tasks.done} unit={'из ' + s.tasks.total} tone={s.tasks.late ? 'warn' : undefined} sub={s.tasks.late ? 'просрочено ' + s.tasks.late : !s.tasks.total ? 'Задач пока нет' : s.tasks.done === s.tasks.total ? 'все сделаны' : 'осталось ' + (s.tasks.total - s.tasks.done)} meter={s.tasks.total > 0 && <Meter done={s.tasks.done} total={s.tasks.total} label={'Сделано задач ' + s.tasks.done + ' из ' + s.tasks.total} />} />
        <Kpi label="Обход" value={s.walk.done} unit={'из ' + s.walk.total} sub="точек проверено" meter={s.walk.total > 0 && <Meter done={s.walk.done} total={s.walk.total} label={'Проверено точек ' + s.walk.done + ' из ' + s.walk.total} />} />
        <Kpi label="Замеры" value={s.meas.done} unit={'из ' + s.meas.total} sub="групп измерено" meter={s.meas.total > 0 && <Meter done={s.meas.done} total={s.meas.total} label={'Измерено групп ' + s.meas.done + ' из ' + s.meas.total} />} />
        <Kpi label="Чек-лист" value={s.check.done} unit={'из ' + s.check.total} sub="пунктов отмечено" meter={<Meter done={s.check.done} total={s.check.total} label={'Отмечено пунктов ' + s.check.done + ' из ' + s.check.total} />} />
      </KpiStrip>
      <div className="tm-cols">
        <div className="tm-main">
          <section className="box wk-sec" aria-labelledby={id + 't'}>
            <div className="wk-sec-h"><h3 id={id + 't'}>Задачи</h3>{form === null && tasks.length > 0 && tasks.length < TASKS_MAX && <Button size="sm" variant="tonal" onClick={() => setForm('')}>Добавить задачу</Button>}</div>
            {form === '' && <TaskForm people={crew} onClose={() => setForm(null)} onSave={t => { edit(q => putTask(q, t)); setForm(null); toastOk('Задача добавлена'); }} />}
            {tasks.length > 0 ? (
              <ul className="ck tm-ck" aria-label="Задачи">
                {tasks.map(t => (form === t.id
                  ? <li key={t.id} className="tm-ed"><TaskForm task={t} people={crew} onClose={() => setForm(null)} onSave={x => { edit(q => putTask(q, x)); setForm(null); }} onDelete={() => { const was = p; edit(q => delTask(q, t.id)); setForm(null); toastBack('Задача удалена', () => edit(q => backTask(q, was, t.id))); }} /></li>
                  : <Task key={t.id} t={t} now={now} names={nameOf} onTick={on => edit(q => tickTask(q, t.id, on, Date.now()))} onEdit={() => setForm(t.id)} />))}
              </ul>
            ) : form === null && <Empty action={<Button variant={shared ? 'primary' : 'default'} onClick={() => setForm('')}>Добавить задачу</Button>}>Напишите, что сделать на объекте, кому и к какому дню.</Empty>}
          </section>
          {says.length > 0 && (
            <section className="box wk-sec" aria-labelledby={id + 's'}>
              <div className="wk-sec-h"><h3 id={id + 's'}>Вопросы бригады</h3>{s.says > 0 && <Pill tone="warn">Без ответа: {s.says}</Pill>}</div>
              <ul className="tm-says">{says.map(x => <Say key={x.id} x={x} who={nameOf(x.by)} now={now} onAnswer={text => { edit(q => answerSay(q, x.id, text)); toastOk('Ответ увидит бригада'); }} />)}</ul>
            </section>
          )}
          <section className="box wk-sec" aria-labelledby={id + 'j'}>
            <div className="wk-sec-h"><h3 id={id + 'j'}>Кто что отметил</h3></div>
            {items.length > 0 ? (
              <>
                {list(all ? items : items.slice(0, JOURNAL))}
                {items.length > JOURNAL && <div className="tm-pad"><Button size="sm" variant="ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Свернуть' : 'Показать ещё ' + (items.length - JOURNAL)}</Button></div>}
              </>
            ) : <p className="tm-pad tm-p muted">Здесь появятся замеры, точки обхода и задачи, которые отметит бригада.</p>}
          </section>
        </div>
        <div className="tm-side">
          <section className="box wk-sec" aria-labelledby={id + 'w'}>
            <div className="wk-sec-h"><h3 id={id + 'w'}>Кто работает на объекте</h3></div>
            {people.length > 0 ? (
              <ul className="ck">
                {people.map(x => (
                  <li key={x.uid}>
                    <label><input type="checkbox" checked={team.who.includes(x.uid)} onChange={e => edit(q => putWho(q, x.uid, x.name, e.target.checked))} /><span className="ck-t"><b>{x.name}</b><small>{roleName(x.role)}</small></span></label>
                  </li>
                ))}
              </ul>
            ) : <Empty action={<Button variant="primary" onClick={onHome}>Пригласить в бригаду</Button>}>В бригаде пока никого нет.</Empty>}
            <p className={'tm-pad tm-p ' + (shared && (big || p.archived) ? 'tm-bad' : 'muted')} role="status">{state}</p>
          </section>
          <section className="box wk-sec" aria-labelledby={id + 'n'}>
            <div className="wk-sec-h"><h3 id={id + 'n'}>Заметка бригаде</h3></div>
            <div className="tm-pad">
              <textarea aria-labelledby={id + 'n'} maxLength={TEAM_NOTE_MAX} rows={3} placeholder="Код домофона, где ключи, когда можно шуметь" value={note ?? team.note ?? ''} onChange={e => setNote(e.target.value)} onBlur={saveNote} />
            </div>
          </section>
          <div className="tm-end">
            <Button onClick={onOpen}>Открыть проект</Button>
            {shared && <ArmButton label="Закрыть для бригады" armedLabel="Закрыть всем?" onRun={() => { edit(closeCrew); toastBack('Объект закрыт для бригады', () => edit(q => openCrew(q, team.who))); }} />}
          </div>
        </div>
      </div>
    </div>
  );
}
