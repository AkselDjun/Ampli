import '../styles/floorcard.css';
import { useState } from 'react';
import { docNo, lineNos } from '../core/boards';
import type { Project } from '../core/types';
import { FLOOR_SYS, FLOOR_USES, MAT_WPM, SYS_KEYS, THERMO_A, USE_KEYS, floorAppIn, floorCalc, floorSpec } from '../core/floor';
import type { FloorRoom, FloorUse } from '../core/floor';
import { fmt, fs, numIn, plural, pn } from '../core/format';
import { STATUS } from '../core/norms';
import type { Action } from '../store/reducer';
import { Err, TabPanel, Tabs, errAttrs } from './common';
import { fieldErr } from '../core/limits';
import { IconAlert, IconDone, IconHeat, IconPlus, IconTrash } from './Icons';
import { toastBack, toastOk } from './toast';
import { Button, IconButton } from './kit';
import { keepFocus } from './keepFocus';
import { CardTile, SideCard } from './SideCard';

type FloorTab = 'rooms' | 'spec' | 'tips';

const ADD: [FloorUse, string][] = [['bath', 'Ванная'], ['kitchen', 'Кухня'], ['room', 'Комната'], ['loggia', 'Лоджия']];

const inLine = (p: Project, r: FloorRoom) => {
  const name = floorAppIn(r);
  for (const l of p.lines) {
    const app = l.apps.find(a => a.name === name);
    if (app) return { l, w: pn(app.w, 0) * Math.max(1, pn(app.n, 1)) };
  }
  return null;
};

function Room({ r, p, dispatch, onDrop }: { r: FloorRoom; p: Project; dispatch: (a: Action) => void; onDrop: () => void }) {
  const res = floorCalc(r);
  const nos = lineNos(p.lines);
  const at = inLine(p, r);
  const lines = p.lines.map((l, i) => ({ l, no: nos[i] })).filter(x => !x.l.feed && (x.l.type === 'power' || x.l.id === at?.l.id));
  const [target, setTarget] = useState('');
  const to = target && (target === 'new' || lines.some(x => x.l.id === target)) ? target : at ? at.l.id : 'new';
  const same = !!at && at.l.id === to && Math.round(at.w) === Math.round(res.watts);
  const areaErr = fieldErr('area', r.area);
  const wpmErr = r.sys === 'mat' ? null : fieldErr('floorWpm', r.wpm);
  const alarms = res.ok ? res.notes.filter(n => n.k !== 'ok') : [];
  const set = (field: Exclude<keyof FloorRoom, 'id'>) => (value: string) => dispatch({ t: 'floorSet', id: r.id, field, value });
  const apply = () => {
    const x = lines.find(o => o.l.id === to);
    dispatch({ t: 'floorApply', id: r.id, line: to });
    toastOk((x ? 'Записано в ' + docNo(x.no) : 'Создана группа тёплого пола') + ': ' + fmt(res.watts, 0) + ' Вт');
  };
  return (
    <section className="fl-room" aria-label={'Тёплый пол: ' + r.name}>
      <div className="fl-h">
        <input className="fl-name" aria-label="Название помещения" placeholder="Помещение" maxLength={40} value={r.name} onChange={e => set('name')(e.target.value)} />
        <IconButton className="a-del" label={'Удалить помещение: ' + (r.name.trim() || 'без названия')} tip="Удалить помещение" onClick={onDrop}><IconTrash /></IconButton>
      </div>
      <div className="fl-grid">
        <label className="f">
          <span className="lbl">Помещение</span>
          <select value={r.use} onChange={e => set('use')(e.target.value)}>
            {USE_KEYS.map(k => <option key={k} value={k}>{FLOOR_USES[k].label}</option>)}
          </select>
        </label>
        <label className="f">
          <span className="lbl">Система</span>
          <select value={r.sys} onChange={e => set('sys')(e.target.value)}>
            {SYS_KEYS.map(k => <option key={k} value={k}>{FLOOR_SYS[k].label}</option>)}
          </select>
        </label>
        <label className="f">
          <span className="lbl">Свободная площадь</span>
          <span className="fld" data-sfx="м²"><input type="text" inputMode="decimal" aria-label="Свободная площадь, м²" placeholder="3,5" {...errAttrs(areaErr, 'e-fa-' + r.id)} value={numIn(r.area)} onChange={e => set('area')(e.target.value)} /></span>
          <Err e={areaErr} id={'e-fa-' + r.id} />
        </label>
        <label className="f">
          <span className="lbl">Мощность на м²</span>
          <span className="fld" data-sfx="Вт"><input type="text" inputMode="numeric" aria-label="Мощность, Вт/м²" {...errAttrs(wpmErr, 'e-fw-' + r.id)} value={r.sys === 'mat' ? String(MAT_WPM) : numIn(r.wpm)} disabled={r.sys === 'mat'} onChange={e => set('wpm')(e.target.value)} /></span>
          <Err e={wpmErr} id={'e-fw-' + r.id} />
        </label>
      </div>
      {res.ok ? (
        <div className="fl-res" aria-live="polite">
          <p className="fl-prod"><b>{res.product}</b> <span>{res.size}</span></p>
          <p className="fl-kv"><b>{fmt(res.watts, 0)} Вт</b>, {fmt(res.amps, 1)} А{r.sys === 'cable' ? ', шаг укладки ' + fmt(res.step, 1) + ' см' : ''}</p>
          {(['bad', 'warn'] as const).map(k => alarms.some(n => n.k === k) && <ul key={k} className={'notes' + (k === 'bad' ? ' bad' : '')}>{alarms.filter(n => n.k === k).map(n => <li key={n.text}>{n.text}{n.ref && n.ref !== 'практика' && <small className="muted"> {n.ref}</small>}</li>)}</ul>)}
          <div className="fl-apply">
            <label className="f">
              <span className="lbl">Записать в группу</span>
              <select value={to} onChange={e => setTarget(e.target.value)}>
                <option value="new">Новая группа тёплого пола</option>
                {lines.map(x => <option key={x.l.id} value={x.l.id}>{x.no} {x.l.name.trim() || 'Без названия'}</option>)}
              </select>
            </label>
            {same ? <span className="fl-same"><IconDone />Записано</span> : <Button variant="tonal" onClick={apply}>Записать</Button>}
          </div>
        </div>
      ) : (
        <p className="fl-wait">{res.notes.length ? res.notes[0].text : 'Введите свободную площадь пола без мебели, ванны и сантехники.'}</p>
      )}
    </section>
  );
}

export function FloorCard({ p, dispatch, onClose, back, backTo }: {
  p: Project;
  dispatch: (a: Action) => void;
  onClose: () => void;
  back?: () => void;
  backTo?: string;
}) {
  const [tab, setTab] = useState<FloorTab>('rooms');
  const rooms = p.floor ?? [];
  const all = rooms.map(r => ({ r, x: floorCalc(r), at: inLine(p, r) }));
  const ok = all.filter(o => o.x.ok);
  const watts = ok.reduce((s, o) => s + o.x.watts, 0);
  const area = ok.reduce((s, o) => s + o.x.area, 0);
  const top = ok.reduce((m, o) => Math.max(m, o.x.amps), 0);
  const saved = ok.filter(o => o.at && Math.round(o.at.w) === Math.round(o.x.watts)).length;
  const wide = ok.filter(o => o.x.contactor).length;
  const spec = floorSpec(rooms);
  const st = ok.some(o => o.x.notes.some(n => n.k === 'bad')) ? 'bad' : ok.some(o => o.x.notes.some(n => n.k === 'warn')) ? 'warn' : 'ok';
  const tips = [...new Map(ok.flatMap(o => o.x.notes.map(n => [n.text, { ...n }] as const))).values()].sort((a, b) => ['bad', 'warn', 'ok'].indexOf(a.k) - ['bad', 'warn', 'ok'].indexOf(b.k));
  const drop = (r: FloorRoom, i: number) => {
    dispatch({ t: 'floorDel', id: r.id });
    toastBack('Помещение удалено: ' + (r.name.trim() || 'без названия'), () => dispatch({ t: 'bringBack' }));
    keepFocus('#editor .fl-room:nth-last-child(' + Math.max(1, rooms.length - 1 - i) + ') .a-del', '#editor .fl-add .chip');
  };
  return (
    <SideCard
      title="Тёплый пол"
      icon={<IconHeat />}
      sub={rooms.length ? rooms.length + ' ' + plural(rooms.length, ['помещение', 'помещения', 'помещений']) : 'Мат, кабель или плёнка'}
      pill={ok.length > 0 && <span className={'pill ' + st} role="status">{STATUS[st]}</span>}
      closeLabel="Закрыть тёплый пол"
      onClose={onClose}
      back={back}
      backTo={backTo}
      className="flc"
    >
      <div className="ed-top">
        {ok.length > 0 ? (
          <div className="ed-res">
            <CardTile main label="Мощность" val={fmt(watts, 0)} unit="Вт" />
            <CardTile main label="Греющая площадь" val={fs(area)} unit="м²" />
            <CardTile label="Наибольший ток" val={fmt(top, 1)} unit="А" bar={top / THERMO_A} bad={top > THERMO_A && st === 'bad'} sub={'регулятор на ' + THERMO_A + '\u00a0А'} />
            <CardTile label="Регуляторы" val={String(ok.length)} unit="шт" sub={wide ? 'через контактор: ' + wide : 'по одному на помещение'} />
            <CardTile label="В группах щитка" val={String(saved)} unit={'из ' + ok.length} bar={saved / ok.length} calm sub={saved < ok.length ? 'запишите остальные' : 'мощность учтена'} />
            <CardTile label="Площадь указана" val={String(ok.length)} unit={'из ' + rooms.length} bar={ok.length / rooms.length} calm sub={ok.length < rooms.length ? 'впишите остальные' : 'изделия подобраны'} />
          </div>
        ) : <p className="ed-empty">{rooms.length ? 'Впишите свободную площадь, и здесь появятся мощность, ток и терморегуляторы.' : 'Добавьте помещение, и здесь появятся мощность, ток и терморегуляторы.'}</p>}
      </div>
      <Tabs scope="fl" label="Разделы тёплого пола" cur={tab} onChange={x => setTab(x as FloorTab)} items={[{ id: 'rooms', label: 'Помещения', n: rooms.length || undefined }, { id: 'spec', label: 'Материалы', n: spec.length || undefined }, { id: 'tips', label: 'Проверки', n: tips.length || undefined }]} />
      <TabPanel scope="fl" id="rooms" cur={tab}>
        <div className="ed-cq">
          {rooms.length > 0 && <div className="fl-list">{rooms.map((r, i) => <Room key={r.id} r={r} p={p} dispatch={dispatch} onDrop={() => drop(r, i)} />)}</div>}
          <div className="nc-add fl-add" role="group" aria-label="Добавить помещение">
            {ADD.map(([k, name]) => <button key={k} type="button" className="chip" onClick={() => dispatch({ t: 'floorAdd', use: k })}><IconPlus />{name}</button>)}
          </div>
        </div>
      </TabPanel>
      <TabPanel scope="fl" id="spec" cur={tab}>
        {spec.length > 0 ? (
          <>
            <ul className="nc-spec">
              {spec.map((i, n) => <li key={n}><span>{i.name}</span><b>{i.qty}</b>{i.note && <small>{i.note}</small>}</li>)}
            </ul>
            <p className="ow-note">Эти позиции уже в спецификации и смете.</p>
          </>
        ) : <p className="ow-note">Список материалов появится, когда у помещения будет площадь.</p>}
      </TabPanel>
      <TabPanel scope="fl" id="tips" cur={tab}>
        {tips.length > 0 ? (
          <ul className="ow-list">
            {tips.map(n => (
              <li key={n.text} className={'ow-f k-' + n.k}>
                {n.k === 'ok' ? <IconDone className="ow-i" /> : <IconAlert className="ow-i" />}
                <div>
                  <p>{n.text}</p>
                  {n.ref && <small>{n.ref === 'практика' ? <span className="ow-pr">практика</span> : n.ref}</small>}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="ow-note">Проверки по нормам появятся, когда у помещения будет площадь.</p>}
      </TabPanel>
    </SideCard>
  );
}
