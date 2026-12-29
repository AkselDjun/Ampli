import { useState } from 'react';
import type { Device, Photo } from '../../core/types';
import type { Metal, Part, PartDevKind, PartNet, PartPanel } from '../../core/partdata';
import { DEV_IN, PART_SECS } from '../../core/partdata';
import type { PartCheck } from '../../core/partcheck';
import { inputDev, lineName, panelAfter } from '../../core/partcheck';
import { byHand, addBreaker, addDev, addLine, bindDev, patchDev } from '../../core/partedit';
import type { PanelSlot } from '../../core/partpanel';
import { KIND_NAME, devName, lineNo, panelSlots } from '../../core/partpanel';
import { WALLS } from '../../core/walls';
import { fs, plural } from '../../core/format';
import { Fold, Seg } from '../common';
import { Empty } from '../fields';
import { DevFace } from '../DevFace';
import { MenuButton } from '../MenuButton';
import { IconCamera, IconDown } from '../Icons';
import { cx } from '../kit';
import { usePhotoUrls } from '../PhotoStrip';
import { ACT, ActTag, CheckRow, Picks } from './bits';
import { NumField } from './LineCard';
import { ShotButton } from './ShotButton';
import type { EditPart } from './usePart';

const FACE: Record<PartDevKind, Device['kind']> = { in: 'in', rcd: 'rcd', mcb: 'mcb', rcbo: 'mcb', vr: 'vr', spd: 'spd', other: 'mcb' };
const QUICK: readonly number[] = [10, 16, 20, 25];
const INPUTS: readonly number[] = [16, 20, 25, 32, 40, 50, 63];
const ADD: readonly PartDevKind[] = ['rcd', 'rcbo', 'vr', 'spd', 'other'];
const BOXES: readonly number[] = [12, 18, 24, 36];

const slotTitle = (s: PanelSlot): string => {
  const what = s.dev && (s.act === 'keep' || s.act === 'off') ? devName(s.dev) : KIND_NAME[s.kind] + ' ' + s.label;
  return [what, s.line ? 'линия ' + s.no + ' ' + lineName(s.line) : s.kind === 'mcb' || s.kind === 'rcbo' ? 'линия неизвестна' : '', ACT[s.act].name.toLowerCase(), s.draft ? 'номинал не проверен' : ''].filter(Boolean).join(', ');
};

function Slot({ s, onOpen }: { s: PanelSlot; onOpen: () => void }) {
  return (
    <li className="pw-slot" data-act={s.act} style={{ gridColumn: 'span ' + Math.min(12, s.mod) }}>
      <button type="button" aria-label={slotTitle(s)} onClick={onOpen}>
        <span className="pw-face"><DevFace d={{ kind: FACE[s.kind], mod: s.mod, label: s.label, sub: s.sub, title: '', ...(s.dev?.ma ? { ma: s.dev.ma } : {}) }} sub={s.sub} dead={false} /></span>
        <span className="pw-tagl num" aria-hidden="true">{s.act !== 'keep' && <i>{ACT[s.act].sign}</i>}{s.no || (s.kind === 'mcb' || s.kind === 'rcbo' ? '?' : '')}</span>
      </button>
    </li>
  );
}

export function PanelTab({ p, check, shots, busy, onEdit, onShot, onDev, onLine }: { p: Part; check: PartCheck; shots: Photo[]; busy: boolean; onEdit: EditPart; onShot: (f: FileList | null) => Promise<void>; onDev: (id: string) => void; onLine: (id: string) => void }) {
  const [when, setWhen] = useState<'was' | 'now'>('was');
  const [ask, setAsk] = useState<string | null>(null);
  const urls = usePhotoUrls(shots.map(x => x.id));
  const slots = panelSlots(p, when);
  const after = panelAfter(p);
  const input = inputDev(p);
  const asked = p.devs.find(d => d.id === ask);
  const free = p.lines.filter(l => l.act !== 'new' && !p.devs.some(d => d.line === l.id));
  const setPanel = (v: Partial<PartPanel>) => onEdit(q => ({ ...q, panel: byHand({ ...q.panel, ...v }) }));
  const setNet = (v: Partial<PartNet>) => onEdit(q => ({ ...q, net: { ...q.net, ...v } }));
  const add = (In: number | undefined) => {
    const next = addBreaker(p, In);
    if (next === p) return;
    onEdit(() => next);
    setWhen('was');
    setAsk(next.devs[next.devs.length - 1].id);
  };
  const other = (type: 'light' | 'socket' | 'power', name: string) => {
    if (!asked) return;
    onEdit(q => {
      const made = addLine(q, { name, type, zone: '', act: 'keep' });
      return made === q ? q : bindDev(made, asked.id, made.lines[made.lines.length - 1].id);
    });
    setAsk(null);
  };
  const used = when === 'was' ? after.was : after.used;
  const rows = [...check.input, ...check.panel].filter(r => r.k !== 'ok');
  return (
    <div className="pw-cols">
      <div className="pw-main">
        <section className="box pw-din" aria-labelledby="pwDin">
          <div className="box-h">
            <h2 id="pwDin">Щиток</h2>
            <Seg name="pwWhen" label="Какой щиток показать" value={when} items={[['was', 'Сейчас'], ['now', 'После']]} onChange={setWhen} />
          </div>
          <div className="pw-din-b">
            {slots.length ? <ul className="pw-rail" aria-label={when === 'was' ? 'Аппараты сейчас' : 'Аппараты после работ'}>{slots.map(s => <Slot key={s.key} s={s} onOpen={() => (s.dev ? onDev(s.dev.id) : s.line && onLine(s.line.id))} />)}</ul> : <Empty>Добавьте аппараты кнопками ниже.</Empty>}
            <p className="pw-mods">Занято {used} {plural(used, ['модуль', 'модуля', 'модулей'])}{after.box !== undefined ? ' из ' + (when === 'was' ? p.panel.box ?? '?' : after.box) : ', размер корпуса не указан'}</p>
            {when === 'now' && slots.some(s => s.act !== 'keep') && <p className="pw-key">{(['swap', 'new', 'off'] as const).filter(a => slots.some(s => s.act === a)).map(a => <ActTag key={a} act={a} />)}</p>}
          </div>
        </section>
        {asked && (
          <section className="pw-ask" aria-label="Куда идёт автомат">
            <b>{devName(asked)}: куда идёт?</b>
            <div className="pw-picks">
              {free.map(l => <button key={l.id} type="button" className="chip pw-pick" onClick={() => { onEdit(q => bindDev(q, asked.id, l.id)); setAsk(null); }}><span className="num">{lineNo(p, l.id)}</span> {lineName(l)}</button>)}
              <button type="button" className="chip pw-pick" onClick={() => other('light', 'Свет')}>+ Свет</button>
              <button type="button" className="chip pw-pick" onClick={() => other('socket', 'Розетки')}>+ Розетки</button>
              <button type="button" className="chip pw-pick" onClick={() => other('power', 'Прибор')}>+ Прибор</button>
              <button type="button" className="chip pw-pick" onClick={() => setAsk(null)}>Не знаю</button>
            </div>
          </section>
        )}
        <section className="box" aria-labelledby="pwAdd">
          <div className="box-h"><h2 id="pwAdd">Что стоит в щитке</h2></div>
          <div className="pw-b">
            <Picks<number> label="Вводной автомат, А" value={input ? input.In ?? 0 : undefined} items={[...INPUTS.map((n): readonly [number, string] => [n, String(n)]), ...(input?.In && !INPUTS.includes(input.In) ? [[input.In, String(input.In)] as const] : []), [0, 'Не знаю']]} onPick={n => onEdit(q => (input ? patchDev(q, input.id, { In: n || undefined }) : addDev(q, { kind: 'in', In: n || undefined })))} />
            <div className="pw-f" role="group" aria-label="Добавить автомат линии">
              <span className="lbl" aria-hidden="true">Добавить автомат линии</span>
              <div className="pw-keys">
                {QUICK.map(n => <button key={n} type="button" className="pw-key-b num" aria-label={'Добавить автомат C' + n} onClick={() => add(n)}>C{n}</button>)}
                <button type="button" className="pw-key-b" aria-label="Добавить автомат, номинал неизвестен" onClick={() => add(undefined)}>?</button>
              </div>
            </div>
            <div className="pw-row">
              <MenuButton className="btn sm" label="Добавить другой номинал" trigger={<>Другой номинал<IconDown className="dd-c" /></>} groups={[{ id: 'in', items: DEV_IN.filter(n => !QUICK.includes(n)).map(n => ({ id: String(n), label: 'C' + n, run: () => add(n) })) }]} />
              <MenuButton className="btn sm" label="Добавить УЗО или другой аппарат" trigger={<>УЗО и другое<IconDown className="dd-c" /></>} groups={[{ id: 'k', items: ADD.map(k => ({ id: k, label: KIND_NAME[k], run: () => { const next = addDev(p, { kind: k, ...(k === 'rcd' || k === 'rcbo' ? { ma: 30 } : {}) }); if (next !== p) { onEdit(() => next); onDev(next.devs[next.devs.length - 1].id); } } })) }]} />
            </div>
          </div>
        </section>
        <section className="box" aria-labelledby="pwBox">
          <div className="box-h"><h2 id="pwBox">Корпус</h2></div>
          <div className="pw-b">
            <Picks<string> label="Какой щиток" value={p.panel.type ?? ''} items={[['mod', 'С DIN-рейкой'], ['old', 'Старые автоматы'], ['fuse', 'Пробки'], ['', 'Не знаю']]} onPick={t => setPanel({ type: t === 'mod' || t === 'old' || t === 'fuse' ? t : undefined })} />
            {p.panel.type !== 'fuse' && p.panel.type !== 'old' && <Picks<number> label="Мест в корпусе" value={p.panel.box ?? 0} items={[...BOXES.map((n): readonly [number, string] => [n, String(n)]), ...(p.panel.box && !BOXES.includes(p.panel.box) ? [[p.panel.box, String(p.panel.box)] as const] : []), [0, 'Не знаю']]} onPick={n => setPanel({ box: n || undefined, sure: n ? 'yes' : 'no' })} />}
            <label className="pw-tick"><input type="checkbox" checked={!!p.panel.swap} onChange={e => setPanel({ swap: e.target.checked || undefined })} /><span>Заменить корпус щитка</span></label>
            <div className="pw-shots">
              {shots.map((s, i) => (urls[s.id] ? <a key={s.id} href={urls[s.id]} target="_blank" rel="noreferrer"><img src={urls[s.id]} alt={'Фото щитка ' + (i + 1)} /></a> : null))}
              <ShotButton className="btn" busy={busy} testId="pw-panel-shot" onFiles={onShot}><IconCamera />Фото щитка</ShotButton>
            </div>
          </div>
        </section>
        <Fold title="Ввод и сеть">
          <div className="pw-b flat">
            <Picks<number> label="Фазы" value={p.net.supply} items={[[1, 'Одна'], [3, 'Три']]} onPick={n => setNet({ supply: n === 3 ? 3 : 1 })} />
            <div className="pw-two">
              <NumField id="pwAlloc" label="Выделено" unit="кВт" max={100} value={p.net.alloc} hint="Из договора или техусловий" onSet={alloc => setNet({ alloc })} />
              <NumField id="pwNetZs" label="Петля на вводе" unit="Ом" max={10} value={p.net.zs} hint="Замер на вводном автомате" onSet={zs => setNet({ zs })} />
            </div>
            <Picks<Metal | ''> label="Кабель ввода" value={p.net.metal ?? ''} items={[['cu', 'Медь'], ['al', 'Алюминий'], ['', 'Не знаю']]} onPick={m => setNet({ metal: m || undefined, sure: m ? 'yes' : 'no' })} />
            {p.net.metal && <Picks<number> label="Сечение ввода, мм²" value={p.net.sec ?? 0} items={[...PART_SECS[p.net.metal].filter(s => s >= 2.5).map((s): readonly [number, string] => [s, fs(s)]), [0, 'Не знаю']]} onPick={s => setNet({ sec: s || undefined })} />}
            <Picks label="Новый кабель" value={p.net.method} items={[['wall', 'Скрыто в стене'], ['open', 'Открыто']]} onPick={method => setNet({ method })} />
            <Picks label="Стены" value={p.net.walls} items={WALLS.map(w => [w.id, w.name] as const)} onPick={walls => setNet({ walls })} />
          </div>
        </Fold>
      </div>
      <aside className={cx('pw-side', !rows.length && 'none')} aria-label="Проверка щитка">
        <section className="box">
          <div className="box-h"><h2>Проверка щитка</h2></div>
          <div className="pw-b">{rows.length ? <ul className="pw-rows">{rows.map(r => <CheckRow key={r.id} r={r} />)}</ul> : <p className="muted">Замечаний к вводу и щитку нет.</p>}</div>
        </section>
      </aside>
    </div>
  );
}
