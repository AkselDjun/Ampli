import { Suspense, useMemo, useRef, useState } from 'react';
import type { Photo, PhotoTag } from '../../core/types';
import type { Part, PartLine } from '../../core/partdata';
import type { SitePlan } from '../../core/planpoints';
import { PART_MAX } from '../../core/partdata';
import { hasRcd, lineName } from '../../core/partcheck';
import { deadSlots, isDone, markStep, partSteps } from '../../core/partsteps';
import type { PartStep, StepK } from '../../core/partsteps';
import { SYM, measOf } from '../../core/partreport';
import { panelSlots } from '../../core/partpanel';
import { patchLine, roomNames } from '../../core/partedit';
import { INS_MIN_MOHM, rcdTripMs } from '../../core/norms';
import { fs } from '../../core/format';
import { PHOTO_LIMIT } from '../../core/photos';
import { Button, Field, cx } from '../kit';
import { Empty } from '../fields';
import { BP, useMedia } from '../media';
import { stepOnMap } from '../../core/partmap';
import { StepMap } from '../parts';
import { Mark, Picks, PartFoot } from './bits';
import { NumField } from './LineCard';
import { NoteList } from './NoteList';
import { Rail } from './Rail';
import { PlacePhotos, ShotRow, shotsOf } from './Shots';
import { PANEL_AT, roomAt } from './usePartPhotos';
import type { EditPart } from './usePart';
import '../../styles/partsteps.css';
import '../../styles/part.css';

const DONE: Partial<Record<StepK, string>> = { shoot: 'Снимки сделаны', find: 'Неисправность найдена', cut: 'Отключил и проверил', off: 'Демонтаж готов', route: 'Кабель проложен', hide: 'Трассы сняты', put: 'Точки установлены', board: 'Щиток собран', meas: 'Замеры сделаны', on: 'Включено, проверено', last: 'Готово' };
const SYMS = (['rcd', 'mcb', 'off', 'heat'] as const).map(k => [k, SYM[k]] as const);

function Meas({ p, l, onEdit }: { p: Part; l: PartLine; onEdit: EditPart }) {
  const m = l.meas ?? {};
  const row = measOf(p, l);
  const set = (v: Partial<NonNullable<PartLine['meas']>>) => onEdit(q => patchLine(q, l.id, { meas: { ...q.lines.find(x => x.id === l.id)?.meas, ...v } }));
  return (
    <fieldset className="ps-meas">
      <legend>{lineName(l)}</legend>
      <div className="pw-two">
        <NumField id={'ins-' + l.id} label="Изоляция" unit="МОм" max={100000} value={m.ins} hint={'Не меньше ' + fs(INS_MIN_MOHM)} onSet={ins => set({ ins })} />
        <NumField id={'zs-' + l.id} label="Петля" unit="Ом" max={1000} value={m.zs} onSet={zs => set({ zs: zs || undefined })} />
        {hasRcd(p, l) !== 'no' && <NumField id={'ms-' + l.id} label="УЗО отключилось за" unit="мс" max={10000} value={m.ms} hint={'Не дольше ' + rcdTripMs(30)} onSet={ms => set({ ms })} />}
      </div>
      {row && <p className="ps-ver"><Mark k={row.ok === null ? 'check' : row.ok ? 'ok' : 'bad'} />{row.note}</p>}
    </fieldset>
  );
}

function Fault({ p, onEdit }: { p: Part; onEdit: EditPart }) {
  const f = p.fault ?? {};
  const set = (v: NonNullable<Part['fault']>) => onEdit(q => ({ ...q, fault: { ...q.fault, ...v } }));
  return (
    <>
      <Picks label="Что происходит" value={f.sym} items={SYMS} onPick={sym => set({ sym })} />
      <Field id="pwFound" label="Что нашли"><textarea id="pwFound" rows={2} maxLength={PART_MAX.text} value={f.found ?? ''} onChange={e => set({ found: e.target.value })} /></Field>
      <Field id="pwFix" label="Что сделали"><textarea id="pwFix" rows={2} maxLength={PART_MAX.text} value={f.fix ?? ''} onChange={e => set({ fix: e.target.value })} /></Field>
    </>
  );
}

const power = (p: Part, s: PartStep): string => {
  if (s.dead === 'none') return s.k === 'on' ? 'Работаем под напряжением' : 'Электричество включено';
  if (s.dead === 'all') return 'Отключена вся квартира';
  const names = panelSlots(p, 'was').filter(x => s.dead.includes(x.key)).map(x => (x.line ? lineName(x.line) : x.label));
  return 'Отключено: ' + names.join(', ');
};

export function StepsTab({ p, plan, photos, busy, onEdit, onShot, onDrop, onWork, onReport }: { p: Part; plan?: SitePlan; photos: Photo[]; busy: boolean; onEdit: EditPart; onShot: (f: FileList | null, line: string, tag: PhotoTag) => Promise<void>; onDrop: (id: string) => void; onWork: () => void; onReport: () => void }) {
  const steps = useMemo(() => partSteps(p), [p]);
  const [pick, setPick] = useState<string | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const wide = useMedia(BP.desktop);
  const first = steps.find(s => !isDone(p, s.id));
  const s = steps.find(x => x.id === pick) ?? first ?? steps[steps.length - 1];
  const own = <section className="box" aria-labelledby="psOwn"><div className="box-h"><h2 id="psOwn">Свои задачи</h2></div><div className="pw-b"><NoteList p={p} at="todo" label="Новая задача" hint="Например, купить крышку для щитка" onEdit={onEdit} /></div></section>;
  if (!s) return <><Empty action={<Button variant="tonal" onClick={onWork}>Отметить работы</Button>}>Порядок появится, когда вы отметите, что меняете.</Empty>{own}</>;
  const n = steps.indexOf(s);
  const ready = steps.filter(x => isDone(p, x.id)).length;
  const done = isDone(p, s.id);
  const go = (id: string | null) => {
    setPick(id);
    requestAnimationFrame(() => { head.current?.focus({ preventScroll: true }); head.current?.scrollIntoView({ block: 'start' }); });
  };
  const missed = s.dead === 'none' ? undefined : steps.slice(0, n).filter(x => x.k === 'cut' && !isDone(p, x.id)).pop();
  const slots = panelSlots(p, s.k === 'board' || s.k === 'on' || s.k === 'last' ? 'now' : 'was');
  const gone = s.k === 'board' ? panelSlots(p, 'was').filter(x => s.slots.includes(x.key) && !slots.some(y => y.key === x.key)) : [];
  const dead = deadSlots([...slots, ...gone], s);
  const hot = new Set(s.slots);
  const rail = s.slots.length > 0 || s.k === 'on';
  const zones = s.k === 'hide' ? [...new Set(p.lines.filter(l => s.lines.includes(l.id)).map(l => l.zone).filter(z => z.trim()))] : roomNames(p);
  const shots: [string, string][] = !s.shot ? [] : [...(s.k === 'hide' && zones.length ? [] : [['Щиток', PANEL_AT] as [string, string]]), ...zones.map((z): [string, string] => [z, roomAt(z)])];
  const mark = () => {
    onEdit(q => markStep(q, s.id, !done));
    if (!done) go(null);
    else setPick(s.id);
  };
  const list = (
    <nav className="box ps-nav" aria-label="Порядок работ">
      <div className="box-h"><h2>Все шаги</h2><span className="num">{ready} из {steps.length}</span></div>
      <ol>
        {steps.map((x, i) => (
          <li key={x.id}>
            <button type="button" aria-current={x === s ? 'step' : undefined} data-done={isDone(p, x.id) || undefined} onClick={() => go(x.id)}>
              <span className="ps-n num" aria-hidden="true">{isDone(p, x.id) ? '✓' : i + 1}</span>
              <span>{x.title}{isDone(p, x.id) && <span className="vh">, сделано</span>}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
  return (
    <div className="pw-cols ps">
      <div className="pw-main">
        {!first && <div className="pp-ready" role="status"><b>Все шаги отмечены.</b><Button size="sm" variant="tonal" onClick={onReport}>Открыть отчёт</Button></div>}
        <section className="box ps-cur" aria-labelledby="psCur">
          <div className="ps-bar" aria-hidden="true"><i style={{ transform: 'scaleX(' + ready / steps.length + ')' }} /></div>
          <div className="pw-b">
            <div className="ps-h">
              <small className="num">Шаг {n + 1} из {steps.length}{done && ', сделан'}</small>
              <h2 id="psCur" ref={head} tabIndex={-1}>{s.title}</h2>
              <span className="ps-pow" data-dead={s.dead !== 'none' || undefined}>{power(p, s)}</span>
            </div>
            {missed && <div className="ps-warn bad" role="note"><b>Сначала отключите напряжение.</b><Button size="sm" onClick={() => go(missed.id)}>К шагу «{missed.title}»</Button></div>}
            {s.warn && <p className="ps-warn"><b>Осторожно.</b> {s.warn}</p>}
            {s.text && <p>{s.text}</p>}
            {s.k === 'find' && <Fault p={p} onEdit={onEdit} />}
            {s.list.length > 0 && <ol className={cx('ps-list', s.k !== 'cut' && s.k !== 'find' && 'dot')}>{s.list.map(t => <li key={t}>{t}</li>)}</ol>}
            {rail && slots.length > 0 && <Rail slots={slots} label="Щиток на этом шаге" hot={hot} dead={dead} />}
            {gone.length > 0 && <Rail slots={gone} label="Снять из щитка" hot={hot} dead={dead} />}
            {plan && stepOnMap(p, plan, s) && <Suspense fallback={<div className="pw-wait" aria-busy="true" />}><StepMap key={s.id} p={p} plan={plan} s={s} /></Suspense>}
            <PlacePhotos p={p} photos={photos} points={s.points} />
            {s.k === 'meas' && p.lines.filter(l => s.lines.includes(l.id)).map(l => <Meas key={l.id} p={p} l={l} onEdit={onEdit} />)}
            {s.shot && shots.map(([title, at]) => <ShotRow key={at} title={title} photos={shotsOf(photos, at, s.shot as PhotoTag)} busy={busy} full={photos.length >= PHOTO_LIMIT} testId={'ps-' + at} onShot={f => onShot(f, at, s.shot as PhotoTag)} onDrop={onDrop} />)}
            {done && <Button size="sm" variant="ghost" className="ps-undo" onClick={mark}>Снять отметку</Button>}
          </div>
        </section>
        {!wide && list}
        {own}
        <p className="pw-foot-n">Порядок принят по практике. Он не заменяет наряд, инструктаж и требования охраны труда.</p>
      </div>
      {wide && <aside className="pw-side" aria-label="Шаги">{list}</aside>}
      <PartFoot note={'Сделано ' + ready + ' из ' + steps.length}>
        {!done ? <Button variant="primary" onClick={mark}>{DONE[s.k] ?? 'Готово'}</Button> : first ? <Button variant="primary" onClick={() => go(null)}>К текущему шагу</Button> : <Button variant="primary" onClick={onReport}>Открыть отчёт</Button>}
      </PartFoot>
    </div>
  );
}
