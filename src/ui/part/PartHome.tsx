import { Suspense, useMemo, useState } from 'react';
import type { Calc, Photo, Project } from '../../core/types';
import type { PrintMode } from '../WorkSheet';
import type { Part, PartAct, PartPoint, PartPointKind } from '../../core/partdata';
import type { Action } from '../../store/reducer';
import type { MassAct } from '../../core/partedit';
import { NO_ROOM, PART_LOADS, PART_ROOMS, SCENARIOS, addLine, addPoint, addRoom, appOf, cableText, confirmPoints, draftPoints, roomLines, roomNames, roomPoints, setActs, stepPoints } from '../../core/partedit';
import { checkPart, breakerOf, lineName, needsOf } from '../../core/partcheck';
import type { PartCheck } from '../../core/partcheck';
import { fixAll, partHints } from '../../core/parthints';
import type { PartHint } from '../../core/parthints';
import { lineNo } from '../../core/partpanel';
import { small } from '../../core/partsteps';
import { nextOf } from '../../core/partnext';
import { fs, plural } from '../../core/format';
import { MenuButton } from '../MenuButton';
import { IconCamera, IconDown, IconPlus } from '../Icons';
import { Button, Pill, cx } from '../kit';
import { Empty } from '../fields';
import { usePhotoUrls } from '../PhotoStrip';
import { toastBack } from '../toast';
import { ActMenu, CheckRow, Count, Mark, PartFoot, Picks } from './bits';
import { KIND } from './kinds';
import { LineCard } from './LineCard';
import { DevCard } from './DevCard';
import { MassSheet } from './MassSheet';
import { PanelTab } from './PanelTab';
import { MapCard, PartMap, PartPlan, PartReport, PartSay, PartSteps } from '../parts';
import { PhotoPoints } from './PhotoPoints';
import { ShotButton } from './ShotButton';
import { usePart } from './usePart';
import type { EditPart } from './usePart';
import { PANEL_AT, roomAt, useShots } from './usePartPhotos';
import '../../styles/part.css';

export type PartTab = 'work' | 'panel' | 'plan' | 'steps' | 'report';

const HEAD: Record<PartTab, [string, string]> = {
  work: ['Частичные работы', 'Отметьте, что есть и что с этим делаем. Лишнее вводить не нужно.'],
  panel: ['Щиток', 'Впишите только то, что видно. Неизвестное так и отметьте.'],
  plan: ['Решение', 'Выберите вариант. Смета посчитает только демонтаж и новые работы.'],
  steps: ['Порядок работ', 'Отмечайте шаги по ходу дела: из них соберётся отчёт.'],
  report: ['Отчёт', 'Так его увидит заказчик.']
};

const POINT_ACTS: readonly PartAct[] = ['keep', 'swap', 'move', 'off', 'new'];

interface Bunch {
  key: string;
  k: PartPointKind;
  act: PartAct;
  pts: PartPoint[];
  n: number;
  draft: boolean;
}

const bunches = (pts: PartPoint[]): Bunch[] => {
  const out = new Map<string, Bunch>();
  for (const q of pts) {
    const key = q.k + ':' + q.act;
    const b = out.get(key) ?? { key, k: q.k, act: q.act, pts: [], n: 0, draft: false };
    b.pts.push(q);
    b.n += q.n;
    b.draft ||= q.sure === 'no';
    out.set(key, b);
  }
  return [...out.values()];
};

const noteOf = (check: PartCheck, p: Part): string => {
  const bad = [...check.lines.values()].filter(c => c.state === 'bad').length;
  const need = needsOf(p, check).length;
  return bad ? 'Линий с нарушением: ' + bad : need ? 'Проверить на месте: ' + need : 'Данных достаточно';
};

const lineSub = (p: Part, l: Part['lines'][number]): string => {
  const b = breakerOf(p, l);
  const amp = b.In === undefined ? (l.act === 'off' ? '' : 'автомат неизвестен') : (b.curve ?? 'C') + b.In;
  const cable = l.act === 'new' || l.act === 'swap' ? (l.len ? 'новый кабель ' + fs(l.len) + ' м' : 'длина не указана') : l.sure === 'no' ? 'не осмотрена' : cableText(l) || 'кабель неизвестен';
  return [amp, cable].filter(Boolean).join(' · ');
};

function Room({ p, zone, photos, check, others, busy, full, onEdit, onLine, onMass, onShot, onPhoto }: { p: Part; zone: string; photos: Photo[]; check: PartCheck; others: boolean; busy: boolean; full: boolean; onEdit: EditPart; onLine: (id: string) => void; onMass: (zone: string, what?: MassAct) => void; onShot: (f: FileList | null) => Promise<void>; onPhoto: (id: string) => void }) {
  const [fresh, setFresh] = useState(p.scen === 'add' || p.scen === 'power');
  const urls = usePhotoUrls(photos.map(x => x.id));
  const name = zone || NO_ROOM;
  const lines = roomLines(p, zone);
  const groups = bunches(roomPoints(p, zone));
  const drafts = draftPoints(p, zone).length;
  const any = lines.length + groups.length > 0;
  const act: PartAct = fresh ? 'new' : 'keep';
  const newLine = () => {
    const next = addLine(p, { name: fresh ? 'Новая линия' : 'Линия', type: 'socket', zone, act: fresh ? 'new' : 'keep' });
    if (next === p) return;
    onEdit(() => next);
    onLine(next.lines[next.lines.length - 1].id);
  };
  const newLoad = (load: string) => {
    const next = addLine(p, { name: load, type: 'power', zone, act: 'new', apps: [appOf(load)] });
    if (next === p) return;
    const id = next.lines[next.lines.length - 1].id;
    onEdit(() => addPoint(next, { zone, k: 'o', act: 'new', name: load, line: id }), 'Добавлена линия: ' + load);
  };
  return (
    <section className="box pw-room" aria-label={name} data-zone={zone}>
      <div className="box-h">
        <h2>{name}</h2>
        {drafts > 0 && <Button size="sm" variant="tonal" onClick={() => onEdit(q => confirmPoints(q, zone), name + ': точки подтверждены')}>Подтвердить</Button>}
      </div>
      {drafts > 0 && <p className="pw-draft">Черновик по шаблону. Исправьте число точек и подтвердите: без этого они не попадут в смету и отчёт.</p>}
      <div className="pw-b">
        {any && (
          <div className="pw-row" role="group" aria-label={'Всё помещение: ' + name}>
            <Button size="sm" onClick={() => onMass(zone, 'swap')}>Заменить всё</Button>
            <Button size="sm" onClick={() => onMass(zone, 'off')}>Снять всё</Button>
            {others && <Button size="sm" onClick={() => onMass(zone, 'rest')}>Остальное не трогать</Button>}
          </div>
        )}
        {groups.length > 0 && (
          <ul className="pw-pts" aria-label="Точки">
            {groups.map(b => (
              <li key={b.key} className={cx(b.draft && 'draft')}>
                <span className="pw-pt-n">{KIND[b.k].many}{b.draft && <small>черновик</small>}</span>
                <Count n={b.n} of={KIND[b.k].many} min={!b.pts.some(q => !q.photo)} onStep={d => onEdit(q => stepPoints(q, zone, b.k, b.act, d), d < 0 && b.n === 1 ? KIND[b.k].one + ': точка удалена' : undefined)} />
                <ActMenu act={b.act} acts={POINT_ACTS} of={KIND[b.k].many} onPick={a => onEdit(q => setActs(q, { points: b.pts.map(x => x.id) }, a), KIND[b.k].many + ': статус изменён')} />
              </li>
            ))}
          </ul>
        )}
        {lines.length > 0 && (
          <ul className="pw-lines" aria-label="Линии">
            {lines.map(l => {
              const c = check.lines.get(l.id);
              return (
                <li key={l.id}>
                  <button type="button" className="pw-ln" onClick={() => onLine(l.id)}>
                    <span className="pw-no num">{lineNo(p, l.id)}</span>
                    <span className="pw-ln-t"><b>{lineName(l)}</b><small>{lineSub(p, l)}</small></span>
                    {c && <Mark k={c.state} />}
                  </button>
                  <ActMenu act={l.act} acts={l.act === 'new' ? ['new', 'keep'] : ['keep', 'swap', 'off']} of={lineName(l)} onPick={a => onEdit(q => setActs(q, { lines: [l.id] }, a), lineName(l) + ': статус изменён')} />
                </li>
              );
            })}
          </ul>
        )}
        <div className="pw-add">
          <Picks<string> hideLabel label="Что добавляем" value={act} items={[['keep', 'Уже есть'], ['new', 'Новое']]} onPick={v => setFresh(v === 'new')} />
          <div className="chips">
            {(['s', 'w', 'l'] as const).map(k => <button key={k} type="button" className="chip" onClick={() => onEdit(q => stepPoints(q, zone, k, act, 1))}><IconPlus />{KIND[k].one}</button>)}
            <button type="button" className="chip" onClick={newLine}><IconPlus />Линия</button>
            <MenuButton className="chip pw-load" label="Добавить прибор с отдельной линией" trigger={<><IconPlus />Прибор<IconDown className="dd-c" /></>} groups={[{ id: 'l', title: 'Новая линия под прибор', items: PART_LOADS.map(x => ({ id: x, label: x, run: () => newLoad(x) })) }]} />
          </div>
        </div>
        <div className="pw-shots">
          {photos.map((s, i) => (
            <button key={s.id} type="button" className="pw-th" aria-label={'Фото ' + (i + 1) + ', отметить точки'} onClick={() => onPhoto(s.id)}>
              {urls[s.id] && <img src={urls[s.id]} alt="" />}
            </button>
          ))}
          <ShotButton className="btn" busy={busy} disabled={full} multiple testId="pw-room-shot" onFiles={onShot}><IconCamera />{photos.length ? 'Ещё фото' : 'Фото, отметить точки'}</ShotButton>
        </div>
      </div>
    </section>
  );
}

function Checks({ p, check, onEdit, onPlace }: { p: Part; check: PartCheck; onEdit: EditPart; onPlace: (w: string) => void }) {
  const [all, setAll] = useState(false);
  const [tips, setTips] = useState(false);
  const needs = needsOf(p, check);
  const shown = all ? needs : needs.slice(0, 3);
  const hints = useMemo(() => partHints(p), [p]);
  const bad = hints.filter(h => h.k === 'bad');
  const adv = hints.filter(h => h.k === 'adv');
  const can = bad.filter(h => h.fix).length;
  const row = (h: PartHint) => (
    <CheckRow key={h.id} r={h.line ? { ...h, title: h.where + ': ' + small(h.title) } : h}>
      <span className="pw-chk-a">
        {h.fix && <Button size="sm" variant="tonal" onClick={() => onEdit(q => h.fix ? h.fix.run(q) : q, h.where + ': ' + small(h.fix?.label ?? ''))}>{h.fix.label}</Button>}
        {h.line && <Button size="sm" variant="ghost" onClick={() => h.line && onPlace(h.line)}>Открыть линию</Button>}
      </span>
    </CheckRow>
  );
  return (
    <section className="box pw-checks" aria-labelledby="pwNeeds" id="pwChecks" tabIndex={-1}>
      <div className="box-h">
        <h2 id="pwNeeds">Проверки</h2>
        <Pill tone={bad.length ? 'bad' : needs.length ? 'warn' : check.state === 'ok' ? 'ok' : 'none'}>{bad.length ? bad.length + ' ' + plural(bad.length, ['нарушение', 'нарушения', 'нарушений']) : needs.length ? 'Данных мало' : check.state === 'ok' ? 'Норма' : 'Пусто'}</Pill>
      </div>
      <div className="pw-b">
        {bad.length > 0 && <ul className="pw-rows">{bad.map(row)}</ul>}
        {can > 1 && <Button onClick={() => onEdit(fixAll, 'Исправления внесены. Проверьте статусы линий')}>Исправить всё сразу</Button>}
        {needs.length > 0 && (
          <>
            <h3>Что проверить на месте</h3>
            <ul className="pw-needs">
              {shown.map(n => (
                <li key={n.text}>
                  <Mark k="check" />
                  <span>{n.text[0].toUpperCase() + n.text.slice(1)}{n.where.length > 0 && <small>{n.where.join(', ')}</small>}</span>
                </li>
              ))}
            </ul>
            {needs.length > 3 && <Button size="sm" variant="ghost" aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Свернуть' : 'Ещё ' + (needs.length - 3)}</Button>}
          </>
        )}
        {adv.length > 0 && <Button size="sm" variant="ghost" aria-expanded={tips} onClick={() => setTips(v => !v)}>{tips ? 'Скрыть советы' : 'Советы: ' + adv.length}</Button>}
        {tips && <ul className="pw-rows">{adv.map(row)}</ul>}
        {!bad.length && !needs.length && <p className="muted">{check.state === 'empty' ? 'Добавьте помещение или автоматы щитка.' : 'По введённым данным нарушений нет.'}</p>}
        <p className="pw-foot-n">Правила прокладки кабеля не проверяются: СП 4.04.04-2023 ещё не сверен.</p>
      </div>
    </section>
  );
}

export function PartHome({ p, a, onPrint, dispatch, tab, onTab, at }: { at?: { line: string; n: number }; p: Project & { part: Part }; a: Calc; onPrint: (m: PrintMode) => void; dispatch: (a: Action) => void; tab: PartTab; onTab: (t: PartTab) => void }) {
  const { part } = p;
  const photos = p.photos ?? [];
  const onEdit = usePart(p, dispatch);
  const [line, setLine] = useState<string | null>(null);
  const [aimed, setAimed] = useState(0);
  if (at && at.n !== aimed) {
    setAimed(at.n);
    setLine(at.line);
  }
  const [dev, setDev] = useState<string | null>(null);
  const [mass, setMass] = useState<{ zone: string; what?: MassAct } | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [map, setMap] = useState(false);
  const check = useMemo(() => checkPart(part), [part]);
  const next = nextOf(part);
  const { busy, add } = useShots(photos.length, ph => dispatch({ t: 'edit', id: p.id, run: q => ({ ...q, photos: [...(q.photos ?? []), ph] }) }));
  const rooms = roomNames(part);
  const loose = roomLines(part, '').length + roomPoints(part, '').length > 0;
  const zones = [...rooms, ...(loose ? [''] : [])];
  const curLine = part.lines.find(l => l.id === line);
  const curDev = part.devs.find(d => d.id === dev);
  const curShot = photos.find(x => x.id === shot);
  const shotZone = curShot ? rooms.find(z => roomAt(z) === curShot.line) ?? '' : '';
  const open = (t: PartTab) => { onTab(t); window.scrollTo(0, 0); };
  const go = () => {
    if (!next) return;
    if (next.k === 'confirm') onEdit(q => confirmPoints(q, next.zone), (next.zone || NO_ROOM) + ': точки подтверждены');
    else if (next.k === 'acts') setMass({ zone: part.rooms.find(r => r.on)?.name ?? rooms[0] ?? '' });
    else if (next.k === 'panel' || next.k === 'plan' || next.k === 'steps' || next.k === 'report') open(next.k);
    else if (next.id) setLine(next.id);
  };
  const dropPhoto = (id: string) => {
    const was = { photos: p.photos, part };
    setShot(null);
    dispatch({ t: 'edit', id: p.id, run: q => (q.part ? { ...q, photos: (q.photos ?? []).filter(x => x.id !== id), part: { ...q.part, points: q.part.points.map(x => (x.photo === id ? { ...x, photo: undefined, x: undefined, y: undefined } : x)) } } : q) });
    toastBack('Фото удалено, точки остались в списке', () => dispatch({ t: 'edit', id: p.id, run: q => ({ ...q, ...was }) }));
  };
  const scen = SCENARIOS.find(s => s.id === part.scen);
  const roomMenu = [{ id: 'r', items: [...PART_ROOMS.filter(r => !rooms.some(x => x.toLowerCase() === r.toLowerCase())).map(r => ({ id: r, label: r, run: () => onEdit(q => addRoom(q, r)) })), { id: 'n', label: 'Другое помещение', run: () => onEdit(q => addRoom(q, 'Помещение ' + (q.rooms.length + 1))) }] }];
  const here = next && (tab === 'work' || tab === 'panel') && !(tab === 'panel' && next.k === 'panel') ? next : null;
  return (
    <main className="pw" id="part" data-tab={tab}>
      <div className="pw-top">
        <h2>{tab === 'work' ? scen?.title ?? HEAD.work[0] : HEAD[tab][0]}</h2>
        <p>{HEAD[tab][1]}</p>
        {p.demo && tab === 'work' && <p className="sample">Учебный пример, опасные места в нём оставлены нарочно. Меняйте что угодно: в общие суммы он не входит, наружу ничего не отправляется</p>}
      </div>
      {(tab === 'work' || tab === 'panel') && <Suspense fallback={<div className="box pw-say-wait" aria-busy="true" />}><PartSay p={part} onEdit={onEdit} /></Suspense>}
      {tab === 'work' ? (
        <div className="pw-cols">
          <div className="pw-main">
            {zones.length === 0 && <Empty action={<Button variant="tonal" onClick={() => onTab('panel')}>Открыть щиток</Button>}>Помещений пока нет. Добавьте нужное или начните со щитка.</Empty>}
            {zones.map(z => (
              <Room
                key={z}
                p={part}
                zone={z}
                photos={photos.filter(x => x.line === roomAt(z) && x.tag !== 'after' && x.tag !== 'wall')}
                check={check}
                others={zones.length > 1}
                busy={busy}
                full={photos.length >= 40}
                onEdit={onEdit}
                onLine={setLine}
                onMass={(zone, what) => setMass({ zone, what })}
                onShot={f => add(f, roomAt(z))}
                onPhoto={setShot}
              />
            ))}
            <MenuButton className="btn pw-newroom" label="Добавить помещение" trigger={<><IconPlus />Помещение<IconDown className="dd-c" /></>} groups={roomMenu} />
          </div>
          <aside className="pw-side" aria-label="Проверки">
            <Checks p={part} check={check} onEdit={onEdit} onPlace={setLine} />
            <Suspense fallback={null}><MapCard p={part} plan={p.plan} onOpen={() => setMap(true)} /></Suspense>
          </aside>
        </div>
      ) : tab === 'plan' ? (
        <Suspense fallback={<div className="box pw-wait" aria-busy="true" />}><PartPlan p={p} dispatch={dispatch} onEdit={onEdit} onLine={setLine} onSteps={() => open('steps')} next={next?.k === 'plan' || next?.k === 'steps' || next?.k === 'report' ? null : next && <Button variant="tonal" size="sm" onClick={go}>{next.label}</Button>} /></Suspense>
      ) : tab === 'steps' ? (
        <Suspense fallback={<div className="box pw-wait" aria-busy="true" />}><PartSteps p={part} plan={p.plan} photos={photos} busy={busy} onEdit={onEdit} onShot={add} onDrop={dropPhoto} onWork={() => open('work')} onReport={() => open('report')} /></Suspense>
      ) : tab === 'report' ? (
        <Suspense fallback={<div className="box pw-wait" aria-busy="true" />}><PartReport p={p} a={a} onEdit={onEdit} onPrint={onPrint} onSteps={() => open('steps')} /></Suspense>
      ) : (
        <PanelTab p={part} check={check} shots={photos.filter(x => x.line === PANEL_AT && x.tag !== 'after')} busy={busy} onEdit={onEdit} onShot={f => add(f, PANEL_AT)} onDev={setDev} onLine={setLine} />
      )}
      {here && <PartFoot note={noteOf(check, part)}><Button variant="primary" onClick={go}>{here.label}</Button></PartFoot>}
      {curLine && <LineCard key={curLine.id} p={part} l={curLine} check={check.lines.get(curLine.id)} onEdit={onEdit} onClose={() => setLine(null)} />}
      {curDev && <DevCard key={curDev.id} p={part} d={curDev} onEdit={onEdit} onClose={() => setDev(null)} />}
      {mass && <MassSheet p={part} zone={mass.zone} first={mass.what} onEdit={onEdit} onClose={() => setMass(null)} />}
      {map && <Suspense fallback={null}><PartMap p={p} a={a} dispatch={dispatch} onClose={() => setMap(false)} /></Suspense>}
      {curShot && <PhotoPoints key={curShot.id} p={part} zone={shotZone} photo={curShot} onEdit={onEdit} onDelPhoto={() => dropPhoto(curShot.id)} onClose={() => setShot(null)} />}
    </main>
  );
}
