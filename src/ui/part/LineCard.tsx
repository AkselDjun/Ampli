import { useState } from 'react';
import type { LineType } from '../../core/types';
import type { Metal, Part, PartApp, PartCable, PartLine, PartPe, Sure } from '../../core/partdata';
import { PART_MAX, PART_SECS } from '../../core/partdata';
import type { LineCheck } from '../../core/partcheck';
import { devOf, lenOf, lineName, pointsOf } from '../../core/partcheck';
import type { LinePatch } from '../../core/partedit';
import { PART_LOADS, addDev, appOf, bindDev, delLine, patchDev, patchLine, patchPoint, roomNames } from '../../core/partedit';
import { lineNo } from '../../core/partpanel';
import { TYPES } from '../../core/norms';
import { fs } from '../../core/format';
import { DoneFoot, Fold, Sheet, Stepper } from '../common';
import { Button, Field, IconButton } from '../kit';
import { IconPlus, IconTrash } from '../Icons';
import { ACT, ActMenu, CheckRow, Picks } from './bits';
import { KIND } from './kinds';
import type { EditPart } from './usePart';
import '../../styles/part.css';

const num = (v: string): number | undefined => {
  const n = Number(v.trim().replace(',', '.'));
  return v.trim() && Number.isFinite(n) && n >= 0 ? n : undefined;
};

export function NumField({ id, label, unit, value, max, hint, pos, onSet }: { id: string; label: string; unit: string; value: number | undefined; max: number; hint?: string; pos?: boolean; onSet: (v: number | undefined) => void }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === undefined ? '' : fs(value));
  const got = num(shown);
  const bad = shown.trim() !== '' && (got === undefined || got > max || (pos && got <= 0));
  return (
    <Field id={id} label={label + ', ' + unit} hint={hint}>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={shown}
        aria-invalid={bad || undefined}
        aria-describedby={bad ? id + '-e' : undefined}
        onChange={e => {
          setText(e.target.value);
          const v = num(e.target.value);
          if (!e.target.value.trim()) onSet(undefined);
          else if (v !== undefined && v <= max && !(pos && v <= 0)) onSet(v);
        }}
        onBlur={() => { if (!bad) setText(null); }}
      />
      {bad && <small className="err" id={id + '-e'}>{pos ? 'Введите число больше 0, не больше ' : 'Введите число от 0 до '}{max}</small>}
    </Field>
  );
}

const SURE: readonly (readonly [Sure, string])[] = [['yes', 'Осмотрел'], ['maybe', 'Со слов'], ['no', 'Не знаю']];
const METALS: readonly (readonly [Metal | '', string])[] = [['cu', 'Медь'], ['al', 'Алюминий'], ['', 'Не знаю']];
const PES: readonly (readonly [PartPe | '', string])[] = [['yes', 'Есть'], ['no', 'Нет'], ['jumper', 'Перемычка с N'], ['', 'Не знаю']];
const TYPE_ITEMS = (['socket', 'light', 'power'] as const).map((t): readonly [LineType, string] => [t, TYPES[t].label]);
const RATE: readonly number[] = [10, 16, 20, 25];
const RATE_MORE: readonly number[] = [6, 32, 40, 50, 63];

export function LineCard({ p, l, check, onEdit, onClose }: { p: Part; l: PartLine; check?: LineCheck; onEdit: EditPart; onClose: () => void }) {
  const [more, setMore] = useState(false);
  const set = (v: LinePatch) => onEdit(q => patchLine(q, l.id, v));
  const cable = (c: PartCable) => set({ cable: c });
  const old = l.act !== 'new';
  const next = l.act === 'new' || l.act === 'swap';
  const dev = devOf(p, l);
  const ext = l.act === 'keep' ? pointsOf(p, l).filter(q => q.act === 'new' || q.act === 'move') : [];
  const secs = PART_SECS[l.cable.metal ?? 'cu'];
  const rate = (In: number | undefined) => onEdit(q => {
    if (dev) return patchDev(q, dev.id, { In });
    const made = addDev(q, { kind: 'mcb', In, sure: In === undefined ? 'no' : l.sure === 'maybe' ? 'maybe' : 'yes' });
    return made === q ? q : bindDev(made, made.devs[made.devs.length - 1].id, l.id);
  });
  const apps = (list: PartApp[]) => set({ apps: list });
  const setApp = (i: number, v: Partial<PartApp>) => apps(l.apps.map((a, k) => (k === i ? { ...a, ...v } : a)));
  const rates = more || (dev?.In !== undefined && !RATE.includes(dev.In)) ? [...RATE, ...RATE_MORE].sort((a, b) => a - b) : RATE;
  return (
    <Sheet
      open
      onClose={onClose}
      kind="panel"
      title={'Линия ' + lineNo(p, l.id)}
      sub={[l.zone, lineName(l)].filter(Boolean).join(', ')}
      footer={<DoneFoot onDone={onClose} />}
    >
      <div className="pw-card">
        <div className="pw-two">
          <Field id="pwName" label="Название"><input id="pwName" type="text" autoComplete="off" maxLength={PART_MAX.name} value={l.name} onChange={e => set({ name: e.target.value })} /></Field>
          <Field id="pwZone" label="Помещение">
            <input id="pwZone" type="text" autoComplete="off" maxLength={PART_MAX.name} list="pwZones" value={l.zone} onChange={e => set({ zone: e.target.value })} />
            <datalist id="pwZones">{roomNames(p).map(z => <option key={z} value={z} />)}</datalist>
          </Field>
        </div>
        <Picks label="Тип линии" value={l.type} items={TYPE_ITEMS} onPick={type => set({ type })} />
        <div className="pw-line-act">
          <span className="lbl">Что делаем с линией</span>
          <ActMenu act={l.act} acts={old ? ['keep', 'swap', 'off'] : ['new', 'keep']} of={lineName(l)} onPick={a => { if (a !== 'move') set({ act: a }); }} />
        </div>
        {old && (
          <section className="pw-sec" aria-labelledby="pwOld">
            <h3 id="pwOld">Что есть сейчас</h3>
            <Picks label="Откуда знаете" value={l.sure} items={SURE} onPick={sure => set({ sure })} />
            {l.sure === 'no' && (l.cable.metal || l.cable.sec || l.cable.pe) && <p className="muted">Данные о кабеле в расчёт не идут, пока стоит «Не знаю».</p>}
            <Picks<Metal | ''> label="Жилы" value={l.cable.metal ?? ''} items={METALS} onPick={m => cable({ metal: m || undefined })} />
            <Picks<number> label="Сечение, мм²" value={l.cable.sec ?? 0} items={[...secs.map((s): readonly [number, string] => [s, fs(s)]), [0, 'Не знаю']]} onPick={s => cable({ sec: s || undefined })} />
            <Picks<PartPe | ''> label="Защитный проводник PE" value={l.cable.pe ?? ''} items={PES} onPick={v => cable({ pe: v || undefined })} />
            <div className="pw-f" role="group" aria-label="Автомат линии в щитке">
              <span className="lbl" aria-hidden="true">Автомат в щитке</span>
              <div className="pw-picks">
                {rates.map(n => <button key={n} type="button" className="chip pw-pick num" aria-pressed={dev?.In === n} onClick={() => rate(n)}>{(dev?.curve ?? 'C') + n}</button>)}
                {rates === RATE && <button type="button" className="chip pw-pick" onClick={() => setMore(true)}>Другой</button>}
                <button type="button" className="chip pw-pick" aria-pressed={!!dev && dev.In === undefined} onClick={() => rate(undefined)}>Не знаю</button>
              </div>
            </div>
            <label className="pw-tick"><input type="checkbox" checked={!!l.cable.bad} onChange={e => cable({ bad: e.target.checked || undefined })} /><span>Следы нагрева или повреждённая изоляция</span></label>
          </section>
        )}
        {next && <NumField pos id="pwLen" label="Длина нового кабеля" unit="м" max={PART_MAX.len} value={l.len} hint={l.len === undefined && lenOf(l) ? 'Не вписана: считаем как у старого, ' + fs(lenOf(l) as number) + ' м' : 'От щитка до дальней точки'} onSet={len => set({ len })} />}
        {ext.length > 0 && (
          <div className="pw-two" role="group" aria-label="Кабель до новых точек">
            {ext.map(q => <NumField pos key={q.id} id={'pwM-' + q.id} label={'Кабель до точки: ' + KIND[q.k].one.toLowerCase() + (q.n > 1 ? ' ×' + q.n : '')} unit="м" max={PART_MAX.len} value={q.m} hint={ACT[q.act].name + (q.zone ? ', ' + q.zone : '') + '. От старой линии'} onSet={m => onEdit(x => patchPoint(x, q.id, { m }))} />)}
          </div>
        )}
        <section className="pw-sec" aria-labelledby="pwApps">
          <h3 id="pwApps">Приборы</h3>
          {l.apps.length === 0 && <p className="muted">{old ? 'Впишите, что уже включено и что добавится.' : 'Впишите приборы: по ним подберутся автомат и кабель.'}</p>}
          <ul className="pw-apps">
            {l.apps.map((a, i) => (
              <li key={i}>
                <input type="text" aria-label={'Название прибора ' + (i + 1)} autoComplete="off" maxLength={PART_MAX.name} value={a.name} onChange={e => setApp(i, { name: e.target.value })} />
                <Stepper plain d={100} min={0} max={PART_MAX.w} label={'Мощность, Вт: ' + a.name} value={a.w || ''} onChange={v => setApp(i, { w: num(v) ?? 0 })} onStep={() => undefined} />
                <span className="pw-unit" aria-hidden="true">Вт</span>
                {old && <button type="button" className="chip" aria-pressed={!a.was} aria-label={a.name + ': добавится'} onClick={() => setApp(i, { was: a.was ? undefined : true })}>{a.was ? 'был' : 'новый'}</button>}
                <IconButton label={'Убрать прибор: ' + a.name} onClick={() => apps(l.apps.filter((_, k) => k !== i))}><IconTrash /></IconButton>
              </li>
            ))}
          </ul>
          <div className="chips">
            {PART_LOADS.filter(n => !l.apps.some(a => a.name === n)).slice(0, 6).map(n => <button key={n} type="button" className="chip" onClick={() => apps([...l.apps, appOf(n)])}><IconPlus />{n}</button>)}
            <button type="button" className="chip" onClick={() => apps([...l.apps, { name: 'Прибор', w: 0, n: 1 }])}><IconPlus />Другой</button>
          </div>
        </section>
        {old && (
          <Fold title="Замеры">
            <div className="pw-two">
              <NumField id="pwIns" label="Изоляция" unit="МОм" max={10000} value={l.cable.ins} onSet={ins => cable({ ins })} />
              <NumField pos id="pwZs" label="Петля фаза-нуль" unit="Ом" max={100} value={l.cable.zs} onSet={zs => cable({ zs })} />
              <NumField pos id="pwOldLen" label="Длина старого кабеля" unit="м" max={PART_MAX.len} value={l.cable.len} onSet={len => cable({ len })} />
            </div>
          </Fold>
        )}
        {check && check.rows.length > 0 && (
          <section className="pw-sec" aria-labelledby="pwRows">
            <h3 id="pwRows">Проверка линии</h3>
            <ul className="pw-rows">{check.rows.map(r => <CheckRow key={r.id} r={r} />)}</ul>
          </section>
        )}
        <Button variant="danger" onClick={() => { onClose(); onEdit(q => delLine(q, l.id), 'Линия удалена: ' + lineName(l)); }}>Удалить линию</Button>
      </div>
    </Sheet>
  );
}
