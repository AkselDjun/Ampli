import { useId, useState } from 'react';
import type { Project } from '../../core/types';
import type { CrewTab, TaskView } from '../../core/teamwork';
import type { TeamRole } from '../../core/team';
import { SAYS_MAX, SAY_TEXT_MAX, line } from '../../core/team';
import { kindInfo, tasksOf } from '../../core/teamwork';
import { newPart } from '../../core/teamedit';
import { localDay } from '../../core/acts';
import { ymd } from '../../core/format';
import { momentLabel } from '../../core/recent';
import { Empty } from '../fields';
import { Fold } from '../report/Fold';
import { Button, Field, Pill } from '../kit';
import { useNow } from '../now';
import { toastOk } from '../toast';

export function CrewTasks({ p, uid, role, mark, onTab }: { p: Project; uid: string; role: TeamRole; mark: (key: string, v: string) => void; onTab: (t: CrewTab) => void }) {
  const id = useId();
  const now = useNow();
  const [text, setText] = useState('');
  const team = p.team ?? { who: [], names: {} };
  const tasks = tasksOf(p, localDay(now));
  const mine = tasks.filter(t => !t.who || t.who === uid);
  const others = tasks.filter(t => t.who && t.who !== uid);
  const says = [...(team.says ?? [])].sort((a, b) => b.at - a.at);
  const nameOf = (x: string): string => (x === uid ? 'вы' : team.names[x] ?? (x ? 'Участник бригады' : 'руководитель'));
  const about = (t: TaskView): string => [t.who === uid ? 'Вам' : t.who ? nameOf(t.who) : 'Любому на объекте', t.due && 'до ' + ymd(t.due), t.done && t.at && 'сделано ' + momentLabel(t.at, now) + (t.by && t.by === t.who ? '' : ', ' + nameOf(t.by ?? ''))].filter(Boolean).join(', ');
  const send = () => {
    const say = line(text, SAY_TEXT_MAX);
    if (!say) return;
    mark('say:' + newPart(), say);
    setText('');
    toastOk('Вопрос увидит руководитель');
  };
  return (
    <div className="tm-cols">
      <div className="tm-main">
        {team.note && <section className="tm-note" aria-label="Заметка руководителя"><b>Заметка руководителя</b><p>{team.note}</p></section>}
        <section className="box wk-sec" aria-labelledby={id + 't'}>
          <div className="wk-sec-h"><h3 id={id + 't'}>Ваши задачи</h3>{mine.length > 0 && <span className={'pill ' + (mine.every(t => t.done) ? 'ok' : 'none')}>{mine.filter(t => t.done).length}/{mine.length}</span>}</div>
          {mine.length > 0 ? (
            <ul className="ck tm-ck" aria-label="Ваши задачи">
              {mine.map(t => {
                const go = kindInfo(t.kind, role);
                return (
                  <li key={t.id} className={t.done ? 'on' : undefined}>
                    <label><input type="checkbox" checked={t.done} onChange={e => mark('task:' + t.id, e.target.checked ? 'done' : '')} /><span className="ck-t"><b>{t.text}</b><small>{about(t)}</small></span></label>
                    {(t.late || go && !t.done) && (
                      <div className="tm-do">
                        {t.late && <Pill tone="warn">Просрочена</Pill>}
                        {go && !t.done && <Button size="sm" variant="tonal" onClick={() => onTab(go.tab)}>{go.go}</Button>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : <Empty>Задач для вас пока нет. Разделы объекта уже открыты, отмечать можно и без задач.</Empty>}
        </section>
        {others.length > 0 && (
          <Fold on title="Задачи других" n={others.length}>
            <ul className="tm-others">{others.map(t => <li key={t.id} className={t.done ? 'on' : undefined}><b>{t.text}</b><small>{about(t)}{t.done ? '' : ', в работе'}</small></li>)}</ul>
          </Fold>
        )}
      </div>
      <div className="tm-side">
        <section className="box wk-sec" aria-labelledby={id + 's'}>
          <div className="wk-sec-h"><h3 id={id + 's'}>Вопросы руководителю</h3></div>
          <form className="tm-pad tm-ask" onSubmit={e => { e.preventDefault(); send(); }}>
            <Field id={id + 'q'} label="Что нужно уточнить"><textarea id={id + 'q'} rows={2} maxLength={SAY_TEXT_MAX} value={text} onChange={e => setText(e.target.value)} /></Field>
            <Button type="submit" disabled={!line(text, SAY_TEXT_MAX)}>Отправить вопрос</Button>
          </form>
          {says.length > 0 && (
            <ul className="tm-says">
              {says.slice(0, SAYS_MAX).map(x => (
                <li key={x.id} className="tm-say">
                  <p><b>{x.by === uid ? 'Вы' : nameOf(x.by)}</b> <small>{momentLabel(x.at, now)}</small></p>
                  <p>{x.text}</p>
                  <p className={x.re ? 'tm-re' : 'muted'}>{x.re ? <><b>Ответ</b> {x.re}</> : 'Ответа пока нет'}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
