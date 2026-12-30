import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Project } from '../core/types';
import type { Visit } from '../core/visits';
import type { Notice, NoticeCtx, NoticeType, Place } from '../core/notices';
import type { NoticeView, SnoozeOption } from '../core/noticebox';
import type { Lib } from '../store/lib';
import type { Action } from '../store/reducer';
import { NOTICE_TYPES, canMute, demoNotices, noticesOf } from '../core/notices';
import { arrange, inQuiet, isUnread, popOf, popped, readAll, readOne, snoozeFor, snoozeOptions, syncBox, wake } from '../core/noticebox';
import { slotsOf } from '../core/schedule';
import { isTime } from '../core/visits';
import { localDay } from '../core/acts';
import { liveMark } from '../core/live';
import { packEstimate } from '../core/share';
import { plural } from '../core/format';
import { editBox, useBox } from '../store/noticebox';
import { DateSheet, isLive, tick, toCalendar } from './Dates';
import { estimateShareOf } from './estimateShare';
import { sentTotal } from './sentTotal';
import { loadPack } from './pack';
import { setNoticeCount } from './noticeCount';
import { Seg, Sheet } from './common';
import { Button, Field, IconButton, cx } from './kit';
import { Empty } from './fields';
import { MenuButton } from './MenuButton';
import type { MenuGroup } from './MenuButton';
import { IconAlert, IconBell, IconCalendar, IconClose, IconDoc, IconDown, IconList, IconMeter, IconPlus } from './Icons';
import { keepFocus } from './keepFocus';
import { toast } from './toast';
import '../styles/notices.css';

type Dispatch = (a: Action) => void;
type Go = (project: string, place: Place) => void;

const TICK_MS = 20_000;
const CALM_MS = 3000;
const POP_MS = 20_000;

const TYPE: Record<NoticeType, { label: string; hint: string; icon: ReactNode }> = {
  danger: { label: 'Опасные нарушения', hint: 'Нельзя выключить: пропадут, когда нарушение исправлено', icon: <IconAlert /> },
  date: { label: 'Даты объектов', hint: 'Замер, закупка, работы и сдача', icon: <IconCalendar /> },
  mine: { label: 'Свои напоминания', hint: 'К объекту, помещению или группе', icon: <IconBell /> },
  ready: { label: 'Не готово к сдаче', hint: 'Замеры, чек-лист, даты и подписи', icon: <IconList /> },
  stale: { label: 'Смета устарела', hint: 'Проект изменился после отправки сметы', icon: <IconDoc /> },
  old: { label: 'Старая проводка не проверена', hint: 'С этапа «Монтаж», если старый кабель остаётся', icon: <IconMeter /> }
};

const OLD_COUNT: Record<NoticeType, (n: number) => string> = {
  danger: n => 'нарушения на ' + n + ' ' + plural(n, ['объекте', 'объектах', 'объектах']),
  date: n => n + ' ' + plural(n, ['просроченная дата', 'просроченные даты', 'просроченных дат']),
  mine: n => n + ' ' + plural(n, ['напоминание', 'напоминания', 'напоминаний']),
  ready: n => 'не готовы к сдаче: ' + n,
  stale: n => 'сметы устарели: ' + n,
  old: n => 'старая проводка не проверена: ' + n
};

export const oldText = (list: readonly Notice[]): string => {
  const text = NOTICE_TYPES.flatMap(t => { const n = list.filter(x => x.type === t).length; return n ? [OLD_COUNT[t](n)] : []; }).join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1) + '.';
};

const tillText = (till: number, now: number): string => {
  const d = new Date(till);
  const time = d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  return localDay(till) === localDay(now) ? 'до ' + time : 'до ' + d.toLocaleDateString('ru', { day: 'numeric', month: 'long' }) + ', ' + time;
};

const visitOf = (list: readonly Project[], n: Notice) => {
  const p = list.find(x => x.id === n.project);
  return p && n.visit ? slotsOf(p).find(x => x.visit?.id === n.visit?.id) : undefined;
};

interface RowActs {
  go: (n: Notice, place: Place) => void;
  done: (n: Notice) => void;
  later: (n: Notice, o: SnoozeOption) => void;
  read: (n: Notice) => void;
  back: (n: Notice) => void;
  edit: (n: Notice, v: Visit) => void;
  calendar: (n: Notice) => void;
}

function Row({ n, unread, till, now, act }: { n: Notice; unread: boolean; till?: number; now: number; act: RowActs }) {
  const menu = (): MenuGroup[] => [
    { id: 'later', title: 'Отложить', items: snoozeOptions(n, Date.now()).map(o => ({ id: o.id, label: o.label, run: () => act.later(n, o) })) },
    {
      id: 'more',
      items: [
        ...(unread ? [{ id: 'read', label: 'Отметить прочитанным', run: () => act.read(n) }] : []),
        ...(n.visit ? [{ id: 'cal', label: 'В календарь телефона', run: () => act.calendar(n) }, { id: 'edit', label: n.type === 'mine' ? 'Изменить напоминание' : 'Изменить дату', run: () => act.edit(n, n.visit as Visit) }] : [])
      ]
    }
  ];
  const finish = n.visit && n.type !== 'ready';
  return (
    <li className={cx('nt', n.level === 'crit' && 'crit', n.late && 'late', unread && 'new')} data-notice={n.key}>
      <span className="nt-i" aria-hidden="true">{TYPE[n.type].icon}</span>
      <div className="nt-b">
        <h4>{unread && <span className="vh">Не прочитано. </span>}{n.title}</h4>
        <p className="nt-o">{n.name}</p>
        {n.text && <p>{n.text}</p>}
        {till !== undefined && <p className="nt-o">Отложено {tillText(till, now)}</p>}
        {n.items.length > 1 && (
          <details className="nt-more">
            <summary>Показать {n.items.length} {plural(n.items.length, ['пункт', 'пункта', 'пунктов'])}</summary>
            <ul>
              {n.items.map(x => <li key={x.id}><button type="button" onClick={() => act.go(n, x.place)}><b>{x.title}</b>{x.text && <span>{x.text}</span>}</button></li>)}
            </ul>
          </details>
        )}
        <div className="nt-a">
          <Button size="sm" variant="tonal" onClick={() => act.go(n, n.place)} aria-label={n.act + ': ' + n.title + ', ' + n.name}>{n.act}</Button>
          {finish && <Button size="sm" onClick={() => act.done(n)} aria-label={'Выполнено: ' + n.title + ', ' + n.name}>Выполнено</Button>}
          {till !== undefined
            ? <Button size="sm" variant="quiet" onClick={() => act.back(n)} aria-label={'Вернуть сейчас: ' + n.title + ', ' + n.name}>Вернуть сейчас</Button>
            : <MenuButton className="btn sm quiet" label={'Отложить: ' + n.title + ', ' + n.name} trigger={<>Отложить<IconDown className="dd-c" /></>} groups={menu} end />}
        </div>
      </div>
    </li>
  );
}

const Group = ({ title, list, children }: { title: string; list: readonly Notice[]; children: (n: Notice) => ReactNode }) => (list.length ? (
  <section className="nt-g" aria-label={title}>
    <h3>{title} <span className="sec-n">{list.length}</span></h3>
    <ul className="box nt-list">{list.map(children)}</ul>
  </section>
) : null);

function Settings() {
  const box = useBox();
  const { off, quiet } = box;
  const time = (k: 'from' | 'to') => (e: { target: { value: string } }) => { const v = e.target.value; if (isTime(v)) editBox(b => ({ ...b, quiet: { ...b.quiet, [k]: v } })); };
  return (
    <>
      <section className="box nt-set" aria-labelledby="nt-types">
        <h3 id="nt-types">О чём напоминать</h3>
        <ul>
          {NOTICE_TYPES.map(t => (
            <li key={t}>
              <label>
                <input type="checkbox" checked={!canMute(t) || !off.includes(t)} disabled={!canMute(t)} onChange={e => { const on = e.target.checked; editBox(b => ({ ...b, off: on ? b.off.filter(x => x !== t) : [...b.off, t] })); }} />
                <span><b>{TYPE[t].label}</b><small>{TYPE[t].hint}</small></span>
              </label>
            </li>
          ))}
        </ul>
      </section>
      <section className="box nt-set" aria-labelledby="nt-quiet">
        <h3 id="nt-quiet">Тихие часы</h3>
        <ul>
          <li>
            <label>
              <input type="checkbox" checked={quiet.on} onChange={e => { const on = e.target.checked; editBox(b => ({ ...b, quiet: { ...b.quiet, on } })); }} />
              <span><b>Не показывать сообщения в тихие часы</b><small>Список и число на колокольчике обновляются как обычно</small></span>
            </label>
          </li>
        </ul>
        {quiet.on && (
          <div className="nt-hours">
            <Field id="ntFrom" label="С"><input id="ntFrom" type="time" value={quiet.from} onChange={time('from')} /></Field>
            <Field id="ntTo" label="До"><input id="ntTo" type="time" value={quiet.to} onChange={time('to')} /></Field>
          </div>
        )}
      </section>
      <p className="muted nt-note">Когда Ampli закрыт, напоминает календарь телефона: откройте «Отложить» у даты и нажмите «В календарь телефона». Настройки хранятся на этом устройстве.</p>
    </>
  );
}

function Center({ open, onClose, list, all, demo, view, project, onProject, now, cur, dispatch, onGo }: {
  open: boolean;
  onClose: () => void;
  list: readonly Project[];
  all: readonly Notice[];
  demo: readonly Notice[];
  view: NoticeView;
  project: string;
  onProject: (id: string) => void;
  now: number;
  cur: string;
  dispatch: Dispatch;
  onGo: Go;
}) {
  const box = useBox();
  const [tab, setTab] = useState<'list' | 'set'>('list');
  const [form, setForm] = useState<{ on: boolean; p?: Project; was?: Visit }>({ on: false });
  const names = [...new Map(all.map(n => [n.project, n.name])).entries()].sort((x, y) => x[1].localeCompare(y[1], 'ru'));
  const live = list.filter(p => isLive(p) || (p.id === cur && !!p.demo));
  const first = project || cur;
  const targets = form.p ? [form.p] : [...live.filter(p => p.id === first), ...live.filter(p => p.id !== first)];
  const { old, crit, today, before, later } = view;
  const school = arrange({ ...box, base: [] }, demo, now);
  const lesson = [...school.crit, ...school.today, ...school.before];
  const shown = lesson.length + school.later.length;
  const main = [...old, ...crit, ...today, ...before, ...lesson];
  const fresh = main.filter(n => isUnread(box, n));
  const gone = () => keepFocus('.nt .btn', '.nt-add');
  const act: RowActs = {
    go: (n, place) => { editBox(b => readOne(b, n)); onClose(); onGo(n.project, place); },
    done: n => { const x = visitOf(list, n); if (x) tick(x, true, dispatch); gone(); },
    later: (n, o) => {
      const was = box;
      editBox(b => snoozeFor(b, n, o.till, Date.now()));
      toast('Отложено ' + tillText(o.till, Date.now()) + ': ' + n.title, { tone: 'ok', label: 'Вернуть', run: () => editBox(b => ({ ...wake(b, n), seen: { ...b.seen, [n.key]: was.seen[n.key] ?? { at: Date.now() } } })) });
      gone();
    },
    read: n => editBox(b => readOne(b, n)),
    back: n => { editBox(b => wake(b, n)); gone(); },
    edit: (n, v) => setForm({ on: true, p: list.find(p => p.id === n.project), was: v }),
    calendar: n => { const x = visitOf(list, n); if (x) toCalendar([x], x.project.name, Date.now()); }
  };
  const row = (n: Notice) => <Row key={n.key} n={n} unread={isUnread(box, n)} now={now} act={act} />;
  const waits = (n: Notice) => <Row key={n.key} n={n} unread={false} till={box.snooze[n.key]?.till} now={now} act={act} />;
  return (
    <Sheet open={open} onClose={onClose} title="Уведомления" kind="panel" name="notices">
      <Seg name="ntView" label="Что показать" value={tab} items={[['list', 'Список'], ['set', 'Настройки']]} onChange={setTab} />
      {tab === 'set' ? <Settings /> : (
        <>
          <div className="nt-top">
            {names.length > 1 && (
              <select aria-label="Объект" value={project} onChange={e => onProject(e.target.value)}>
                <option value="">Все объекты</option>
                {names.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            )}
            {live.length > 0 && <Button className="nt-add" onClick={() => setForm({ on: true })}><IconPlus />Добавить напоминание</Button>}
            {fresh.length > 0 && <Button variant="quiet" onClick={() => { editBox(b => readAll(b, main)); keepFocus('.nt-add'); }}>Прочитать все</Button>}
          </div>
          {old.length > 0 && (
            <section className="box nt-old" aria-labelledby="nt-old">
              <h3 id="nt-old">Накопилось раньше</h3>
              <p>{oldText(old)}</p>
              <details className="nt-more">
                <summary>Показать {old.length} {plural(old.length, ['уведомление', 'уведомления', 'уведомлений'])}</summary>
                <ul className="nt-list">{old.map(row)}</ul>
              </details>
              <Button size="sm" onClick={() => { editBox(b => readAll(b, old)); keepFocus('.nt-add'); }}>Отметить прочитанным</Button>
            </section>
          )}
          <Group title="Критичные" list={crit}>{row}</Group>
          <Group title="Сегодня" list={today}>{row}</Group>
          <Group title="Раньше" list={before}>{row}</Group>
          <Group title="Отложенные" list={later}>{waits}</Group>
          {shown > 0 && (
            <section className="nt-g" aria-labelledby="nt-demo">
              <h3 id="nt-demo">Учебные уведомления <span className="sec-n">{shown}</span></h3>
              <p className="muted">Только для открытого примера: сами не всплывают и в число на колокольчике не входят.</p>
              <ul className="box nt-list">
                {lesson.map(row)}
                {school.later.map(waits)}
              </ul>
            </section>
          )}
          {!main.length && !later.length && !shown && (
            <Empty title="Всё под рукой, напоминать не о чем">Здесь появятся нарушения, даты объектов, ваши напоминания и сметы, которые устарели после правок.</Empty>
          )}
        </>
      )}
      <DateSheet open={form.on} list={targets} was={form.was} first="own" now={now} dispatch={dispatch} onClose={() => setForm(f => ({ ...f, on: false }))} />
    </Sheet>
  );
}

const isBusy = (): boolean => {
  const at = document.activeElement;
  return document.visibilityState !== 'visible'
    || (at instanceof HTMLElement && at.matches('input:not([type=checkbox],[type=radio]),textarea,select'))
    || document.querySelector('.sheet:not([hidden],[data-kind=page]),.dd-pop,.toast,.tour') !== null;
};

function Strip({ n, onOpen, onClose }: { n: Notice; onOpen: () => void; onClose: () => void }) {
  const [hold, setHold] = useState(false);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (hold) return undefined;
    const t = window.setTimeout(() => close(), POP_MS);
    return () => window.clearTimeout(t);
  }, [hold]);
  return (
    <div className={cx('ab-note', n.level === 'crit' && 'crit')} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <span className="ab-note-i" aria-hidden="true">{TYPE[n.type].icon}</span>
      <p><b>{n.title}</b><span>{n.type === 'mine' ? n.text + '. ' + n.name : n.name}</span></p>
      <Button size="sm" variant="tonal" onClick={onOpen}>{n.act}</Button>
      <IconButton label="Закрыть уведомление" onClick={onClose}><IconClose /></IconButton>
    </div>
  );
}

export interface NoticeProps {
  open: boolean;
  onClose: () => void;
  list: readonly Project[];
  cur: string;
  lib: Lib;
  dispatch: Dispatch;
  onGo: Go;
}

export function NoticeCenter({ open, onClose, list, cur, lib, dispatch, onGo }: NoticeProps) {
  const box = useBox();
  const [now, setNow] = useState(() => Date.now());
  const [project, setProject] = useState('');
  const [pop, setPop] = useState<string | null>(null);
  const { brand, prices, labor, tiers } = lib;
  const packKey = loadPack().join();
  const ctx = useMemo((): NoticeCtx => {
    const part = { brand, prices, labor, tiers };
    return {
      brand,
      pack: packKey.split(','),
      total: (p, a) => sentTotal(p, a, part),
      linkSame: p => p.live?.mark === liveMark(packEstimate(estimateShareOf({ ...p, updated: 1 }, part, 1)))
    };
  }, [brand, prices, labor, tiers, packKey]);
  const all = useMemo(() => noticesOf(list, ctx, now, box.off), [list, ctx, now, box.off]);
  const demos = useMemo(() => list.flatMap(p => demoNotices(p, ctx, now, box.off)), [list, ctx, now, box.off]);
  const demo = useMemo(() => demos.filter(n => n.project === cur), [demos, cur]);
  const seen = all.some(n => n.project === project) ? project : '';
  const view = useMemo(() => arrange(box, all, now, seen), [box, all, now, seen]);
  const count = useMemo(() => (seen ? arrange(box, all, now).count : view.count), [box, all, now, seen, view]);

  useEffect(() => {
    const step = () => setNow(Date.now());
    const t = window.setInterval(step, TICK_MS);
    window.addEventListener('focus', step);
    document.addEventListener('visibilitychange', step);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('focus', step);
      document.removeEventListener('visibilitychange', step);
    };
  }, []);

  useEffect(() => {
    editBox(b => syncBox(b, [...all, ...demos], list.filter(p => !p.sample).map(p => p.id), Date.now()));
  }, [all, demos, list, now]);

  useEffect(() => {
    setNoticeCount(count);
  }, [count]);
  useEffect(() => () => setNoticeCount(0), []);

  const due = popOf(box, all, now);
  const touched = useRef(0);
  useEffect(() => {
    const mark = () => { touched.current = Date.now(); };
    const on = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchmove'] as const;
    on.forEach(e => document.addEventListener(e, mark, { capture: true, passive: true }));
    return () => on.forEach(e => document.removeEventListener(e, mark, { capture: true }));
  }, []);
  const show = useEffectEvent(() => {
    if (!due || Date.now() - touched.current < CALM_MS || isBusy() || inQuiet(box.quiet, Date.now())) return;
    editBox(b => popped(b, due.notice.key, due.stamp));
    setPop(due.notice.key);
  });
  const waiting = !!due && !open;
  useEffect(() => {
    if (!waiting) return undefined;
    const t = window.setInterval(() => show(), 1000);
    return () => window.clearInterval(t);
  }, [waiting]);

  const slot = document.getElementById('ab-note');
  const popNow = open ? undefined : all.find(n => n.key === pop);
  return (
    <>
      <Center open={open} onClose={onClose} list={list} all={all} demo={seen ? [] : demo} view={view} project={seen} onProject={setProject} now={now} cur={cur} dispatch={dispatch} onGo={onGo} />
      {slot && popNow && createPortal(<Strip key={popNow.key} n={popNow} onClose={() => { setPop(null); keepFocus('.ab-bell'); }} onOpen={() => { editBox(b => readOne(b, popNow)); setPop(null); onGo(popNow.project, popNow.place); }} />, slot)}
    </>
  );
}

