import type { JSX } from 'react';
import { Fragment, Suspense, memo, useEffect, useRef, useState } from 'react';
import { uzoTag } from '../core/protection';
import type { Calc, CfgN, DemoKind, LineType, Project, Row } from '../core/types';
import type { AddKind } from '../core/gensock';
import { NB, fmt, groupNo, plural } from '../core/format';
import { STATUS, TYPES } from '../core/norms';
import type { FixAct } from '../core/fixes';
import { IconBolt, IconBulb, IconChev, IconDown, IconFloor, IconHeat, IconInfo, IconLan, IconNote, IconPanel, IconPlan, IconPlug, IconPlus, IconRooms, IconSocket, IconStBad, IconStOk, IconStWarn, IconTrash, IconWire } from './Icons';
import { changedIds } from '../core/sent';
import { openNotes } from '../core/notes';
import { deliveredAt, showsStage, stageOf } from '../core/stage';
import { normsMain } from '../core/version';
import type { StageAct } from '../core/stage';
import { HomeCard, NetMark, RowPeek } from './parts';
import { HomeSkeleton } from './Skeleton';
import { MenuButton } from './MenuButton';
import { lineChanges } from '../core/sent';
import { BP, mediaMatches, useMedia } from './media';
import { OLD_LABEL } from '../core/oldwire';
import type { OldVerdict } from '../core/oldwire';
import { floorSummary } from '../core/floor';
import { weakCount } from '../core/weak';
import { roomGroups } from '../core/zonelist';
import type { ZoneGroup } from '../core/zonelist';
import { isLoaded, listCounts, listView } from '../core/listview';
import type { ListFilter, ListSort } from '../core/listview';
import { ListBar } from './ListBar';
import type { ChipDef } from './ListBar';
import { ArmButton } from './common';
import { Button } from './kit';
import { AddMenu } from './AddMenu';
import { PanelPick } from './PanelPick';
import { useSwipe } from './swipe';
import { same } from './hold';

const TYPE_IC: Record<LineType, JSX.Element> = { light: <IconBulb />, socket: <IconSocket />, power: <IconBolt /> };
const ST_IC = { ok: <IconStOk />, warn: <IconStWarn />, bad: <IconStBad /> };

export const no2 = groupNo;

const VALUE: Record<ListSort, (x: Row) => [string, string, string]> = {
  no: x => [fmt(x.r.I, 1), 'А', ''],
  i: x => [fmt(x.r.I, 1), 'А', ''],
  p: x => [fmt(x.r.pd, 0), 'Вт', ''],
  du: x => [fmt(x.r.drop, 1), '%', ' потери напряжения']
};

type RowProps = {
  tour?: boolean;
  hot: boolean;
  onHot: (id: string | null) => void;
  x: Row;
  c: CfgN;
  i: number;
  phase: string;
  show: ListSort;
  sel: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onFix: (id: string, act: FixAct) => void;
  chg?: boolean;
  notes?: number;
};

const sameRow = (a: RowProps, b: RowProps): boolean =>
  a.i === b.i && a.phase === b.phase && a.show === b.show && a.sel === b.sel && a.hot === b.hot && a.tour === b.tour && a.onHot === b.onHot && a.onSelect === b.onSelect && a.onDelete === b.onDelete && a.onFix === b.onFix && a.chg === b.chg && a.notes === b.notes && a.x.l === b.x.l && same(a.x.r, b.x.r) && same(a.c, b.c);

const GroupRow = memo(function GroupRow({
  x, i, phase, show, sel, hot, tour, onHot, onSelect, onDelete, chg, notes
}: RowProps) {
  const { dx, handlers } = useSwipe(() => onDelete(x.l.id));
  const st = x.r.empty ? 'ok' : x.r.status;
  const tip = !x.r.empty && x.r.status === 'ok' && x.r.tips.length > 0;
  const load = x.r.In ? Math.round(x.r.I / x.r.In * 100) : null;
  const [val, unit, after] = VALUE[show](x);
  const hot9 = isLoaded(x) && (show === 'no' || show === 'i');
  return (
    <div className={'row-wrap' + (dx < 0 ? ' sw-l' : '')} data-tour={tour ? 'group' : undefined}>
      <div className="swipe-bg" aria-hidden="true">
        <span className="sw-del">Удалить</span>
      </div>
      <button
        className={'row' + (sel ? ' sel' : '') + (hot ? ' hot' : '')}
        type="button"
        data-id={x.l.id}
        onMouseEnter={() => onHot(x.l.id)}
        onMouseLeave={() => onHot(null)}
        style={dx ? { transform: 'translateX(' + dx + 'px)', transition: 'none' } : undefined}
        onClick={() => onSelect(x.l.id)}
        {...handlers}
      >
        <span className="no" data-t={x.l.type}><span className="vh">Группа </span>{no2(i)}<span className="vh">, {TYPES[x.l.type].short}</span></span>
        <span className="row-main">
          <span className="row-name">{x.l.name.trim() || 'Без названия'}</span>
          {x.l.feed && <span className="row-mk sub" data-tip="Подщиток"><IconPanel /><span className="vh">подщиток</span></span>}
          {chg && <span className="row-mk was" data-tip="Изменено после отправки сметы"><span className="vh">изменено после отправки сметы</span></span>}
          {!!notes && <span className="row-mk note" data-tip={'Заметки: ' + notes}><IconNote /><b>{notes}</b><span className="vh"> {plural(notes, ['заметка', 'заметки', 'заметок'])}</span></span>}
          {!x.r.empty && x.l.lenTyp && <span className="row-mk typ" data-tip="Длина типовая, не измерена"><span aria-hidden="true">≈</span><span className="vh">длина типовая</span></span>}
        </span>
        {phase && !x.r.empty && <span className="row-ph mono">{phase}</span>}
        {!x.r.empty && (
          <span className="row-i mono">
            <span className={hot9 ? 'hot' : undefined}>{val}{NB}{unit}</span>
            <span className="vh">{after}{load !== null && ', загрузка автомата ' + load + ' %'}</span>
          </span>
        )}
        <span className="row-in mono">{x.r.empty ? <small>{x.l.feed ? 'нет групп' : 'нет приборов'}</small> : x.r.In ? x.r.curve + x.r.In : '—'}</span>
        <span className={'st ' + st + (tip ? ' tip' : '')} data-tip={tip ? 'Норма, есть совет' : STATUS[st]}>{x.r.empty ? null : (tip ? <IconInfo /> : ST_IC[st])}<span className="vh">{x.r.empty ? '' : ', ' + (tip ? 'норма, есть совет' : STATUS[st])}</span></span>
      </button>
      <div className="row-act">
        <button type="button" className="ra-b del" tabIndex={-1} aria-label={'Удалить группу ' + no2(i)} data-tip="Удалить" onClick={() => onDelete(x.l.id)}><IconTrash /></button>
      </div>
    </div>
  );
}, sameRow);

export const GroupList = memo(function GroupList({
  p, a, sel, onSelect, onAdd, onStage = () => undefined, onStageAct = () => undefined, onOpenNet, onOpenOld, onOpenFloorPlan, onOpenFloor = () => undefined, onOpenWeak = () => undefined, oldVerd, hot = null, onHot = () => undefined, onExample, onRooms, onPlan, onNew, onBlank, onDelete, onFix, onRenumber = () => undefined, onTodo = () => undefined, net = false, old = false, weak = false, warm = false, whole = a, all = p, covered = false, board = '', onBoard = () => undefined, onAddBoard
}: {
  whole?: Calc;
  all?: Project;
  covered?: boolean;
  board?: string;
  onBoard?: (id: string) => void;
  onAddBoard?: () => void;
  net?: boolean;
  old?: boolean;
  weak?: boolean;
  warm?: boolean;
  onTodo?: () => void;
  onRenumber?: () => void;
  onStage?: (n: number) => void;
  onStageAct?: (a: StageAct) => void;
  onDelete: (id: string) => void;
  onFix: (id: string, act: FixAct) => void;
  p: Project;
  a: Calc;
  sel: string | null;
  onSelect: (id: string) => void;
  onAdd: (t: AddKind) => void;
  onOpenProj: () => void;
  onOpenNet: () => void;
  onOpenOld: () => void;
  onOpenFloorPlan?: () => void;
  onOpenFloor?: () => void;
  onOpenWeak?: () => void;
  oldVerd?: Pick<OldVerdict, 'status' | 'label'>;
  hot?: string | null;
  onHot?: (id: string | null) => void;
  onRooms: () => void;
  onPlan?: () => void;
  onNew?: () => void;
  onBlank: () => void;
  onExample?: (kind: DemoKind) => void;
}) {
  const c = a.c;
  const phone = useMedia(BP.tablet);
  const desk = useMedia(BP.desktop);
  const beside = useMedia(BP.aboveTablet);
  const three = c.supply === 3;
  const count = p.lines.length;
  const mounted = useRef(false);
  const [peek, setPeek] = useState<{ id: string; top: number; left: number } | null>(null);
  if (covered && peek) setPeek(null);
  const peekT = useRef(0);
  useEffect(() => () => window.clearTimeout(peekT.current), []);
  const peekOver = (e: { target: EventTarget }) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.row[data-id]');
    const id = el?.dataset.id;
    if (!el || !id || peek?.id === id) return;
    window.clearTimeout(peekT.current);
    setPeek(null);
    if (!mediaMatches('(hover: hover) and (pointer: fine) and (min-width: 1000px)')) return;
    peekT.current = window.setTimeout(() => {
      if (!el.isConnected || !el.matches(':hover')) return;
      const b = el.getBoundingClientRect();
      setPeek({ id, top: Math.max(64, Math.min(b.top, window.innerHeight - 280)), left: b.right + 12 });
    }, 450);
  };
  useEffect(() => {
    if (!peek) return;
    const off = () => setPeek(null);
    window.addEventListener('scroll', off, { passive: true });
    window.addEventListener('pointerdown', off, true);
    window.addEventListener('keydown', off, true);
    return () => {
      window.removeEventListener('scroll', off);
      window.removeEventListener('pointerdown', off, true);
      window.removeEventListener('keydown', off, true);
    };
  }, [peek]);
  const peekOut = () => {
    window.clearTimeout(peekT.current);
    setPeek(null);
  };
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const el = document.querySelector('.col-list .row.sel');
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }, [count]);
  const sub: string[] = [];
  if (p.address) sub.push(p.address);
  sub.push(count + ' ' + plural(count, ['группа', 'группы', 'групп']));
  const zoned = roomGroups(a.rows.map(x => x.l));
  const base: ZoneGroup[] = zoned.length > 1 ? zoned : [{ zone: null, items: a.rows.map((_, i) => i) }];
  const feeder = board ? all.lines.find(l => l.id === board) : undefined;
  const feedR = feeder && whole.rows.find(x => x.l.id === board)?.r;
  const planned = all.lines.filter(l => l.byPlan).length;
  const jumbled = base.flatMap(g => g.items).some((k, j) => k !== j);
  const [filter, setFilter] = useState<ListFilter | null>(null);
  const [sort, setSort] = useState<ListSort>('no');
  const chg = changedIds(p.sent, a.rows);
  const noted = new Set(p.lines.filter(l => openNotes(l.notes) > 0).map(l => l.id));
  const groups = filter || sort !== 'no' ? listView(a.rows, filter, sort, { chg, note: noted }) : base;
  const cnt = listCounts(a.rows);
  const stage = stageOf(p);
  const showChg = !!p.sent && stage > 0;
  const chips: ChipDef[] = [{ id: 'bad', label: 'Нарушения', n: cnt.bad }, { id: 'warn', label: 'Советы', n: cnt.warn }, { id: 'load', label: 'Загрузка > 90 %', n: beside || filter === 'load' ? cnt.load : 0 }, { id: 'len', label: 'Длина типовая', n: beside || filter === 'len' ? cnt.len : 0 }, { id: 'chg', label: 'Изменено', n: showChg ? chg.size : 0 }, { id: 'note', label: 'Заметки', n: noted.size }];
  const uzoText = (items: readonly number[]) => {
    const all = a.uzos.filter(u => u.groups.some(k => items.includes(k))).map(u => u.In + NB + 'А · ' + u.ma + NB + 'мА' + (uzoTag(u) ? ' · ' + uzoTag(u) : ''));
    return all.length ? 'УЗО ' + [...new Set(all)].join(', ') : '';
  };
  const [shut, setShut] = useState<string[]>([]);
  const selZone = groups.find(g => g.zone !== null && g.items.some(k => a.rows[k].l.id === sel))?.zone ?? null;
  useEffect(() => {
    if (selZone) setShut(v => (v.includes(selZone) ? v.filter(z => z !== selZone) : v));
  }, [sel, selZone]);
  const flip = (z: string) => setShut(v => (v.includes(z) ? v.filter(y => y !== z) : [...v, z]));
  const [room, setRoom] = useState<string | null>(null);
  const roomKey = (z: string | null) => (z ?? '').toLowerCase();
  const rooms = zoned.length > 1 ? zoned.map(g => ({ zone: g.zone as string, n: g.items.length })) : [];
  const duo = rooms.length > 0 && count > 0 && !chips.some(x => x.n > 0 || x.id === filter);
  const curRoom = room && rooms.some(r => roomKey(r.zone) === roomKey(room)) ? room : null;
  const shown = curRoom ? groups.filter(g => roomKey(g.zone) === roomKey(curRoom)) : groups;
  const zoneHead = (g: ZoneGroup, gi: number) => {
    const z = g.zone as string;
    const closed = shut.includes(z);
    const kw = fmt(g.items.reduce((t, k) => t + a.rows[k].r.pd, 0) / 1000, 1);
    const worst = g.items.some(k => !a.rows[k].r.empty && a.rows[k].r.status === 'bad') ? 'bad' : (g.items.some(k => !a.rows[k].r.empty && a.rows[k].r.status === 'warn') ? 'warn' : '');
    return (
      <h3 className={'zone-h' + (closed ? ' shut' : '')} data-zone={z}>
        <button type="button" aria-expanded={!closed} aria-controls={'zone-' + gi} onClick={() => flip(z)}>
          <IconChev className="zone-chev" />
          <b>{z}</b>
          <span className="cnt mono">{g.items.length}<span className="vh"> {plural(g.items.length, ['группа', 'группы', 'групп'])}</span></span>
          {worst && <span className="vh">{STATUS[worst]}</span>}
          <small className="zone-m">{uzoText(g.items)}</small>
          <small className="zone-kw mono">{kw}{NB}кВт</small>
        </button>
      </h3>
    );
  };
  const rowOf = (i: number) => {
    const x = a.rows[i];
    return <GroupRow key={x.l.id} x={x} i={i} c={c} phase={three ? (x.r.three ? '3Ф' : x.l.phase) : ''} show={sort} sel={x.l.id === sel} hot={x.l.id === hot} tour={i === 0} onHot={onHot} onSelect={onSelect} onDelete={onDelete} onFix={onFix} chg={showChg && chg.has(x.l.id)} notes={openNotes(x.l.notes)} />;
  };
  const extra = (label: string, text: string, icon: JSX.Element, run: () => void, on = false, cls = '', none = 'точек нет') => !board && (text || on) && (
    <button type="button" className={'nrow xrow' + cls + (on ? ' sel' : '')} aria-current={on || undefined} onClick={run}>
      <span className="no nc-no" aria-hidden="true">{icon}</span>
      <span className="row-main"><span className="row-name">{label}</span></span>
      <span className="row-i"><span className="vh">, </span>{text || none}</span>
    </button>
  );
  const extras = (
    <>
      {extra('Тёплый пол', floorSummary(p.floor), <IconHeat />, onOpenFloor, warm, ' hrow', 'помещений нет')}
      {extra('Слаботочка', weakCount(p.weak), <IconLan />, onOpenWeak, weak, ' wrow')}
    </>
  );
  return (
    <section className="col col-list" id="groups" tabIndex={-1} aria-label="Группы линий">
      <h2 className="vh list-h" tabIndex={-1}>Группы линий</h2>
      {p.sample && (!desk || showsStage(p)) && (
        <div className="sample">
          <span className="sample-s">{p.demo ? 'Учебный пример, замечания оставлены нарочно' : 'Это пример: нажмите на группу, чтобы изменить'}</span>{p.demo ? <span className="sample-t">Учебный пример, замечания в нём оставлены нарочно. Меняйте что угодно: в общие суммы он не входит, наружу ничего не отправляется</span> : p.cfg.obj === 'house' ? <span className="sample-t">Пример частного дома на этапе приёмки: замеры, акты и смета уже заполнены. Нажмите на группу, чтобы изменить её</span> : <span className="sample-t">Пример двухкомнатной квартиры. Нажмите на группу, чтобы изменить её<span className="sample-x">, или <ArmButton link className="js-blank" label="Начать с нуля" onRun={onBlank} /></span></span>}
          {onNew && <Button size="sm" variant="primary" className="sample-new" onClick={onNew}><IconPlus />Создать свой<span className="sample-x"> проект</span></Button>}
        </div>
      )}
      {all.lines.length > 0 && !desk && <div className="home"><Suspense fallback={<HomeSkeleton tall={showsStage(p)} />}><HomeCard p={all} a={whole} onNet={onOpenNet} onStage={onStage} onAct={onStageAct} onTodo={onTodo} /></Suspense></div>}
      <div className={'box lst' + (duo ? ' duo' : '')}>
        <PanelPick lines={all.lines} a={whole} cur={board} onPick={id => { setFilter(null); setRoom(null); onBoard(id); }} />
        {rooms.length > 0 && (
          <div className="folders" role="group" aria-label="Помещения">
            <button type="button" className="rfold" aria-pressed={!curRoom} onClick={() => setRoom(null)}>Все<span className="cnt mono">{count}</span></button>
            {rooms.map(r => (
              <button key={r.zone} type="button" className="rfold" aria-pressed={roomKey(curRoom) === roomKey(r.zone)} onClick={() => setRoom(roomKey(curRoom) === roomKey(r.zone) ? null : r.zone)}>{r.zone}<span className="cnt mono">{r.n}</span></button>
            ))}
          </div>
        )}
        <div className="list-head">
          <div className="lst-t" aria-hidden="true">Группы{count > 0 && <span className="mono">{count}</span>}</div>
          {rooms.length > 0 && (
            <MenuButton
              className="btn sm room-dd"
              label={'Помещение: ' + (curRoom ?? 'все помещения')}
              trigger={<><b>{curRoom ?? 'Все помещения'}</b><IconDown className="dd-c" /></>}
              groups={[{ id: 'rooms', items: [{ id: '*', label: 'Все помещения', mark: String(count), current: !curRoom, run: () => setRoom(null) }, ...rooms.map(r => ({ id: r.zone, label: r.zone, mark: String(r.n), current: roomKey(curRoom) === roomKey(r.zone), run: () => setRoom(r.zone) }))] }]}
            />
          )}
          {count > 0 && (
            <ListBar
              chips={chips}
              filter={filter}
              onFilter={setFilter}
              sort={sort}
              onSort={setSort}
              renumber={jumbled ? onRenumber : undefined}
            />
          )}
          {!phone && <AddMenu down onAdd={onAdd} {...(board ? {} : { onRooms, onFloor: onOpenFloor, onWeak: onOpenWeak, onBoard: onAddBoard })} />}
        </div>
        {feeder ? (
          <button type="button" className={'nrow' + (sel === feeder.id ? ' sel' : '')} aria-current={sel === feeder.id || undefined} onClick={() => onSelect(feeder.id)}>
            <span className="no nc-no" aria-hidden="true"><IconPanel /></span>
            <span className="row-main"><span className="row-name">Питание подщитка</span></span>
            {feedR && !feedR.empty && (
              <>
                <span className="row-i mono"><span className="vh">, ток </span>{fmt(feedR.I, 1)}{NB}А</span>
                <span className="row-in mono"><span className="vh">, автомат </span>{feedR.In ? feedR.curve + feedR.In : '—'}</span>
                <span className={'st ' + feedR.status}>{ST_IC[feedR.status]}<span className="vh">, {STATUS[feedR.status]}</span></span>
              </>
            )}
          </button>
        ) : <button type="button" className={'nrow' + (net ? ' sel' : '')} aria-current={net || undefined} onClick={onOpenNet}>
          <span className="no nc-no" aria-hidden="true"><IconPlug /></span>
          <span className="row-main"><span className="row-name">Параметры сети</span></span>
          {a.P > 0 && (
            <>
              <span className="row-i row-net mono"><span className="vh">, ток ввода </span>{fmt(a.Itot, 1)}{NB}А</span>
              <span className="row-in row-net mono"><span className="vh">, вводной </span>{a.inIn ? 'C' + a.inIn : '—'}</span>
              <Suspense fallback={<span className="st" />}><NetMark a={a} /></Suspense>
            </>
          )}
        </button>}
        {!board && (old || oldVerd) && (
          <button type="button" className={'nrow orow' + (old ? ' sel' : '')} aria-current={old || undefined} onClick={onOpenOld}>
            <span className="no nc-no" aria-hidden="true"><IconWire /></span>
            <span className="row-main"><span className="row-name">Старая проводка</span></span>
            <span className={'pill ' + (oldVerd?.status ?? 'none')}><span className="vh">, </span>{oldVerd?.label ?? OLD_LABEL.none}</span>
          </button>
        )}
        {!board && all.plan && onOpenFloorPlan && (
          <button type="button" className="nrow frow" onClick={onOpenFloorPlan}>
            <span className="no nc-no" aria-hidden="true"><IconFloor /></span>
            <span className="row-main"><span className="row-name">{all.cfg.obj === 'house' ? 'План дома' : 'План квартиры'}</span></span>
            <span className="row-in"><span className="vh">, </span>{planned}{NB}из{NB}{all.lines.length}<span className="vh"> длин по плану</span></span>
          </button>
        )}
        {!phone && extras}
        <div className="rows" onMouseOver={peekOver} onMouseLeave={peekOut} onPointerDown={peekOut} onScroll={peekOut}>
          {count && !shown.length ? (
            <div className="rows-none">
              <p>Нет групп с таким отбором.</p>
              <Button size="sm" variant="tonal" onClick={() => { setFilter(null); setRoom(null); }}>Показать все группы</Button>
            </div>
          ) : count ? (
            shown.map((g, gi) => (
              <Fragment key={g.zone ?? '-'}>
                {g.zone !== null && zoneHead(g, gi)}
                {g.zone !== null ? <div className="zone-b" id={'zone-' + gi} hidden={shut.includes(g.zone)}>{g.items.map(rowOf)}</div> : g.items.map(rowOf)}
              </Fragment>
            ))
          ) : board ? (
            <div className="start">
              <h3 className="start-t">Групп в подщитке пока нет</h3>
              <div className="start-row" role="group" aria-label="Добавить группу в подщиток">
                <span className="start-l">Добавьте группу:</span>
                {(['light', 'socket', 'power'] as LineType[]).map(t => (
                  <button key={t} className="start-ty" type="button" data-t={t} onClick={() => onAdd(t)}>{TYPE_IC[t]}{TYPES[t].short}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="start">
              <h3 className="start-t">С чего начать</h3>
              {onPlan && (
                <button className="start-b main" type="button" onClick={onPlan}>
                  <span className="start-ic"><IconPlan /></span>
                  <span className="start-tx"><b>По фото или описанию</b><small>Фото планировки или пара слов о квартире: помещения и группы соберутся сами</small></span>
                </button>
              )}
              <button className={'start-b' + (onPlan ? ' alt' : ' main')} type="button" onClick={onRooms}>
                <span className="start-ic"><IconRooms /></span>
                <span className="start-tx"><b>Собрать по комнатам</b><small>Отметьте помещения, группы и приборы появятся сами</small></span>
              </button>
              <div className="start-row" role="group" aria-label="Добавить группу вручную">
                <span className="start-l">Или добавьте группу:</span>
                {(['light', 'socket', 'power'] as LineType[]).map(t => (
                  <button key={t} className="start-ty" type="button" data-t={t} onClick={() => onAdd(t)}>{TYPE_IC[t]}{TYPES[t].short}</button>
                ))}
              </div>
              {onExample && <button className="link start-s" type="button" onClick={() => onExample('flat')}>Открыть пример квартиры</button>}
              {onExample && <button className="link start-s" type="button" onClick={() => onExample('house')}>Открыть пример дома</button>}
            </div>
          )}
        </div>
        {phone && extras}
      </div>
      {count > 0 && <p className="note lst-foot">Расчёт предварительный. {normsMain(deliveredAt(p))}.</p>}
      {peek && peek.id !== sel && (() => {
        const k = a.rows.findIndex(y => y.l.id === peek.id);
        if (k < 0) return null;
        const x = a.rows[k];
        const since = showChg && p.sent ? lineChanges(p.sent.lines.find(y => y.id === x.l.id), x) : [];
        return <Suspense fallback={null}><RowPeek x={x} no={k + 1} top={peek.top} left={peek.left} since={since} notes={x.l.notes ?? []} /></Suspense>;
      })()}
      {phone && (count > 0 || board) && <AddMenu fab onAdd={onAdd} {...(board ? {} : { onRooms, onFloor: onOpenFloor, onWeak: onOpenWeak, onBoard: onAddBoard })} />}
    </section>
  );
});
