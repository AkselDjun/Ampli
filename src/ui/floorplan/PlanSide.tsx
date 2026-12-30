import { useId, useState } from 'react';
import type { Line } from '../../core/types';
import type { CableWay, PlanLevel, PlanMark, PlanPoint, SitePlan } from '../../core/planpoints';
import { CEIL_MAX, CEIL_MIN, PLAN_LEVELS, PLAN_T_MAX, gangMax } from '../../core/planpoints';
import type { Bound } from '../../core/limits';
import { rangeErr } from '../../core/limits';
import type { RouteResult } from '../../core/floorplan';
import { MARK_H, PANEL_H, isRoute, wayOf } from '../../core/floorplan';
import type { Target } from '../../core/planedit';
import type { Numbered } from '../../core/boards';
import { boardName } from '../../core/boards';
import type { AddKind } from '../../core/gensock';
import { NB, fmt, plural, pn } from '../../core/format';
import { ArmButton, Err, Stepper, errAttrs } from '../common';
import { ChoiceField } from '../fields';
import { Button, Field } from '../kit';
import { AddMenu } from '../AddMenu';
import { MARKS, MARK_NAME } from './PlanArt';
import { cableOf, gapText, isManual, metresText } from './planText';
import '../../styles/floorplan.css';

const CM = 10;
const WAYS: [CableWay, string][] = [['ceil', 'По потолку'], ['wall', 'Вдоль стен'], ['floor', 'По полу']];
const heightBound = (ceil: number): Bound => ({ min: 0, max: ceil / CM, u: 'см', why: 'это выше потолка' });
const CEIL: Bound = { min: CEIL_MIN / CM, max: CEIL_MAX / CM, u: 'см', low: 'высота нужна в сантиметрах', why: 'высота нужна в сантиметрах' };
const STRETCH: Bound = { min: 0.3, max: 100, u: 'м', low: 'на коротком отрезке масштаб получится неточным', why: 'длина нужна в метрах' };

export function NumField({ label, start, hint, placeholder, bound, need, onValue }: {
  label: string;
  start: string;
  hint?: string;
  placeholder?: string;
  bound: Bound;
  need?: boolean;
  onValue: (v: number | undefined) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? start;
  const err = rangeErr(text, bound);
  return (
    <Field id={id} label={label} hint={hint}>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        maxLength={6}
        placeholder={placeholder}
        value={text}
        onChange={e => {
          const v = e.target.value;
          setDraft(v);
          if (!v.trim()) {
            if (!need) onValue(undefined);
          } else if (!rangeErr(v, bound)) onValue(pn(v, 0));
        }}
        onBlur={() => { if (!err) setDraft(null); }}
        {...errAttrs(err, id + 'e')}
      />
      <Err e={err} id={id + 'e'} />
    </Field>
  );
}

const inCm = (mm: number | undefined): string => (mm === undefined ? '' : String(mm / CM).replace('.', ','));

function PointBox({ p, lv, lines, nos, onSet }: { p: PlanPoint; lv: PlanLevel; lines: Line[]; nos: Map<string, string>; onSet: (v: Partial<PlanPoint>) => void }) {
  const id = useId();
  const own = lines.find(l => l.id === p.line);
  const names = [...new Set((own?.apps ?? []).map(a => a.name.trim()).filter(Boolean))];
  const base = MARK_H[p.k];
  const max = gangMax(p.k);
  return (
    <>
      <div className="fp-two n-last">
        <Field id={id + 'k'} label="Что стоит">
          <select id={id + 'k'} value={p.k} onChange={e => onSet({ k: e.target.value as PlanMark })}>
            {MARKS.map(k => <option key={k} value={k}>{MARK_NAME[k]}</option>)}
          </select>
        </Field>
        <div className="f">
          <span className="lbl">{p.k === 'l' ? 'Штук' : 'Постов'}</span>
          <Stepper label={p.k === 'l' ? 'Светильников, шт' : 'Постов в рамке, шт'} value={p.n ?? 1} d={1} min={1} max={max} onChange={v => onSet({ n: Math.min(max, Math.max(1, Math.round(pn(v, 1)))) })} onStep={d => onSet({ n: Math.min(max, Math.max(1, (p.n ?? 1) + d)) })} />
        </div>
      </div>
      <Field id={id + 'g'} label="Группа">
        <select id={id + 'g'} value={p.line} onChange={e => onSet({ line: e.target.value })}>
          {lines.filter(l => !l.feed).map(l => <option key={l.id} value={l.id}>{nos.get(l.id)} {l.name}</option>)}
        </select>
      </Field>
      <div className="fp-two n-first">
        <NumField key={p.id + p.k} label="Высота от пола, см" start={inCm(p.h)} placeholder={base === null ? 'потолок' : inCm(base)} bound={heightBound(lv.ceil)} onValue={v => onSet({ h: v === undefined ? undefined : Math.round(v * CM) })} />
        <Field id={id + 't'} label="Подпись">
          <input id={id + 't'} list={id + 'a'} maxLength={PLAN_T_MAX} placeholder={names[0] ?? 'Необязательно'} value={p.t ?? ''} onChange={e => onSet({ t: e.target.value })} />
        </Field>
      </div>
      <datalist id={id + 'a'}>{names.map(n => <option key={n} value={n} />)}</datalist>
    </>
  );
}

export function SelBox({ sel, lv, lines, nos, onPoint, onPanelH, onScale, onDrop, onDone }: {
  sel: Target;
  lv: PlanLevel;
  lines: Line[];
  nos: Map<string, string>;
  onPoint: (id: string, v: Partial<PlanPoint>) => void;
  onPanelH: (board: string, h: number | undefined) => void;
  onScale: (mm: number) => void;
  onDrop: (t: Target) => void;
  onDone: () => void;
}) {
  const pt = sel.k === 'pt' ? lv.pts.find(p => p.id === sel.id) : undefined;
  const panel = sel.k === 'panel' ? lv.panels.find(p => p.board === sel.board) : undefined;
  const own = sel.k === 'box' && lv.boxes.some(b => b.line === sel.line);
  const feed = panel?.board ? lines.find(l => l.id === panel.board) : undefined;
  const title = pt ? MARK_NAME[pt.k] + ', группа ' + (nos.get(pt.line) ?? '')
    : panel ? (feed ? 'Щиток «' + boardName(feed) + '»' : 'Главный щиток')
      : sel.k === 'box' ? 'Коробка, группа ' + (nos.get(sel.line) ?? '')
        : sel.k === 'riser' ? 'Стояк между этажами' : 'Масштаб';
  if ((sel.k === 'pt' && !pt) || (sel.k === 'panel' && !panel)) return null;
  const drop = pt ? 'Удалить точку' : panel ? 'Убрать щиток' : sel.k === 'riser' ? 'Убрать стояк' : own ? 'Вернуть подобранное место' : '';
  return (
    <section className="fp-sec fp-sel" aria-label="Выбрано на плане">
      <h3>{title}</h3>
      {pt && <PointBox key={pt.id} p={pt} lv={lv} lines={lines} nos={nos} onSet={v => onPoint(pt.id, v)} />}
      {panel && <NumField key={panel.board} label="Высота ввода кабелей от пола, см" start={inCm(panel.h)} placeholder={inCm(PANEL_H)} bound={heightBound(lv.ceil)} onValue={v => onPanelH(panel.board, v === undefined ? undefined : Math.round(v * CM))} />}
      {sel.k === 'cal' && <NumField label="Длина отрезка, м" start={lv.cal?.[4] ? String(lv.cal[4] / 1000).replace('.', ',') : ''} hint="Чем длиннее отрезок, тем точнее масштаб" bound={STRETCH} need onValue={v => { if (v) onScale(Math.round(v * 1000)); }} />}
      {sel.k === 'box' && <p className="fp-note">{own ? 'Место задано вами.' : 'Место подобрано так, чтобы кабеля ушло меньше.'} Перетащите коробку, если она стоит в другом месте.</p>}
      {sel.k === 'riser' && <p className="fp-note">Отметьте стояк на каждом этаже, где есть щиток или точки.</p>}
      <div className="fp-acts">
        {drop && <Button size="sm" variant={own ? 'default' : 'danger'} onClick={() => onDrop(sel)}>{drop}</Button>}
        <Button size="sm" variant="ghost" onClick={onDone}>Готово</Button>
      </div>
    </section>
  );
}

export function ScaleBox({ wall = false, onScale, onCancel }: { wall?: boolean; onScale: (mm: number) => void; onCancel: () => void }) {
  const id = useId();
  const [text, setText] = useState('');
  const [asked, setAsked] = useState(false);
  const err = asked && !text.trim() ? { msg: 'Впишите длину в метрах', hard: true } : rangeErr(text, STRETCH);
  const run = () => {
    if (text.trim() && !err) {
      onScale(Math.round(pn(text, 0) * 1000));
      return;
    }
    setAsked(true);
    document.getElementById(id)?.focus();
  };
  return (
    <form className="fp-sec fp-sel" aria-label="Масштаб плана" onSubmit={e => { e.preventDefault(); run(); }}>
      <h3>Масштаб</h3>
      {wall && <p className="fp-note">Размеры на плане не прочитались. Одна известная длина задаст масштаб всему плану.</p>}
      <Field id={id} label={wall ? 'Длина отмеченной стены, м' : 'Длина отрезка, м'} hint={wall ? 'По плану или по замеру' : 'Чем длиннее отрезок, тем точнее масштаб'}>
        <input id={id} type="text" inputMode="decimal" maxLength={6} ref={wall ? undefined : el => el?.focus({ preventScroll: true })} value={text} onChange={e => setText(e.target.value)} {...errAttrs(err, id + 'e')} />
        <Err e={err} id={id + 'e'} />
      </Field>
      <div className="fp-acts">
        <Button size="sm" variant="primary" type="submit">Сохранить масштаб</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>{wall ? 'Отметить другой отрезок' : 'Отметить заново'}</Button>
      </div>
    </form>
  );
}

export function LineBox({ l, no, r, plan, loop, onLoop, onWay, onWalls, onTake }: {
  l: Line;
  no: string;
  r: RouteResult | undefined;
  plan: SitePlan;
  loop: boolean;
  onLoop: (on: boolean) => void;
  onWay: (way: CableWay) => void;
  onWalls: () => void;
  onTake: () => void;
}) {
  const manual = isManual(l, r);
  const many = isRoute(r) && r.run.s + r.run.w + r.run.l + r.run.o > 0 && plan.levels.reduce((n, lv) => n + lv.pts.filter(p => p.line === l.id).length, 0) > 1;
  const br = isRoute(r) ? r.run.br.reduce((s, m) => s + m, 0) : 0;
  return (
    <section className="fp-sec" aria-label="Выбранная группа">
      <h3><span className="no" data-t={l.type}>{no.replace(/^.* /, '')}</span><span className="fp-ln">{l.name.trim() || 'Без названия'}</span></h3>
      {isRoute(r) ? (
        <dl className="fp-len" aria-live="polite" aria-atomic="true">
          <div><dt>{r.box ? 'До коробки' : loop && many ? 'Шлейф целиком' : 'До точки'}</dt><dd>{metresText(r.len)}</dd></div>
          {r.box && <div><dt>Отводы</dt><dd>{metresText(br)}</dd></div>}
          {r.box && <div><dt>Всего</dt><dd>{metresText(r.len + br)}</dd></div>}
        </dl>
      ) : <p className="fp-note">Длина по плану не посчитана: {gapText(r, plan)}.</p>}
      {manual && (
        <div className="fp-manual">
          <span>В проекте длина вписана вручную: {fmt(pn(l.len, 0), 1)}{NB}м.</span>
          <Button size="sm" variant="tonal" onClick={onTake}>Взять с плана</Button>
        </div>
      )}
      {l.type !== 'light' && <ChoiceField<CableWay> name={'way-' + l.id} label="Кабель этой группы" value={wayOf(plan, l)} items={WAYS} onChange={onWay} />}
      {isRoute(r) && r.part && (
        <div className="fp-manual">
          <span>Не все комнаты на пути обведены, поэтому часть кабеля посчитана напрямик.</span>
          <Button size="sm" variant="tonal" onClick={onWalls}>Обвести комнаты</Button>
        </div>
      )}
      {many && (
        <ChoiceField<string> name={'loop-' + l.id} label="Соединение" tip="Через коробку: от щитка до коробки и от неё к каждой точке. Шлейфом: от точки к точке, коробки нет." tipLabel="Чем отличаются соединения" value={loop ? 'y' : 'n'} items={[['n', 'Через коробку'], ['y', 'Шлейфом']]} onChange={v => onLoop(v === 'y')} />
      )}
    </section>
  );
}

export function LineList({ rows, routes, plan, active, onPick, onTake, onAdd }: { rows: Numbered[]; routes: Map<string, RouteResult>; plan: SitePlan; active: string | null; onPick: (id: string) => void; onTake: () => void; onAdd: (t: AddKind) => void }) {
  const done = rows.filter(n => n.x.l.byPlan).length;
  const own = rows.filter(n => isManual(n.x.l, routes.get(n.x.l.id))).length;
  return (
    <section className="fp-sec fp-list" aria-label="Группы на плане">
      <div className="fp-list-h">
        <h3>Группы <span className="sec-n">{done} из {rows.length}<span className="vh"> по плану</span></span></h3>
        <AddMenu down onAdd={onAdd} />
      </div>
      {!rows.length && <p className="fp-note">В проекте нет групп. Добавьте первую, чтобы поставить её точки.</p>}
      {own > 1 && (
        <div className="fp-manual">
          <span>У {own} {plural(own, ['группы', 'групп', 'групп'])} длина вписана вручную, план её не меняет.</span>
          <Button size="sm" variant="tonal" onClick={onTake}>Взять с плана у всех</Button>
        </div>
      )}
      <ul>
        {rows.map(({ x: { l }, no }) => {
          const r = routes.get(l.id);
          return (
            <li key={l.id}>
              <button type="button" className={'fp-row' + (l.id === active ? ' on' : '')} aria-current={l.id === active || undefined} onClick={() => onPick(l.id)}>
                <span className="no" data-t={l.type}>{no.replace(/^.* /, '')}</span>
                <span className="fp-row-t"><b>{l.feed ? 'Питание: ' + boardName(l) : l.name.trim() || 'Без названия'}</b>{l.zone && <small>{l.zone}</small>}</span>
                <span className="fp-row-v">
                  {isRoute(r) ? <b>{metresText(cableOf(l))}</b> : <span className="fp-gap">{gapText(r, plan)}</span>}
                  {isManual(l, r) && <small>вручную</small>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function NameField({ id, name, onName }: { id: string; name: string; onName: (v: string) => void }) {
  const [text, setText] = useState(name);
  return (
    <input
      id={id}
      maxLength={PLAN_T_MAX}
      value={text}
      onChange={e => {
        setText(e.target.value);
        if (e.target.value.trim()) onName(e.target.value);
      }}
      onBlur={() => { if (!text.trim()) setText(name); }}
    />
  );
}

export const CeilField = ({ lv, onLevel }: { lv: PlanLevel; onLevel: (v: Partial<PlanLevel>) => void }) => (
  <NumField label="Высота потолка, см" start={inCm(lv.ceil)} bound={CEIL} need onValue={v => { if (v) onLevel({ ceil: Math.round(v * CM), ceilOk: true }); }} />
);

export function PlanSettings({ plan, lv, house, busy, ceil = true, onLevel, onWay, onAdd, onReplace, onTurn, onDropLevel, onDropPlan }: {
  plan: SitePlan;
  lv: PlanLevel;
  house: boolean;
  busy: boolean;
  ceil?: boolean;
  onLevel: (v: Partial<PlanLevel>) => void;
  onWay: (way: CableWay) => void;
  onAdd: () => void;
  onReplace: () => void;
  onTurn: () => void;
  onDropLevel: () => void;
  onDropPlan: () => void;
}) {
  const id = useId();
  const many = plan.levels.length > 1;
  const n = lv.pts.length;
  return (
    <details className="fp-sec fp-set">
      <summary>Настройки плана</summary>
      <div className={ceil ? 'fp-two' : undefined}>
        <Field id={id + 'n'} label={many || house ? 'Название этажа' : 'Название плана'}>
          <NameField key={lv.id} id={id + 'n'} name={lv.name} onName={name => onLevel({ name })} />
        </Field>
        {ceil && <CeilField key={lv.id} lv={lv} onLevel={onLevel} />}
      </div>
      <div className="fp-way">
        <ChoiceField<CableWay> name="fp-way" label="Розеточные и силовые кабели" tipLabel="Как считаются трассы" tip="По потолку: через комнату со спусками к точкам. Вдоль стен: под потолком в обход комнаты. По полу: с подъёмами к точкам. Свет всегда идёт по потолку. У отдельной группы способ меняется в её карточке." value={plan.way ?? 'ceil'} items={WAYS} onChange={onWay} />
      </div>
      <div className="fp-acts">
        <Button size="sm" disabled={busy || plan.levels.length >= PLAN_LEVELS} onClick={onAdd}>Добавить этаж</Button>
        <Button size="sm" disabled={busy} onClick={onReplace}>{lv.img ? 'Заменить снимок' : 'Подложить снимок'}</Button>
        <Button size="sm" disabled={busy} onClick={onTurn}>Повернуть на 90°</Button>
      </div>
      <div className="fp-acts">
        {many && <ArmButton size="sm" variant="danger" label={'Удалить «' + lv.name + '»'} armedLabel={n ? 'Удалить этаж и ' + n + ' ' + plural(n, ['точку', 'точки', 'точек']) + '?' : 'Удалить этаж?'} onRun={onDropLevel} />}
        <ArmButton size="sm" variant="danger" label="Удалить план" armedLabel="Удалить план и все точки?" onRun={onDropPlan} />
      </div>
    </details>
  );
}
