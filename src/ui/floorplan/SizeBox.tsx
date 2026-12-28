import { useState } from 'react';
import type { PlanGap, PlanLevel, PlanRoom, Swing } from '../../core/planpoints';
import { AREA_MAX, CEIL_MAX, CEIL_MIN, OUT_MAX, OUT_MIN, RAIL_MAX, RAIL_MIN } from '../../core/planpoints';
import type { Bound } from '../../core/limits';
import { unitMm } from '../../core/floorplan';
import { clockOrder, gapWay, setRoom } from '../../core/roomplan';
import type { Lack } from '../../core/plansize';
import { OUT_TYP, RAIL_TYP, canGuess, gapRooms, guess, hingeOf, lacksOf, setSide, sideOf, sidesOf, swingOf, typicalSwing } from '../../core/plansize';
import { NB, fmt, plural } from '../../core/format';
import { Button, Field } from '../kit';
import { ChoiceField } from '../fields';
import { CeilField, NumField } from './PlanSide';

const M = 1000;
const CM = 10;
const SIDE: Bound = { min: 0.1, max: 100, u: 'м', low: 'длина нужна в метрах', why: 'длина нужна в метрах' };
const AREA: Bound = { min: 0.1, max: AREA_MAX, u: 'м²', low: 'площадь нужна в метрах', why: 'площадь нужна в метрах' };
const CEIL: Bound = { min: CEIL_MIN / CM, max: CEIL_MAX / CM, u: 'см', low: 'высота нужна в сантиметрах', why: 'высота нужна в сантиметрах' };
const RAIL: Bound = { min: RAIL_MIN / CM, max: RAIL_MAX / CM, u: 'см', low: 'высота нужна в сантиметрах', why: 'высота нужна в сантиметрах' };
const OUT: Bound = { min: OUT_MIN / CM, max: OUT_MAX / CM, u: 'см', low: 'толщина нужна в сантиметрах', why: 'толщина нужна в сантиметрах' };
const NORTH: [number, string][] = [[0, 'Вверху'], [45, 'Вверху справа'], [90, 'Справа'], [135, 'Внизу справа'], [180, 'Внизу'], [225, 'Внизу слева'], [270, 'Слева'], [315, 'Вверху слева']];

const nameOf = (r: PlanRoom | undefined): string => r?.name || 'Без названия';
const inM = (mm: number): string => fmt(mm / M, 2);

export function SideFields({ r, lv, onLevel }: { r: PlanRoom; lv: PlanLevel; onLevel: (v: PlanLevel) => void }) {
  const mm = unitMm(lv);
  const [was, setWas] = useState<PlanLevel | null>(null);
  const [bad, setBad] = useState(false);
  const sides = sidesOf(r.at, mm);
  const set = (i: number, v: number | undefined) => {
    const next = setSide(lv, r.id, i, v ? Math.round(v * M) : null, was ?? lv);
    setBad(!next);
    if (next) onLevel(next);
  };
  return (
    <div className="fp-sides" role="group" aria-label="Длины стен" onFocus={() => setWas(lv)} onBlur={() => { setWas(null); setBad(false); }}>
      {clockOrder(r.at).map((i, k) => (
        <NumField key={i} label={'Стена ' + (k + 1) + ', м'} start={r.sz?.[i] ? inM(r.sz[i]) : ''} placeholder={inM(sides[i])} bound={SIDE} onValue={v => set(i, v)} />
      ))}
      <p className="fp-note" role="status">{bad ? 'С такой длиной стены не сходятся. Проверьте соседние размеры.' : 'Номера стен показаны на плане. Серым стоит длина по масштабу: впишите свою, если знаете точно.'}</p>
    </div>
  );
}

export function RoomMore({ r, lv, onLevel }: { r: PlanRoom; lv: PlanLevel; onLevel: (v: PlanLevel) => void }) {
  const set = (v: Partial<Omit<PlanRoom, 'id'>>) => onLevel(setRoom(lv, r.id, v));
  return (
    <>
      <div className="fp-two">
        <NumField label="Площадь с плана, м²" start={r.area ? fmt(r.area, 2) : ''} hint="для сверки" bound={AREA} onValue={v => set({ area: v })} />
        <NumField label="Потолок, см" start={r.ceil ? String(r.ceil / CM) : ''} hint={'на этаже ' + fmt(lv.ceil / CM, 0)} bound={CEIL} onValue={v => set({ ceil: v ? Math.round(v * CM) : undefined })} />
      </div>
      <label className="fp-chk"><input type="checkbox" checked={!!r.rail} onChange={e => set({ rail: e.target.checked ? RAIL_TYP : undefined })} /><span>Открытый балкон с ограждением</span></label>
      {!!r.rail && <NumField label="Высота ограждения, см" start={String(r.rail / CM)} bound={RAIL} need onValue={v => { if (v) set({ rail: Math.round(v * CM) }); }} />}
    </>
  );
}

const endNames = (g: PlanGap): [string, string] => {
  const [x, y] = gapWay(g);
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? ['Слева', 'Справа'] : ['Справа', 'Слева'];
  return y > 0 ? ['Сверху', 'Снизу'] : ['Снизу', 'Сверху'];
};

export function SwingFields({ g, lv, onSwing }: { g: PlanGap; lv: PlanLevel; onSwing: (o: Swing) => void }) {
  const into = gapRooms(lv, g);
  const [a, b] = into.map(i => (i < 0 ? 'Наружу' : nameOf(lv.rooms?.[i])));
  const base = g.o || typicalSwing(lv, g);
  const set = (v: string) => {
    if (v === 'none') onSwing(0);
    else if (v) onSwing(swingOf(hingeOf(base), v === 'b' ? 1 : 0));
  };
  return (
    <>
      <Field id={'swing-' + g.id} label="Куда открывается">
        <select id={'swing-' + g.id} value={g.o === undefined ? '' : g.o === 0 ? 'none' : sideOf(g.o) ? 'b' : 'a'} onChange={e => set(e.target.value)}>
          {g.o === undefined && <option value="">Не указано</option>}
          <option value="a">{a}</option>
          <option value="b">{a === b ? b + ', другая сторона' : b}</option>
          <option value="none">Проём без двери</option>
        </select>
      </Field>
      {!!g.o && <ChoiceField<0 | 1> name={'hinge-' + g.id} label="Петли на плане" value={hingeOf(g.o)} items={endNames(g).map((n, i): [0 | 1, string] => [i as 0 | 1, n])} onChange={h => onSwing(swingOf(h, sideOf(base)))} />}
    </>
  );
}

function lackText(k: Lack, lv: PlanLevel): string {
  const room = (id: string): string => nameOf(lv.rooms?.find(r => r.id === id));
  if (k.k === 'out') return 'Толщина наружных стен';
  if (k.k === 'ceil') return 'Высота потолка: пока 270' + NB + 'см';
  if (k.k === 'north') return 'Где север: от него зависит солнце в окнах';
  if (k.k === 'tall') return 'Высота ' + k.ids.length + ' ' + plural(k.ids.length, ['проёма', 'проёмов', 'проёмов']);
  if (k.k === 'swing') return 'Куда открывается ' + k.ids.length + ' ' + plural(k.ids.length, ['дверь', 'двери', 'дверей']);
  if (k.k === 'size') return 'Точные длины стен: ' + (k.ids.length > 2 ? k.ids.length + ' ' + plural(k.ids.length, ['помещение', 'помещения', 'помещений']) : k.ids.map(room).join(', '));
  if (k.k === 'way') return 'Нет прохода: ' + (k.ids.length > 2 ? k.ids.length + ' ' + plural(k.ids.length, ['помещение', 'помещения', 'помещений']) : k.ids.map(room).join(', ')) + '. Поставьте дверь или проём, чтобы войти в 3D';
  if (k.k === 'clash') return room(k.id) + ': размеры стен расходятся на ' + fmt(k.off / CM, 1) + NB + 'см';
  if (k.k === 'area') return room(k.id) + ': на плане ' + fmt(k.said, 2) + NB + 'м², по стенам ' + fmt(k.got, 2) + NB + 'м²';
  if (k.k !== 'over') return '';
  return room(k.id) + ' и ' + room(k.other) + ' заходят друг на друга на ' + fmt(k.off / CM, 1) + NB + 'см';
}

const TAKE: Partial<Record<Lack['k'], string>> = { out: 'Взять ' + OUT_TYP / CM + NB + 'см', ceil: 'Верно', tall: 'Взять типовую', swing: 'Подобрать', size: 'Взять по масштабу' };

export type LackSpot = { k: 'room' | 'gap'; id: string };

const spotOf = (k: Lack): LackSpot | null =>
  k.k === 'tall' || k.k === 'swing' ? { k: 'gap', id: k.ids[0] } : k.k === 'size' || k.k === 'way' ? { k: 'room', id: k.ids[0] } : 'id' in k ? { k: 'room', id: k.id } : null;

export function FloorSizes({ lv, onLevel, onPick }: { lv: PlanLevel; onLevel: (v: PlanLevel) => void; onPick: (t: LackSpot) => void }) {
  const lacks = lacksOf(lv);
  const set = (v: Partial<PlanLevel>) => onLevel({ ...lv, ...v });
  return (
    <section className="fp-sec" aria-label="Размеры этажа">
      <h3>Размеры этажа</h3>
      <div className="fp-two">
        <CeilField key={lv.id + 'c'} lv={lv} onLevel={set} />
        <NumField key={lv.id + 'o'} label="Наружные стены, см" start={lv.out ? fmt(lv.out / CM, 1) : ''} placeholder="Толщина" bound={OUT} onValue={v => set({ out: v ? Math.round(v * CM) : undefined })} />
      </div>
      <Field id={'north-' + lv.id} label="Север на плане">
        <select id={'north-' + lv.id} value={lv.north ?? ''} onChange={e => set({ north: e.target.value === '' ? undefined : Number(e.target.value) })}>
          <option value="">Не указан</option>
          {lv.north !== undefined && !NORTH.some(n => n[0] === lv.north) && <option value={lv.north}>{fmt(lv.north, 1)}°</option>}
          {NORTH.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
      </Field>
      {lacks.length > 0 && (
        <div className="fp-need" role="group" aria-label="Чего не хватает для точного 3D">
          <h4>Чего не хватает для точного 3D <span className="sec-n">{lacks.length}</span></h4>
          <ul>
            {lacks.map((k, i) => {
              const to = spotOf(k);
              return (
                <li key={k.k + ('id' in k ? k.id + ('other' in k ? k.other : '') : i)}>
                  <span>{lackText(k, lv)}</span>
                  {to && <Button size="sm" variant="ghost" onClick={() => onPick(to)}>Открыть</Button>}
                  {canGuess(k.k) && <Button size="sm" variant="tonal" onClick={() => onLevel(guess(lv, k.k))}>{TAKE[k.k]}</Button>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!lacks.length && !!lv.rooms?.length && <p className="fp-note">Все размеры заданы, 3D построено по ним.</p>}
    </section>
  );
}
