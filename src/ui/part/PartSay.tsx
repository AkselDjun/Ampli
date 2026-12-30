import { Suspense, useDeferredValue, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Part, PartAct, PartPointKind } from '../../core/partdata';
import type { Say } from '../../core/partsay';
import { SAY_MAX, applySay, sayOf, targetOf, wattsText } from '../../core/partsay';
import { NO_ROOM, cableText, massPlan } from '../../core/partedit';
import { lineName } from '../../core/partcheck';
import { KIND_NAME } from '../../core/partpanel';
import { fs, plural } from '../../core/format';
import { IconClose } from '../Icons';
import { Button, IconButton } from '../kit';
import { Dictate } from '../parts';
import { ActMenu } from './bits';
import { KIND } from './kinds';
import type { EditPart } from './usePart';
import '../../styles/partsay.css';
import '../../styles/part.css';

type Fix = { act?: PartAct; n?: number };

const POINTS: Record<PartPointKind, [string, string, string]> = {
  s: ['розетка', 'розетки', 'розеток'],
  w: ['выключатель', 'выключателя', 'выключателей'],
  l: ['светильник', 'светильника', 'светильников'],
  o: ['вывод под прибор', 'вывода под приборы', 'выводов под приборы']
};
const MASS = { swap: 'Заменить всё', off: 'Снять всё', rest: 'Остальное не трогать' } as const;
const POINT_ACTS: readonly PartAct[] = ['keep', 'swap', 'move', 'off', 'new'];
const FIXED_ACTS: readonly PartAct[] = ['keep', 'swap', 'off', 'new'];

const fixed = (x: Say, f: Fix | undefined): Say => {
  if (!f) return x;
  if (x.k === 'point') return { ...x, ...f };
  if ((x.k === 'line' || x.k === 'dev') && f.act !== 'move') return { ...x, ...f } as Say;
  return x;
};

function lineBits(p: Part, x: Extract<Say, { k: 'line' }>): string[] {
  const at = targetOf(p, x);
  const fresh = x.act === 'new' || x.act === 'swap';
  const c = x.cable;
  return [
    x.app ? wattsText(x.app.w) + (x.app.said ? '' : ', типовая мощность') : '',
    x.len ? 'кабель ' + fs(x.len) + ' м' : '',
    fresh ? (c.sec || c.metal ? 'сечение подберёт расчёт' : '') : cableText({ cable: c } as Part['lines'][number]),
    !fresh && c.len ? 'кабель ' + fs(c.len) + ' м' : '',
    !fresh && c.ins !== undefined ? 'изоляция ' + fs(c.ins) + ' МОм' : '',
    !fresh && c.zs !== undefined ? 'петля ' + fs(c.zs) + ' Ом' : '',
    x.pts && !x.app ? x.pts.n + ' ' + plural(x.pts.n, POINTS[x.pts.k]) : '',
    at ? 'дополнит линию «' + lineName(at) + '»' : ''
  ].filter(Boolean);
}

function cardOf(p: Part, x: Say): { title: ReactNode; sub: string; of: string } {
  if (x.k === 'point') {
    const name = plural(x.n, POINTS[x.pt]);
    return { title: <><b className="num">{x.n}</b> {name}</>, sub: [x.zone || NO_ROOM, x.name, x.m ? 'на ' + fs(x.m) + ' м' : ''].filter(Boolean).join(' · '), of: KIND[x.pt].many };
  }
  if (x.k === 'line') return { title: x.app ? x.name : /лини/i.test(x.name) ? x.name : 'Линия: ' + x.name.toLowerCase(), sub: [x.zone || NO_ROOM, ...lineBits(p, x)].join(' · '), of: x.name };
  if (x.k === 'dev') {
    const amp = x.In === undefined ? (x.dev === 'vr' || x.dev === 'spd' || x.to ? '' : 'номинал не назван') : (x.curve ?? '') + x.In + ' А';
    return { title: <>{x.n > 1 && <><b className="num">{x.n}</b> × </>}{KIND_NAME[x.dev]}</>, sub: ['Щиток', amp, x.to ? 'поставить ' + x.to + ' А' : '', x.ma ? x.ma + ' мА' : ''].filter(Boolean).join(' · '), of: KIND_NAME[x.dev] };
  }
  if (x.k === 'mass') {
    const plan = massPlan(p, x.zone, x.what);
    return { title: MASS[x.what], sub: [x.what === 'rest' ? 'Кроме: ' + (x.zone || NO_ROOM) : x.zone || NO_ROOM, plan.changes.join(', ') || 'менять нечего', ...plan.warns].join(' · '), of: MASS[x.what] };
  }
  if (x.k === 'panel') return { title: 'Заменить корпус щитка', sub: 'Щиток', of: 'Щиток' };
  if (x.k === 'room') return { title: 'Помещение: ' + x.name, sub: 'Добавится в список', of: x.name };
  return { title: x.text, sub: 'Замечание, сохранится в задачах', of: 'Замечание' };
}

export function PartSay({ p, onEdit }: { p: Part; onEdit: EditPart }) {
  const [text, setText] = useState('');
  const [fix, setFix] = useState<Record<string, Fix | null>>({});
  const box = useRef<HTMLTextAreaElement>(null);
  const late = useDeferredValue(text);
  const found = useMemo(() => sayOf(late, p).map((x, i) => ({ key: i + ':' + x.raw, x })), [late, p]);
  const rows = found.filter(r => fix[r.key] !== null).map(r => ({ key: r.key, x: fixed(r.x, fix[r.key] ?? undefined) }));
  const set = (key: string, v: Fix | null) => setFix(was => ({ ...was, [key]: v && { ...was[key], ...v } }));
  const clear = () => {
    setText('');
    setFix({});
    box.current?.focus({ preventScroll: true });
  };
  const add = () => {
    const list = rows.map(r => r.x);
    onEdit(q => applySay(q, list), 'Записано: ' + list.length);
    clear();
  };
  return (
    <section className="box sy" aria-label="Запись фразой">
      <div className="box-h"><h2><label htmlFor="sySay">Записать фразой</label></h2></div>
      <div className="pw-b">
        <textarea id="sySay" ref={box} rows={2} maxLength={SAY_MAX} value={text} aria-describedby="syHint" onChange={e => setText(e.target.value)} />
        {Dictate && <Suspense fallback={<div className="sy-mic" aria-busy="true" />}><Dictate onText={said => setText(was => [was.trim(), said].filter(Boolean).join(', ').slice(0, SAY_MAX))} /></Suspense>}
        <p id="syHint" className={text ? 'vh' : 'sy-hint'}>Например: «на кухне добавить три розетки и духовку 3 кВт, старая линия алюминий 2,5».{Dictate ? '' : ' Можно диктовать микрофоном на клавиатуре телефона.'}</p>
        <p role="status" className={rows.length ? 'sy-st' : 'vh'}>{rows.length ? 'Черновик. Сверьте числа и статусы, потом запишите.' : ''}</p>
        {rows.length > 0 && (
          <ul className="sy-list" aria-label="Что записать">
            {rows.map(({ key, x }) => {
              const c = cardOf(p, x);
              const n = x.k === 'point' || x.k === 'dev' ? x.n : 0;
              return (
                <li key={key} data-k={x.k}>
                  <div className="sy-t"><span>{c.title}</span><small>{c.sub}</small>{x.left && <small className="sy-left">Не разобрали: «{x.left}». Фраза сохранится в задачах.</small>}</div>
                  <IconButton className="sy-x" label={'Не записывать: ' + x.raw} onClick={() => { set(key, null); box.current?.focus({ preventScroll: true }); }}><IconClose /></IconButton>
                  {(x.k === 'point' || x.k === 'line' || x.k === 'dev') && (
                    <div className="sy-do">
                      {n > 0 && (
                        <span className="pw-cnt">
                          <button type="button" aria-label={c.of + ': меньше'} disabled={n <= 1} onClick={() => set(key, { n: n - 1 })}>−</button>
                          <b className="num" aria-live="polite">{n}</b>
                          <button type="button" aria-label={c.of + ': больше'} disabled={n >= 60} onClick={() => set(key, { n: n + 1 })}>+</button>
                        </span>
                      )}
                      <ActMenu act={x.act} acts={x.k === 'point' ? POINT_ACTS : FIXED_ACTS} of={c.of} onPick={act => set(key, { act })} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {rows.length > 0 && <div className="pw-row sy-go"><Button variant="primary" disabled={late !== text} onClick={add}>Записать {rows.length}</Button><Button variant="ghost" onClick={clear}>Очистить</Button></div>}
      </div>
    </section>
  );
}
