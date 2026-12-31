import { useId, useMemo, useState } from 'react';
import type { Project } from '../core/types';
import type { Repeat, Schedule, Slot, Visit, VisitKind } from '../core/schedule';
import type { FieldErr } from '../core/limits';
import type { Action } from '../store/reducer';
import { REPEAT_LABEL, VISIT_LABEL, dayWord, doneVisit, pickedIcs, projName, slotsOf, visitTitle } from '../core/schedule';
import { numbered } from '../core/boards';
import { calcAll } from '../core/calc';
import { lineName } from '../core/partcheck';
import { REPEATS, VISIT_KINDS, VISIT_MAX, VISIT_NAME_MAX, VISIT_NOTE_MAX, isTime } from '../core/visits';
import { DATE_MAX, DATE_MIN, dateErr } from '../core/limits';
import { STAGES, stageOf } from '../core/stage';
import { isArchived } from '../core/projlist';
import { localDay } from '../core/acts';
import { nid } from '../core/ids';
import { Err, Sheet, errAttrs } from './common';
import { Button, Field, IconButton, Pill } from './kit';
import { IconCalendar, IconCart, IconMeter, IconTrash } from './Icons';
import { download, fileBase } from './download';
import { keepFocus } from './keepFocus';
import { toast, toastBack, toastBad, toastOk } from './toast';
import '../styles/dates.css';
import { Empty } from './fields';

type Dispatch = (a: Action) => void;

export const isLive = (p: Project): boolean => !p.sample && !isArchived(p) && stageOf(p) < STAGES.length - 1;

const isFull = (p: Project | undefined): boolean => (p?.visits?.length ?? 0) >= VISIT_MAX;

export function toCalendar(slots: readonly Slot[], name: string, now: number): void {
  try {
    download(fileBase(name) + '-daty.ics', pickedIcs(slots, now), 'text/calendar;charset=utf-8');
    toastOk('Файл календаря сохранён. Откройте его, чтобы добавить в календарь');
  } catch (e) {
    void e;
    toastBad('Не удалось сохранить файл на этом устройстве');
  }
}

function mark(x: Slot, done: boolean, dispatch: Dispatch): void {
  const v = x.visit;
  if (!v) return;
  const { done: _was, ...open } = v;
  void _was;
  dispatch({ t: 'visit', id: x.project.id, visit: done ? doneVisit(open, Date.now()) : open });
}

export function tick(x: Slot, done: boolean, dispatch: Dispatch): void {
  mark(x, done, dispatch);
  const v = x.visit;
  if (!done || !v) return;
  const next = doneVisit(v, Date.now());
  toastBack('Выполнено: ' + x.title + (next.done ? '' : '. Следующий раз ' + dayWord(next.day, Date.now()).toLowerCase()), () => dispatch({ t: 'visit', id: x.project.id, visit: v }));
}

const isRepeat = (v: string): v is Repeat => REPEATS.some(r => r === v);

interface Spot { id: string; name: string }

function spotsOf(p: Project | undefined): { rooms: Spot[]; groups: Spot[] } {
  if (!p) return { rooms: [], groups: [] };
  const names = p.part ? p.part.rooms.map(r => r.name) : p.lines.map(l => (l.zone ?? '').trim());
  const rooms = [...new Map(names.filter(Boolean).map(z => [z.toLowerCase(), z])).values()].map(z => ({ id: 'z:' + z, name: z }));
  const groups = p.part
    ? p.part.lines.map(l => ({ id: 'l:' + l.id, name: lineName(l) }))
    : numbered(calcAll(p.lines, p.cfg)).map(n => ({ id: 'l:' + n.x.l.id, name: n.no + ' ' + (n.x.l.name.trim() || 'Без названия') }));
  return { rooms, groups };
}

function DateForm({ id, list, was, first, now, onSave }: { id: string; list: readonly Project[]; was?: Visit; first?: VisitKind; now: number; onSave: (project: string, v: Visit) => void }) {
  const [project, setProject] = useState(list[0]?.id ?? '');
  const [kind, setKind] = useState<VisitKind>(was?.kind ?? first ?? 'measure');
  const [name, setName] = useState(was?.name ?? '');
  const [day, setDay] = useState(was?.day ?? localDay(now));
  const [time, setTime] = useState(was?.time ?? '');
  const [note, setNote] = useState(was?.note ?? '');
  const [spot, setSpot] = useState(was?.line ? 'l:' + was.line : was?.zone ? 'z:' + was.zone : '');
  const [repeat, setRepeat] = useState<Repeat | ''>(was?.repeat ?? '');
  const [tried, setTried] = useState(false);
  const spots = useMemo(() => spotsOf(list.find(p => p.id === project)), [list, project]);
  const at = [...spots.rooms, ...spots.groups].find(x => x.id.toLowerCase() === spot.toLowerCase())?.id ?? '';
  const full: FieldErr | null = !was && isFull(list.find(p => p.id === project)) ? { msg: 'У этого объекта уже ' + VISIT_MAX + ' дат. Удалите ненужные', hard: true } : null;
  const ne: FieldErr | null = tried && kind === 'own' && !name.trim() ? { msg: 'Впишите название', hard: true } : null;
  const de: FieldErr | null = day ? dateErr(day) : { msg: 'Укажите день', hard: true };
  const gone: FieldErr | null = !was?.done && !(kind === 'own' && repeat) && day < localDay(now) ? { msg: 'Дата уже прошла', hard: false } : null;
  const submit = () => {
    setTried(true);
    const bad = full ? 'p' : kind === 'own' && !name.trim() ? 'n' : de ? 'd' : '';
    if (bad) {
      document.getElementById(id + bad)?.focus();
      return;
    }
    onSave(project, {
      id: was?.id ?? nid(), kind, day,
      ...(isTime(time) ? { time } : {}),
      ...(kind === 'own' ? { name: name.trim() } : {}),
      ...(kind === 'own' && at.startsWith('l:') ? { line: at.slice(2) } : {}),
      ...(kind === 'own' && at.startsWith('z:') ? { zone: at.slice(2) } : {}),
      ...(kind === 'own' && repeat ? { repeat, ...(was?.dom && was.day === day ? { dom: was.dom } : {}) } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(was?.done ? { done: true as const } : {})
    });
  };
  return (
    <form id={id} className="dt-form" noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
      {(list.length > 1 || full) && (
        <Field id={id + 'p'} label="Объект" wide>
          <select id={id + 'p'} {...errAttrs(full, id + 'pe')} value={project} onChange={e => setProject(e.target.value)}>{list.map(p => <option key={p.id} value={p.id}>{projName(p)}</option>)}</select>
          <Err e={full} id={id + 'pe'} />
        </Field>
      )}
      <Field id={id + 'k'} label="Что" wide>
        <select id={id + 'k'} value={kind} onChange={e => setKind(e.target.value as VisitKind)}>{VISIT_KINDS.map(k => <option key={k} value={k}>{VISIT_LABEL[k]}</option>)}</select>
      </Field>
      {kind === 'own' && <Field id={id + 'n'} label="Название" wide><input id={id + 'n'} type="text" autoComplete="off" maxLength={VISIT_NAME_MAX} placeholder="Например, привезти рамки" {...errAttrs(ne, id + 'ne')} value={name} onChange={e => setName(e.target.value)} /><Err e={ne} id={id + 'ne'} /></Field>}
      {kind === 'own' && (
        <Field id={id + 'w'} label="Где" wide>
          <select id={id + 'w'} value={at} onChange={e => setSpot(e.target.value)}>
            <option value="">Весь объект</option>
            {spots.rooms.length > 0 && <optgroup label="Помещения">{spots.rooms.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
            {spots.groups.length > 0 && <optgroup label="Группы">{spots.groups.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
          </select>
        </Field>
      )}
      <Field id={id + 'd'} label="День"><input id={id + 'd'} type="date" min={DATE_MIN} max={DATE_MAX} {...errAttrs(de, id + 'de')} value={day} onChange={e => setDay(e.target.value)} /><Err e={de ?? gone} id={id + 'de'} /></Field>
      <Field id={id + 't'} label="Время" hint="Можно не указывать"><input id={id + 't'} type="time" value={time} onChange={e => setTime(e.target.value)} /></Field>
      {kind === 'own' && (
        <Field id={id + 'r'} label="Повтор" wide>
          <select id={id + 'r'} value={repeat} onChange={e => setRepeat(isRepeat(e.target.value) ? e.target.value : '')}>
            <option value="">Не повторять</option>
            {REPEATS.map(r => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}
          </select>
        </Field>
      )}
      <Field id={id + 'o'} label="Примечание" wide><input id={id + 'o'} type="text" autoComplete="off" maxLength={VISIT_NOTE_MAX} placeholder="Код домофона, что взять с собой" value={note} onChange={e => setNote(e.target.value)} /></Field>
    </form>
  );
}

export function DateSheet({ open, list, was, first, now, dispatch, onClose }: { open: boolean; list: readonly Project[]; was?: Visit; first?: VisitKind; now: number; dispatch: Dispatch; onClose: () => void }) {
  const id = useId();
  const own = (was?.kind ?? first) === 'own';
  const title = (was ? 'Изменить ' : 'Добавить ') + (own ? 'напоминание' : 'дату');
  return (
    <Sheet open={open} onClose={onClose} title={title} kind="dialog" footer={<><Button onClick={onClose}>Отмена</Button><Button variant="primary" type="submit" form={id + 'f'}>{was ? 'Сохранить' : 'Добавить'}</Button></>}>
      {open && <DateForm id={id + 'f'} list={list} was={was} first={first} now={now} onSave={(project, visit) => {
        dispatch({ t: 'visit', id: project, visit });
        onClose();
        const p = list.find(x => x.id === project);
        const slot = p && slotsOf({ ...p, visits: [visit] }).find(x => x.visit);
        const text = (visit.kind === 'own' ? (was ? 'Напоминание изменено: ' : 'Напоминание добавлено: ') : (was ? 'Дата изменена: ' : 'Дата добавлена: ')) + visitTitle(visit) + ', ' + dayWord(visit.day, now).toLowerCase();
        if (slot && !visit.done) toast(text, { tone: 'ok', label: 'В календарь', run: () => toCalendar([slot], p.name, now) });
        else toastOk(text);
      }} />}
    </Sheet>
  );
}

const Mark = ({ x, onMark }: { x: Slot; onMark: (done: boolean) => void }) => (x.visit
  ? <label className="dt-ck"><input type="checkbox" aria-label={'Выполнено: ' + x.title + ', ' + projName(x.project)} checked={!!x.done} onChange={e => onMark(e.target.checked)} /></label>
  : <span className="dt-ck" aria-hidden="true">{x.src === 'pay' ? <IconCart /> : <IconMeter />}</span>);

const When = ({ x, now }: { x: Slot; now: number }) => <>{dayWord(x.day, now)}{x.time ? ', ' + x.time : ''}</>;

const more = (x: Slot): string => [x.place, x.visit?.repeat && REPEAT_LABEL[x.visit.repeat].toLowerCase()].filter(Boolean).join(', ');

const isLate = (x: Slot, now: number): boolean => !x.done && x.day < localDay(now);

export function DatesBox({ p, now, dispatch }: { p: Project; now: number; dispatch: Dispatch }) {
  const id = useId();
  const [edit, setEdit] = useState<{ was?: Visit } | null>(null);
  const [last, setLast] = useState<Visit | undefined>();
  const slots = slotsOf(p);
  const open = slots.filter(x => !x.done);
  const start = (was?: Visit) => { setLast(was); setEdit({ was }); };
  const drop = (x: Slot) => {
    if (!x.visit) return;
    dispatch({ t: 'visitDel', id: p.id, visit: x.visit.id });
    toastBack('Дата удалена: ' + x.title, () => dispatch({ t: 'bringBack' }));
    keepFocus('.dt-add');
  };
  return (
    <section className="pjh-data dt-box" aria-labelledby={id + 'h'}>
      <div className="pjh-data-h">
        <h4 id={id + 'h'}>Даты</h4>
        <Button className="dt-add" size="sm" variant="ghost" disabled={isFull(p)} onClick={() => start()}>Добавить дату</Button>
      </div>
      {slots.length > 0 && (
        <ul className="dt-list">
          {slots.map(x => (
            <li key={x.key} className={x.done ? 'done' : undefined} data-visit={x.visit?.id}>
              <Mark x={x} onMark={d => tick(x, d, dispatch)} />
              <span className="dt-t">
                {x.visit ? <button type="button" className="dt-open" aria-label={'Изменить: ' + x.title + ', ' + dayWord(x.day, now)} onClick={() => start(x.visit)}>{x.title}</button> : <span>{x.title}</span>}
                <small className={isLate(x, now) ? 'late' : undefined}><When x={x} now={now} />{isLate(x, now) ? ', просрочено' : ''}</small>
                {more(x) && <small>{more(x)}</small>}
                {x.note && <small>{x.note}</small>}
              </span>
              {!x.done && <IconButton label={'В календарь: ' + x.title} onClick={() => toCalendar([x], p.name, now)}><IconCalendar /></IconButton>}
              {x.visit && <IconButton label={'Удалить: ' + x.title} onClick={() => drop(x)}><IconTrash /></IconButton>}
            </li>
          ))}
        </ul>
      )}
      {!slots.length && <p className="muted">Замер, монтаж или сдача: добавьте день, и он появится в «Сроках».</p>}
      {slots.length > 0 && !p.sample && !isLive(p) && <p className="muted">{isArchived(p) ? 'Проект в архиве: в «Сроках» его дат нет.' : 'Объект сдан: в «Сроках» видна только повторная проверка.'}</p>}
      {isFull(p) && <p className="muted">Записано {VISIT_MAX} дат, это предел.</p>}
      {open.length > 1 && <Button size="sm" onClick={() => toCalendar(open, p.name, now)}><IconCalendar />Все даты в календарь</Button>}
      <DateSheet open={!!edit} list={[p]} was={edit ? edit.was : last} now={now} dispatch={dispatch} onClose={() => setEdit(null)} />
    </section>
  );
}

const GROUPS: [keyof Omit<Schedule, 'n'>, string][] = [['late', 'Просрочено'], ['today', 'Сегодня'], ['week', 'Ближайшие 7 дней'], ['later', 'Позже']];

export function DatesView({ list, s, sel, now, dispatch, onPick, onCreate }: { list: readonly Project[]; s: Schedule; sel?: string; now: number; dispatch: Dispatch; onPick: (id: string) => void; onCreate: () => void }) {
  const [add, setAdd] = useState(false);
  const live = list.filter(isLive);
  const order = [...live.filter(p => p.id === sel), ...live.filter(p => p.id !== sel)];
  const check = (x: Slot) => {
    tick(x, true, dispatch);
    keepFocus('.dt-new');
  };
  const button = <Button className="dt-new" variant={s.n ? 'default' : 'primary'} onClick={() => (live.length ? setAdd(true) : onCreate())}>{live.length ? 'Добавить дату' : 'Новый проект'}</Button>;
  return (
    <div className="dt-view">
      {s.n > 0 ? (
        <>
          <div className="dt-top"><p className="muted">Напомнит календарь телефона: нажмите значок календаря у даты.</p>{button}</div>
          {GROUPS.filter(([k]) => s[k].length).map(([k, title]) => (
            <section key={k} className={'box dt-g ' + k} aria-label={title}>
              <h3>{title} <span className="sec-n">{s[k].length}</span></h3>
              <ul className="dt-list">
                {s[k].map(x => (
                  <li key={x.key}>
                    <Mark x={x} onMark={() => check(x)} />
                    <span className="dt-t">
                      <button type="button" className="dt-open" aria-label={x.title + ', ' + projName(x.project) + ': открыть карточку объекта'} onClick={() => onPick(x.project.id)}>{x.title}</button>
                      <small>{[projName(x.project), x.project.address].filter(Boolean).join(' · ')}</small>
                      {more(x) && <small>{more(x)}</small>}
                      {x.note && <small>{x.note}</small>}
                      {x.clash && <Pill tone="warn">Пересекаются: {x.clash}</Pill>}
                    </span>
                    <span className={'dt-when' + (k === 'late' ? ' late' : '')}><When x={x} now={now} /></span>
                    <IconButton label={'В календарь: ' + x.title + ', ' + projName(x.project)} onClick={() => toCalendar([x], x.project.name, now)}><IconCalendar /></IconButton>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <Empty title="Дат пока нет" action={button}>
          {live.length ? 'Запишите замер, монтаж или сдачу. Здесь же появятся сроки оплаты и повторных проверок по всем объектам.' : 'Нет объектов в работе. Создайте проект и добавьте к нему даты.'}
        </Empty>
      )}
      <DateSheet open={add} list={order} now={now} dispatch={dispatch} onClose={() => setAdd(false)} />
    </div>
  );
}
