import { useId, useRef, useState } from 'react';
import type { TaskKind, TeamTask } from '../../core/team';
import type { TeamPerson } from '../../core/teamtypes';
import { TASK_TEXT_MAX, line } from '../../core/team';
import { localDay } from '../../core/acts';
import { TASK_KINDS, crewTabs, roleName } from '../../core/teamwork';
import { newPart } from '../../core/teamedit';
import { DATE_MAX, DATE_MIN, dateErr } from '../../core/limits';
import { useNow } from '../now';
import { ArmButton, Err, errAttrs } from '../common';
import { Button, Field } from '../kit';

export function TaskForm({ task, people, onSave, onClose, onDelete }: { task?: TeamTask; people: TeamPerson[]; onSave: (t: TeamTask) => void; onClose: () => void; onDelete?: () => void }) {
  const uid = useId();
  const now = useNow();
  const [text, setText] = useState(task?.text ?? '');
  const [who, setWho] = useState(task?.who ?? '');
  const [due, setDue] = useState(task?.due ?? '');
  const [kind, setKind] = useState<TaskKind | undefined>(task?.kind);
  const bad = dateErr(due);
  const past = !bad && !!due && due < localDay(now) && due !== task?.due;
  const said = !!line(text, TASK_TEXT_MAX);
  const [asked, setAsked] = useState(false);
  const what = useRef<HTMLInputElement>(null);
  const day = useRef<HTMLInputElement>(null);
  const lack = asked && !said ? { msg: 'Напишите, что сделать', hard: true } : null;
  const person = people.find(x => x.uid === who);
  const need = TASK_KINDS.find(k => k.kind === kind);
  const blind = person && need && !crewTabs(person.role).includes(need.tab);
  const pick = (k: TaskKind, t: string) => {
    if (kind === k) {
      setKind(undefined);
      if (text === t) setText('');
      return;
    }
    setKind(k);
    if (!text.trim() || TASK_KINDS.some(x => x.text === text)) setText(t);
  };
  return (
    <form
      className="tm-form"
      aria-label={task ? 'Изменить задачу' : 'Новая задача'}
      onSubmit={e => {
        e.preventDefault();
        setAsked(true);
        if (!said) what.current?.focus();
        else if (bad) day.current?.focus();
        else onSave({ id: task?.id ?? newPart(), text, ...(who ? { who } : {}), ...(due ? { due } : {}), ...(kind ? { kind } : {}) });
      }}
    >
      <div className="tm-kinds" role="group" aria-label="Готовые задачи">
        {TASK_KINDS.map(k => <button key={k.kind} type="button" className="chip" aria-pressed={kind === k.kind} onClick={() => pick(k.kind, k.text)}>{k.text}</button>)}
      </div>
      <Field id={uid + 't'} label="Что сделать"><input ref={what} id={uid + 't'} type="text" autoComplete="off" maxLength={TASK_TEXT_MAX} value={text} {...errAttrs(lack, uid + 'l')} onChange={e => setText(e.target.value)} /><Err e={lack} id={uid + 'l'} /></Field>
      <div className="tm-two">
        <Field id={uid + 'w'} label="Кому">
          <select id={uid + 'w'} value={who} onChange={e => setWho(e.target.value)}>
            <option value="">Любому на объекте</option>
            {people.map(x => <option key={x.uid} value={x.uid}>{x.name}</option>)}
          </select>
        </Field>
        <Field id={uid + 'd'} label="Сделать до">
          <input ref={day} id={uid + 'd'} type="date" min={DATE_MIN} max={DATE_MAX} value={due} {...errAttrs(bad, uid + 'e')} onChange={e => setDue(e.target.value)} />
          <Err e={bad} id={uid + 'e'} />
        </Field>
      </div>
      {past && <p className="tm-hint" role="status">Эта дата уже прошла: задача сразу попадёт в просроченные.</p>}
      {blind && <p className="tm-hint">{person.name} не откроет этот раздел: роль «{roleName(person.role)}» его не видит. Смените роль или выберите другого человека.</p>}
      <div className="tm-acts">
        <Button variant="primary" type="submit">{task ? 'Сохранить задачу' : 'Добавить задачу'}</Button>
        <Button variant="quiet" onClick={onClose}>Отмена</Button>
        {onDelete && <ArmButton variant="quiet" label="Удалить задачу" armedLabel="Удалить без возврата?" onRun={onDelete} />}
      </div>
    </form>
  );
}
