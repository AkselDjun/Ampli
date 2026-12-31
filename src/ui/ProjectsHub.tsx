import type { DragEvent, ReactNode } from 'react';
import { useMemo, useState } from 'react';
import type { Project } from '../core/types';
import type { Demos } from '../app/useDemos';
import type { Action } from '../store/reducer';
import type { StageAct } from '../core/stage';
import { HANDOVER_STAGE, STAGES, stageNext, stageOf } from '../core/stage';
import { cfgN } from '../core/calc';
import { netLine } from '../core/netline';
import { fmt, plural } from '../core/format';
import { slug } from '../core/project';
import { backupWhen, dataStats } from '../core/exchange';
import { initials, insideLabel, whenLabel } from '../core/recent';
import { TIER_TITLE } from '../core/deal';
import { PROJ_FILTERS, PROJ_SORTS, SORT_LABEL, filterCounts, isArchived, matchFilter, matchQuery, projCtx, projMoney, projNext, projSummary, sortProjects } from '../core/projlist';
import type { ProjFilter, ProjSort } from '../core/projlist';
import { useLib } from '../store/LibContext';
import { leftToGet, projBill } from './payLeft';
import { normImpact } from '../core/normdiff';
import { waitInfo } from '../core/nudge';
import { referencedPhotoIds } from '../core/photos';
import { copyPhotos } from '../store/photos';
import { toastBad, toastOk } from './toast';
import type { TeamPlace } from './CloudSync';
import { ArmButton, Seg, Sheet } from './common';
import { projName, schedule } from '../core/schedule';
import { expandProject } from './part/expand';
import { DatesBox, DatesView } from './Dates';
import { canShareProject, shareProjectFile } from './projectFile';
import { SendMenu } from './SendMenu';
import { shareUrl } from '../core/share';
import { shareText } from '../core/message';
import { CloudLine } from './CloudLine';
import { useAccount } from './account';
import { Button, Field, Kpi, KpiStrip, Pill } from './kit';
import { MenuButton } from './MenuButton';
import type { MenuGroup } from './MenuButton';
import { IconClose, IconCopy, IconDown, IconDownload, IconBook, IconFolder, IconGrid, IconSearch, IconSend, IconShare, IconSort, IconTrash, IconUpload, IconUser } from './Icons';
import { BP, useMedia } from './media';
import '../styles/projects.css';
import '../styles/kpis.css';

const SHORT = ['Расчёт', 'Смета', 'Монтаж', 'Приёмка', 'Сдан'];
const STAGE_FILTERS: ProjFilter[] = ['s0', 's1', 's2', 's3', 's4'];

const FILTER_LABEL: Record<ProjFilter, string> = {
  all: 'Все', work: 'В работе', s0: STAGES[0].name, s1: STAGES[1].name, s2: STAGES[2].name, s3: STAGES[3].name, s4: STAGES[4].name, due: 'Пора проверить', norms: 'Новая редакция норм', archive: 'Архив'
};

const money = (n: number): string => fmt(n, 0);

const kindOf = (p: Project): string => (cfgN(p.cfg).house ? 'house' : 'flat');

export interface HubActions {
  open: (id: string) => void;
  act: (a: StageAct) => void;
  link: (id: string) => void;
  nudge: (id: string) => void;
  team?: (at: TeamPlace | null) => void;
  save: (p: Project) => void;
  tpl: (p: Project) => void;
  file: () => void;
  drop: (f: File) => void;
  backup: () => void;
  saving: boolean;
  create: () => void;
  demos: Demos;
  blank: () => void;
  lib: () => void;
  auto?: () => void;
}

function Ava({ p }: { p: Project }) {
  return <span className={'pjh-ava ' + kindOf(p)} aria-hidden="true">{initials(p.name || 'Без названия')}</span>;
}

function StagePill({ n }: { n: number }) {
  return <span className={'pjh-pill st' + n}><i aria-hidden="true" />{STAGES[n].name}</span>;
}

function StageDots({ n }: { n: number }) {
  return <span className={'pjh-dots st' + n} aria-hidden="true">{STAGES.map((s, i) => <i key={s.name} className={i <= n ? 'on' : undefined} />)}</span>;
}

function Tags({ p, cur, now }: { p: Project; cur: boolean; now: number }) {
  return (
    <>
      {cur && <span className="pjh-tag cur">Открыт</span>}
      {p.sample && <span className="pjh-tag">Пример</span>}
      {isArchived(p) && <span className="pjh-tag">В архиве</span>}
      {normImpact(p, now).length > 0 && <span className="pjh-tag norms">Новые нормы</span>}
    </>
  );
}

function Sum({ p, now }: { p: Project; now: number }) {
  const m = projMoney(p);
  if (!m) return <span className="pjh-sum none"><span aria-hidden="true">—</span><span className="vh">Сметы нет</span></span>;
  return (
    <span className="pjh-sum">
      <b>{money(m.total)}<span className="vh"> BYN</span></b>
      <small>{m.agreed ? 'согласовано' : 'отправлено ' + whenLabel(m.at ?? now, now)}</small>
    </span>
  );
}

const crewLabel = (p: Project): string => (p.team?.who.length ? 'Бригада: ' + p.team.who.length : 'Дать бригаде');

async function copyProject(p: Project, dispatch: (a: Action) => void): Promise<void> {
  const done = () => toastOk('Открыта копия проекта «' + (p.name || 'Без названия') + '»');
  const ids = referencedPhotoIds([p]);
  if (!ids.size) {
    dispatch({ t: 'dupProject', id: p.id });
    done();
    return;
  }
  try {
    const photos = await copyPhotos(ids);
    dispatch({ t: 'dupProject', id: p.id, photos });
    done();
  } catch (e) {
    void e;
    dispatch({ t: 'dupProject', id: p.id });
    toastBad('Проект скопирован без фото: на устройстве не хватило места');
  }
}

function menuOf(p: Project, cur: string, now: number, go: HubActions, dispatch: (a: Action) => void, onDel: (p: Project) => void, onCard?: (id: string) => void): MenuGroup[] {
  const arch = isArchived(p);
  return [
    {
      id: 'main',
      items: [
        ...(p.id !== cur ? [{ id: 'open', label: 'Открыть', run: () => go.open(p.id) }] : []),
        ...(onCard ? [{ id: 'card', label: 'Карточка объекта', hint: 'Этап, смета, адрес и заказчик', run: () => onCard(p.id) }] : []),
        ...(p.part ? [] : [{ id: 'link', label: 'Ссылка для заказчика', hint: 'Смета, этапы и оплата без регистрации', icon: <IconShare />, run: () => go.link(p.id) }]),
        ...(p.part ? [{ id: 'full', label: 'Расширить до полного', hint: 'Новый проект всего объекта, этот останется', icon: <IconGrid />, run: () => void expandProject(p, dispatch) }] : []),
        ...(waitInfo(p, now) ? [{ id: 'nudge', label: 'Напомнить о смете', hint: 'Готовый текст для Viber или Telegram', icon: <IconSend />, run: () => go.nudge(p.id) }] : []),
        ...(go.team && !p.part && (p.demo ? p.team : !p.sample) && !arch ? [{ id: 'team', label: crewLabel(p), hint: 'Кто работает, задачи и отметки с объекта', icon: <IconUser />, run: () => go.team?.({ id: p.id }) }] : []),
        { id: 'save', label: 'Сохранить файлом', icon: <IconDownload />, run: () => go.save(p) },
        { id: 'dup', label: 'Копировать проект', icon: <IconCopy />, run: () => void copyProject(p, dispatch) },
        ...(p.part ? [] : [{ id: 'tpl', label: 'Сохранить как шаблон', icon: <IconGrid />, run: () => go.tpl(p) }])
      ]
    },
    {
      id: 'end',
      items: [
        { id: 'arch', label: arch ? 'Вернуть из архива' : 'В архив', icon: <IconFolder />, run: () => dispatch({ t: 'archiveProject', id: p.id, on: !arch }) },
        { id: 'del', label: 'Удалить…', icon: <IconTrash />, run: () => onDel(p) }
      ]
    }
  ];
}

function NormsBox({ p, cur, now, go, dispatch }: { p: Project; cur: boolean; now: number; go: HubActions; dispatch: (a: Action) => void }) {
  const list = normImpact(p, now);
  if (!list.length) return null;
  return list.map(({ change, groups }) => (
    <section key={change.at} className="pjh-norms" aria-label="Новая редакция норм">
      <h4>Новая редакция норм</h4>
      <p>С {change.date} действует {change.doc}, {change.point}. {change.text}</p>
      <p>Проверьте {groups.length > 1 ? 'группы' : 'группу'}:</p>
      <ul>
        {groups.map(g => (
          <li key={g.id}>{cur
            ? <button type="button" className="pjh-norms-g" onClick={() => go.act({ label: '', sheet: 'group', group: g.id })}><b>{g.no}</b>{g.name}</button>
            : <span className="pjh-norms-g"><b>{g.no}</b>{g.name}</span>}</li>
        ))}
      </ul>
      <Button size="sm" variant="tonal" onClick={() => dispatch({ t: 'normsOk', id: p.id, at: change.at })}>Отметить как учтённое</Button>
    </section>
  ));
}

const SENDS = ['open', 'link', 'save'];

function Card({ p, cur, now, go, dispatch, onDel }: { p: Project; cur: boolean; now: number; go: HubActions; dispatch: (a: Action) => void; onDel: (p: Project) => void }) {
  const [edit, setEdit] = useState(false);
  const { lib } = useLib();
  const bill = useMemo(() => projBill(p, lib), [p, lib]);
  const n = stageOf(p);
  const nx = projNext(p, now);
  const act = cur && !p.part && !isArchived(p) ? stageNext(n, n === 0 || n === HANDOVER_STAGE ? projCtx(p) : { live: 1, bad: 0 }).act : undefined;
  const m = projMoney(p);
  const orders = p.orders ?? [];
  const extra = orders.length && m ? m.total - (p.deal?.total ?? p.sent?.total ?? m.total) : 0;
  const set = (field: 'name' | 'address' | 'client' | 'author') => (e: { target: { value: string } }) => dispatch({ t: 'meta', id: p.id, field, value: e.target.value });
  const [swap, setSwap] = useState(false);
  const more = menuOf(p, cur ? p.id : '', now, go, dispatch, onDel).map(g => ({ ...g, items: g.items.filter(x => !SENDS.includes(x.id)) }));
  if (cur && !p.part) more.splice(1, 0, { id: 'swap', items: [{ id: 'swap', label: 'Начать с нуля…', hint: 'Убрать группы и смету, оставить название и адрес', icon: <IconGrid />, run: () => setSwap(true) }] });
  const facts: [string, ReactNode][] = [];
  if (m) facts.push([m.agreed ? 'Смета согласована' : 'Смета отправлена', money(m.total - extra) + ' BYN']);
  if (p.deal) facts.push(['Вариант', TIER_TITLE[p.deal.tier] + ' · ' + whenLabel(p.deal.at, now)]);
  if (orders.length) facts.push(['Изменения после сметы', orders.length + ' · ' + (extra >= 0 ? '+ ' : '− ') + money(Math.abs(extra)) + ' BYN']);
  if (bill) {
    facts.push(['Получено', fmt(bill.got, 2) + ' BYN']);
    if (bill.over > 0) facts.push(['Переплата', fmt(bill.over, 2) + ' BYN']);
    else if (bill.left !== null) facts.push(['Осталось получить', fmt(bill.left, 2) + ' BYN']);
  }
  return (
    <div className="pjh-card">
      <div className="pjh-card-h">
        <Ava p={p} />
        <div className="pjh-card-t">
          <h3>{p.name || 'Без названия'}</h3>
          <p>{p.part ? '' : netLine(cfgN(p.cfg)) + ' · '}{insideLabel(p)}</p>
        </div>
      </div>
      <div className="pjh-card-b">
        <div className="pjh-steps" role="img" aria-label={'Этап: ' + STAGES[n].name + ', ' + (n + 1) + ' из ' + STAGES.length}>
          {SHORT.map((s, i) => <span key={s} className={i < n ? 'done' : i === n ? 'now' : undefined}><i />{s}</span>)}
        </div>
        <div className={'pjh-next' + (nx.tone ? ' ' + nx.tone : '')}>
          <span>{nx.text}</span>
          {waitInfo(p, now)?.due ? <Button size="sm" variant="tonal" onClick={() => go.nudge(p.id)}>Напомнить</Button> : act && <Button size="sm" variant="tonal" onClick={() => go.act(act)}>{act.label}</Button>}
        </div>
        <NormsBox p={p} cur={cur} now={now} go={go} dispatch={dispatch} />
        {facts.length > 0 && <dl className="pjh-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        <DatesBox p={p} now={now} dispatch={dispatch} />
        <section className="pjh-data" aria-label="Данные объекта">
          <div className="pjh-data-h">
            <h4>Данные объекта</h4>
            <Button size="sm" variant="ghost" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? 'Готово' : 'Изменить'}</Button>
          </div>
          {edit ? (
            <div className="meta-grid">
              <Field id={'pjName-' + p.id} label="Название" wide><input id={'pjName-' + p.id} type="text" autoComplete="off" maxLength={80} value={p.name} onChange={set('name')} /></Field>
              <Field id={'pjAddr-' + p.id} label="Объект, адрес" wide><input id={'pjAddr-' + p.id} type="text" autoComplete="off" maxLength={120} value={p.address} onChange={set('address')} /></Field>
              <Field id={'pjClient-' + p.id} label="Заказчик"><input id={'pjClient-' + p.id} type="text" autoComplete="off" maxLength={80} value={p.client} onChange={set('client')} /></Field>
              <Field id={'pjAuthor-' + p.id} label="Исполнитель"><input id={'pjAuthor-' + p.id} type="text" autoComplete="off" maxLength={80} value={p.author} onChange={set('author')} /></Field>
            </div>
          ) : (
            <dl className="pjh-facts">
              <div><dt>Адрес</dt><dd>{p.address || <span className="muted">не указан</span>}</dd></div>
              <div><dt>Заказчик</dt><dd>{p.client || <span className="muted">не указан</span>}</dd></div>
              <div><dt>Исполнитель</dt><dd>{p.author || <span className="muted">не указан</span>}</dd></div>
            </dl>
          )}
        </section>
        {swap && cur && (
          <section className="pjh-swap" aria-labelledby={'pjh-swap-' + p.id}>
            <h4 id={'pjh-swap-' + p.id}>Начать этот проект с нуля</h4>
            <div className="data-row">
              <ArmButton size="sm" variant="danger" label="Начать с нуля" armedLabel="Удалить группы и смету?" onRun={go.blank} />
              <Button size="sm" variant="quiet" onClick={() => setSwap(false)}>Отмена</Button>
            </div>
          </section>
        )}
      </div>
      <div className="pjh-card-f">
        <Button variant="primary" onClick={() => go.open(p.id)}>{cur ? (p.part ? 'К работам' : 'К группам') : 'Открыть проект'}</Button>
        <SendMenu
          key={p.id}
          id={'msg-' + p.id}
          label="Отправить проект"
          face="Отправить"
          url={() => shareUrl(p, window.location.href)}
          text={u => shareText('project', p, u)}
          link="Ссылка на проект"
          linkHint="Проект целиком, без фото"
          qr={{ label: 'QR-код проекта', big: 'Проект слишком большой для QR-кода. Отправьте ссылку.' }}
          first={p.part ? [] : [{ id: 'client', label: 'Смета заказчику', hint: 'Смета, этапы и оплата без регистрации', icon: <IconShare />, run: () => go.link(p.id) }]}
          file={{ name: 'ampli-' + slug(p.name) + '.json', save: () => go.save(p), ...(canShareProject(p) ? { send: () => { void shareProjectFile(p); } } : {}) }}
        />
        <MenuButton className="icon-btn" label="Другие действия" trigger={<span aria-hidden="true" className="pjh-dots3">•••</span>} groups={more} end />
      </div>
    </div>
  );
}

function BackupKpi({ list, last, now, busy, onBackup }: { list: Project[]; last: number; now: number; busy: boolean; onBackup: () => void }) {
  const s = dataStats(list, last, now);
  if (!s.projects) return null;
  const when = backupWhen(s.days);
  const word = (n: number) => plural(n, ['проект', 'проекта', 'проектов']);
  return (
    <Kpi className="pjh-kpi pjh-bk" tone={s.due ? 'warn' : undefined} label="Резервная копия" text={s.days === null || s.days < 2} value={s.days === null ? 'Не сохранялась' : s.days < 2 ? when[0].toUpperCase() + when.slice(1) : s.days} unit={s.days !== null && s.days >= 2 ? plural(s.days, ['день', 'дня', 'дней']) + ' назад' : undefined} sub={s.days === null ? 'все проекты, фото и «Мои данные» в файл' : s.changed ? 'изменено ' + s.changed + ' ' + word(s.changed) : 'изменений нет'} action={<Button size="sm" variant={s.due ? 'tonal' : 'default'} busy={busy} onClick={onBackup}><IconDownload />Сохранить копию</Button>} />
  );
}

const hasFiles = (e: DragEvent): boolean => Array.from(e.dataTransfer?.types ?? []).includes('Files');

export function ProjectsHub({ list, cur, now, last, dispatch, go, at }: { at?: { id: string; n: number }; list: Project[]; cur: string; now: number; last: number; dispatch: (a: Action) => void; go: HubActions }) {
  const desk = useMedia(BP.desktop);
  const phone = useMedia(BP.tablet);
  const own = list.some(p => !p.sample);
  const [over, setOver] = useState(false);
  const [view, setView] = useState<'list' | 'dates'>('list');
  const dates = useMemo(() => schedule(list, now), [list, now]);
  const late = dates.late.length;
  const byDates = own && view === 'dates';
  const [filter, setFilter] = useState<ProjFilter>('all');
  const [sort, setSort] = useState<ProjSort>('recent');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string>(cur);
  const [card, setCard] = useState<string | null>(null);
  const [aimed, setAimed] = useState(0);
  if (at && at.n !== aimed) {
    setAimed(at.n);
    setView('list');
    setSel(at.id);
    if (!desk) setCard(at.id);
  }
  const [del, setDel] = useState<Project | null>(null);
  const cloud = !!useAccount();
  const counts = useMemo(() => filterCounts(list, now), [list, now]);
  const sum = useMemo(() => projSummary(list, now), [list, now]);
  const { lib } = useLib();
  const owed = useMemo(() => leftToGet(list, lib), [list, lib]);
  const f: ProjFilter = counts[filter] > 0 || filter === 'all' ? filter : 'all';
  const shown = useMemo(() => sortProjects(list.filter(p => matchFilter(p, f, now) && matchQuery(p, q)), sort), [list, f, now, q, sort]);
  const selP = list.find(p => p.id === sel) ?? list.find(p => p.id === cur) ?? list[0];
  const cardP = card ? list.find(p => p.id === card) : undefined;
  const onDel = (p: Project) => { setCard(null); setDel(p); };
  const chips = PROJ_FILTERS.filter(x => x === 'all' || counts[x] > 0 || x === f);
  const stageWords = sum.byStage.map((k, i) => (k ? SHORT[i].toLowerCase() + ' ' + k : '')).filter(Boolean).join(' · ');
  const sortMenu: MenuGroup[] = [{ id: 'sort', title: 'Порядок', items: PROJ_SORTS.map(s => ({ id: s, label: SORT_LABEL[s], current: s === sort, run: () => setSort(s) })) }];
  const moreMenu: MenuGroup[] = [{
    id: 'more',
    items: [
      { id: 'file', label: 'Открыть файл', hint: desk ? 'Или перетащите его в окно' : 'Проект или резервная копия .json', icon: <IconFolder />, run: go.file },
      { id: 'backup', label: 'Сохранить резервную копию', hint: 'Все проекты, фото и «Мои данные»', icon: <IconDownload />, run: go.backup },
      ...(go.auto ? [{ id: 'auto', label: 'Автокопии', hint: 'Копии за последние 7 дней', icon: <IconFolder />, run: go.auto }] : []),
      { id: 'demos', label: list.some(p => p.demo) ? 'Создать примеры заново' : 'Создать примеры', hint: 'Дом, квартира и частичный ремонт', run: go.demos.renew },
      ...(list.some(p => p.demo) ? [{ id: 'nodemos', label: 'Удалить примеры', hint: 'Ваши проекты останутся', icon: <IconTrash />, run: go.demos.drop }] : []),
      { id: 'lib', label: 'Мои данные', hint: 'Реквизиты, шаблоны и цены', icon: <IconBook />, run: go.lib }
    ]
  }];
  const about = (
    <>
      {own && <KpiStrip label="Сводка по объектам" className="pjh-kpis">
        <Kpi className="pjh-kpi" label="В работе" value={sum.work} unit={plural(sum.work, ['объект', 'объекта', 'объектов'])} sub={stageWords || 'Нет объектов в работе'} />
        <Kpi className="pjh-kpi" tone={sum.waiting.late ? 'warn' : undefined} label="Ждут ответа заказчика" value={sum.waiting.n ? money(sum.waiting.total) : '—'} unit={sum.waiting.n > 0 ? 'BYN' : undefined} sub={sum.waiting.n ? sum.waiting.n + ' ' + plural(sum.waiting.n, ['смета', 'сметы', 'смет']) + (sum.waiting.late ? ', пора напомнить: ' + sum.waiting.late : sum.waiting.since ? ', первая ' + whenLabel(sum.waiting.since, now) : '') : 'Нет отправленных смет'} />
        {owed.n > 0
          ? <Kpi className="pjh-kpi" label="Осталось получить" value={money(owed.total)} unit="BYN" sub={owed.n + ' ' + plural(owed.n, ['объект', 'объекта', 'объектов']) + (sum.agreed.n ? ', согласовано и не сдано ' + money(sum.agreed.total) + ' BYN' : '')} />
          : <Kpi className="pjh-kpi" label="Согласовано, не сдано" value={sum.agreed.n ? money(sum.agreed.total) : '—'} unit={sum.agreed.n > 0 ? 'BYN' : undefined} sub={sum.agreed.n ? sum.agreed.n + ' ' + plural(sum.agreed.n, ['объект', 'объекта', 'объектов']) + ' в работе' : 'Нет согласованных смет'} />}
        {late > 0 ? <Kpi className="pjh-kpi" tone="warn" label="Просрочено" value={late} unit={plural(late, ['дата', 'даты', 'дат'])} sub={dates.late[0].title + ', ' + projName(dates.late[0].project)} onClick={() => setView('dates')} /> : <Kpi className="pjh-kpi" tone={sum.due.n ? 'warn' : undefined} label="Пора проверить" value={sum.due.n} unit={plural(sum.due.n, ['объект', 'объекта', 'объектов'])} sub={sum.due.first ? sum.due.first.name || 'Без названия' : 'Плановых проверок нет'} />}
        <BackupKpi list={list} last={last} now={now} busy={go.saving} onBackup={go.backup} />
      </KpiStrip>}
      <CloudLine offer={own} />
    </>
  );
  return (
    <div
      className={'pjh' + (desk ? ' desk' : '')}
      onDragOver={e => { if (!hasFiles(e)) return; e.preventDefault(); setOver(true); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={e => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) go.drop(f);
      }}
    >
      <div className="pjh-main">
        {own && (
          <div className="pjh-mode">
            <Seg name="pjhView" label="Что показать" value={view} items={[['list', 'Объекты'], ['dates', 'Сроки']]} onChange={setView} />
            {late > 0 && <Pill tone="warn">Просрочено: {late}</Pill>}
          </div>
        )}
        {byDates ? <DatesView list={list} s={dates} sel={selP?.id} now={now} dispatch={dispatch} onPick={id => (desk ? setSel(id) : setCard(id))} onCreate={go.create} /> : <>
        <div className="pjh-top">
          <h3 className="pjh-title">Все проекты <span className="muted">{counts.all}</span></h3>
          <div className="pjh-find">
            <IconSearch />
            <input type="search" aria-label="Найти проект по названию, адресу, заказчику или исполнителю" placeholder="Название, адрес или заказчик" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} />
          </div>
          <MenuButton className="btn pjh-sort" label={'Порядок: ' + SORT_LABEL[sort]} trigger={<><IconSort /><span className="pjh-sort-l">{SORT_LABEL[sort]}</span><IconDown className="dd" /></>} groups={sortMenu} end />
          {go.team && <Button className="pjh-team" onClick={() => go.team?.(null)} aria-label="Бригада"><IconUser /><span className="pjh-sort-l">Бригада</span></Button>}
          <MenuButton className="btn pjh-more-b" label="Файл и примеры" trigger={<><IconFolder /><span className="pjh-sort-l">Файл и примеры</span><IconDown className="dd" /></>} groups={moreMenu} end />
        </div>
        {!phone && about}
        <div className="pjh-chips" role="group" aria-label="Показать проекты">
          {chips.map(x => (
            <button key={x} type="button" className={'chip pjh-chip' + (STAGE_FILTERS.includes(x) ? ' st' + x.slice(1) : '') + (x === 'due' || x === 'norms' ? ' due' : '')} aria-pressed={x === f} onClick={() => setFilter(x)}>
              {STAGE_FILTERS.includes(x) && <i aria-hidden="true" />}{FILTER_LABEL[x]} <span className="pjh-c">{counts[x]}</span>
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="pjh-none muted">{q.trim() ? 'Ничего не нашли. Проверьте написание или очистите поиск' : 'Здесь пока нет проектов'}</p>
        ) : (
          <ul className="pjh-list" aria-label="Проекты">
            {desk && <li className="pjh-head" aria-hidden="true"><span>Объект</span><span>Этап</span><span className="pjh-c-next">Следующий шаг</span><span className="r">Смета, BYN</span><span className="r">Изменён</span><span /></li>}
            {shown.map(p => {
              const isCur = p.id === cur;
              const n = stageOf(p);
              const nx = desk ? projNext(p, now) : null;
              const picked = desk && selP?.id === p.id;
              return (
                <li key={p.id} className={'pjh-row' + (picked ? ' sel' : '') + (isCur ? ' cur' : '')}>
                  <Ava p={p} />
                  <span className="pjh-obj">
                    <button type="button" className="pjh-open" aria-current={isCur ? 'true' : undefined} aria-pressed={desk ? picked : undefined} onClick={() => (desk ? setSel(p.id) : go.open(p.id))} onDoubleClick={() => desk && go.open(p.id)}>
                      <span className="pjh-name">{p.name || 'Без названия'}</span>
                    </button>
                    <Tags p={p} cur={isCur} now={now} />
                    <span className="pjh-addr">{[p.address, desk ? p.client : ''].filter(Boolean).join(' · ') || insideLabel(p)}</span>
                  </span>
                  <span className="pjh-st"><StagePill n={n} />{desk && <StageDots n={n} />}</span>
                  {nx && <span className={'pjh-c-next pjh-next-t' + (nx.tone ? ' ' + nx.tone : '')}>{nx.text}</span>}
                  <Sum p={p} now={now} />
                  <span className="pjh-when">{whenLabel(p.updated, now)}</span>
                  <MenuButton className="icon-btn pjh-menu" box="pjh-mb" label={'Действия: ' + (p.name || 'Без названия')} tip="Действия с проектом" trigger={<span aria-hidden="true" className="pjh-dots3">•••</span>} groups={() => menuOf(p, cur, now, go, dispatch, onDel, desk ? undefined : setCard)} end />
                </li>
              );
            })}
          </ul>
        )}
        {phone && about}
        </>}
      </div>
      {over && <div className="pjh-drop" aria-hidden="true"><span><IconUpload />Отпустите, чтобы открыть<small>Проект до 32 МБ или резервная копия до 256 МБ</small></span></div>}
      {desk && selP && <aside className="pjh-side" aria-label={'Карточка объекта: ' + (selP.name || 'Без названия')}><Card key={selP.id} p={selP} cur={selP.id === cur} now={now} go={go} dispatch={dispatch} onDel={onDel} /></aside>}
      <>
        {!desk && (
        <Sheet open={!!cardP} onClose={() => setCard(null)} title={cardP?.name || 'Карточка объекта'} kind="dialog">
          {cardP && <Card key={cardP.id} p={cardP} cur={cardP.id === cur} now={now} go={{ ...go, open: id => { setCard(null); go.open(id); } }} dispatch={dispatch} onDel={onDel} />}
        </Sheet>
      )}
      <Sheet open={!!del} onClose={() => setDel(null)} title="Удалить проект?" kind="dialog" footer={del && (
        <>
          <Button variant="quiet" onClick={() => setDel(null)}><IconClose />Оставить</Button>
          <Button variant="danger" onClick={() => { if (del.live || del.pass || del.asks) void import('../cloud/live').then(m => m.closeWithProject(del)); if (del.team) void import('../cloud/team').then(m => m.closeForCrew(del.id)); dispatch({ t: 'delProject', id: del.id }); setDel(null); }}><IconTrash />Удалить проект</Button>
        </>
      )}>
        {del && <p className="sheet-q">«{del.name || 'Без названия'}» исчезнет {cloud ? 'со всех устройств с вашим аккаунтом' : 'с этого устройства'} вместе с фото и замерами. Если проект может понадобиться, уберите его в архив или сохраните файлом.{del.pass ? ' QR-код на дверце щитка перестанет открывать паспорт у владельца.' : ''}{del.asks ? ' Магазины больше не откроют заявки по этому проекту.' : ''}</p>}
      </Sheet>
      </>
    </div>
  );
}
