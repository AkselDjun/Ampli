import '../styles/weakcard.css';
import { useState } from 'react';
import type { Project } from '../core/types';
import { UTP_MAX, WEAK_KEYS, WEAK_KINDS, weakCalc, weakSpec } from '../core/weak';
import type { WeakKind, WeakPt } from '../core/weak';
import { fmt, numIn, plural, pn } from '../core/format';
import { STATUS } from '../core/norms';
import type { Action } from '../store/reducer';
import { Err, Stepper, TabPanel, Tabs, errAttrs } from './common';
import { TEXT_MAX, asLabel, fieldErr } from '../core/limits';
import type { FieldErr } from '../core/limits';
import { toastBack } from './toast';
import { IconAlert, IconInfo, IconLan, IconPlus, IconTrash } from './Icons';
import { IconButton } from './kit';
import { keepFocus } from './keepFocus';
import { CardTile, SideCard } from './SideCard';

type WeakTab = 'pts' | 'spec' | 'tips';

const NB = '\u00a0';

const nErr = (v: unknown): FieldErr | null => {
  const e = fieldErr('wkN', v);
  return e && asLabel('Количество', e);
};
const lenErr = (v: unknown): FieldErr | null => {
  const e = fieldErr('wkLen', v);
  return e && asLabel('Длина', e);
};

export function WeakCard({ p, dispatch, onClose, back, backTo }: {
  p: Project;
  dispatch: (a: Action) => void;
  onClose: () => void;
  back?: () => void;
  backTo?: string;
}) {
  const [tab, setTab] = useState<WeakTab>('pts');
  const w = p.weak;
  const pts = w?.pts ?? [];
  const c = w && pts.length ? weakCalc(w) : null;
  const spec = c ? weakSpec(c) : [];
  const alarms = c ? c.notes.filter(n => n.k !== 'tip') : [];
  const tips = c ? c.notes.filter(n => n.k === 'tip') : [];
  const st = alarms.some(n => n.k === 'bad') ? 'bad' : alarms.length ? 'warn' : 'ok';
  const rooms = new Set(pts.map(x => x.room.trim().toLowerCase()).filter(Boolean)).size;
  const zones = Array.from(new Set([...p.lines.map(l => (l.zone ?? '').trim()), ...(p.floor ?? []).map(r => r.name.trim())].filter(Boolean)));
  const lastRoom = pts.length ? pts[pts.length - 1].room : '';
  const far = Math.max(0, ...pts.filter(x => x.kind === 'lan' || x.kind === 'cam').map(x => pn(x.len, 0)));
  const known = pts.filter(x => pn(x.len, 0) > 0).length;
  const setN = (x: WeakPt, value: string) => dispatch({ t: 'weakSet', id: x.id, field: 'n', value });
  const drop = (x: WeakPt, i: number) => {
    dispatch({ t: 'weakDel', id: x.id });
    toastBack('Точка удалена: ' + (x.room || WEAK_KINDS[x.kind].short), () => dispatch({ t: 'bringBack' }));
    keepFocus('#editor .wk-row:nth-last-child(' + Math.max(1, pts.length - 1 - i) + ') .a-del', '#editor .nc-add .chip');
  };
  return (
    <SideCard
      title="Слаботочка"
      icon={<IconLan />}
      sub={rooms ? rooms + ' ' + plural(rooms, ['помещение', 'помещения', 'помещений']) : 'Интернет, ТВ, камеры, домофон'}
      pill={c && <span className={'pill ' + st} role="status">{STATUS[st]}</span>}
      closeLabel="Закрыть слаботочку"
      onClose={onClose}
      back={back}
      backTo={backTo}
      className="wkc"
    >
      <div className="ed-top">
        {c ? (
          <div className="ed-res">
            <CardTile main label={plural(c.points, ['Точка', 'Точки', 'Точек'])} val={String(c.points)} />
            <CardTile main label="Кабель" val={c.meters ? fmt(c.meters, 0) : '—'} unit={c.meters ? 'м' : undefined} />
            <CardTile label="Дальняя линия UTP" val={far ? fmt(far, 0) : '—'} unit={far ? 'м' : undefined} bar={far / UTP_MAX} bad={far > UTP_MAX} sub={'предел ' + UTP_MAX + NB + 'м'} />
            <CardTile label="Коммутатор" val={c.sw ? String(c.sw) : 'нет'} unit={c.sw ? plural(c.sw, ['порт', 'порта', 'портов']) : undefined} bar={c.sw ? (c.ports + 1) / c.sw : 0} sub={c.sw ? 'занято ' + (c.ports + 1) + (c.poe ? ', с PoE' : '') : 'хватит роутера'} />
            <CardTile label="Делитель ТВ" val={c.split ? String(c.split) : 'нет'} unit={c.split ? plural(c.split, ['выход', 'выхода', 'выходов']) : undefined} sub={'розеток ТВ: ' + c.count.tv} />
            <CardTile label="Длина указана" val={String(known)} unit={'из ' + pts.length} bar={known / pts.length} calm sub={known < pts.length ? 'впишите остальные' : 'кабель посчитан'} />
          </div>
        ) : <p className="ed-empty">Добавьте точки, и здесь появятся метры кабеля, коммутатор и проверка длины линий.</p>}
        {alarms.length > 0 && <div className="ed-msg">{(['bad', 'warn'] as const).map(k => <ul key={k} className={'notes' + (k === 'bad' ? ' bad' : '')}>{alarms.filter(n => n.k === k).map(n => <li key={n.text}>{n.text}{n.ref && n.ref !== 'практика' && <small className="muted"> {n.ref}</small>}</li>)}</ul>)}</div>}
      </div>
      <Tabs scope="wk" label="Разделы слаботочки" cur={tab} onChange={x => setTab(x as WeakTab)} items={[{ id: 'pts', label: 'Точки', n: pts.length || undefined }, { id: 'spec', label: 'Материалы', n: spec.length || undefined }, { id: 'tips', label: 'Советы', n: tips.length || undefined }]} />
      <TabPanel scope="wk" id="pts" cur={tab}>
        <div className="ed-cq">
          <datalist id="wk-zones">{zones.map(z => <option key={z} value={z} />)}</datalist>
          {pts.length > 0 && <div className="app app-h wk-app" aria-hidden="true"><span>Помещение</span><span>Что подключаем</span><span>Штук</span><span>От щитка</span></div>}
          {pts.length > 0 && (
            <div className="wk-list" role="list" aria-label="Слаботочные точки">
              {pts.map((x, i) => (
                <div className="app wk-app wk-row" role="listitem" key={x.id}>
                  <input className="a-name" aria-label="Помещение" list="wk-zones" placeholder="Помещение" maxLength={TEXT_MAX.weakRoom} value={x.room} onChange={e => dispatch({ t: 'weakSet', id: x.id, field: 'room', value: e.target.value })} />
                  <select className="wk-k" aria-label="Что подключаем" value={x.kind} onChange={e => dispatch({ t: 'weakSet', id: x.id, field: 'kind', value: e.target.value as WeakKind })}>
                    {WEAK_KEYS.map(k => <option key={k} value={k}>{WEAK_KINDS[k].short}</option>)}
                  </select>
                  <div className="a-n" onBlur={() => { if (!(pn(x.n, 0) >= 1)) setN(x, '1'); }}>
                    <span className="lbl a-lbl" aria-hidden="true">Штук</span>
                    <Stepper label="Количество" value={x.n} d={1} min={1} max={99} step={1} onChange={v => setN(x, v)} onStep={d => setN(x, String(Math.max(1, Math.min(99, pn(x.n, 1) + d))))} err={nErr(x.n)} errId={'e-wn-' + x.id} />
                  </div>
                  <div className="a-br wk-l">
                    <span className="lbl a-lbl" aria-hidden="true">От щитка</span>
                    <span className="fld" data-sfx="м"><input aria-label="Длина от щитка, м" type="text" inputMode="decimal" {...errAttrs(lenErr(x.len), 'e-wl-' + x.id)} value={numIn(x.len)} onChange={e => dispatch({ t: 'weakSet', id: x.id, field: 'len', value: e.target.value })} /></span>
                  </div>
                  <IconButton className="a-del" label="Удалить точку" tip="Удалить точку" onClick={() => drop(x, i)}><IconTrash /></IconButton>
                  <Err e={nErr(x.n)} id={'e-wn-' + x.id} />
                  <Err e={lenErr(x.len)} id={'e-wl-' + x.id} />
                </div>
              ))}
            </div>
          )}
          <div className="nc-add" role="group" aria-label="Добавить точку">
            {WEAK_KEYS.map(k => <button key={k} type="button" className="chip" onClick={() => dispatch({ t: 'weakAdd', kind: k, room: lastRoom })}><IconPlus />{WEAK_KINDS[k].short}</button>)}
          </div>
        </div>
      </TabPanel>
      <TabPanel scope="wk" id="spec" cur={tab}>
        <label className="nc-r nc-ck">
          <span className="nc-l"><span className="nc-t">Оптический терминал провайдера</span><small>стоит в слаботочном щитке и питается от его розетки</small></span>
          <input type="checkbox" aria-label="Оптический терминал провайдера в слаботочном щитке" checked={w?.ont !== false} onChange={e => dispatch({ t: 'weakOnt', on: e.target.checked })} />
        </label>
        {spec.length > 0 ? (
          <>
            <ul className="nc-spec">
              {spec.map(i => <li key={i.name}><span>{i.name}</span><b>{i.qty}</b>{i.note && <small>{i.note}</small>}</li>)}
            </ul>
            <p className="ow-note">Эти позиции уже в спецификации и смете.</p>
          </>
        ) : <p className="ow-note">Список материалов появится после первой точки.</p>}
      </TabPanel>
      <TabPanel scope="wk" id="tips" cur={tab}>
        {tips.length > 0 ? (
          <ul className="ow-list">
            {[...alarms, ...tips].map(n => (
              <li key={n.text} className={'ow-f k-' + n.k}>
                {n.k === 'tip' ? <IconInfo className="ow-i" /> : <IconAlert className="ow-i" />}
                <div>
                  <p>{n.text}</p>
                  {n.ref && <small>{n.ref === 'практика' ? <span className="ow-pr">практика</span> : n.ref}</small>}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="ow-note">Советы по прокладке и оборудованию появятся после первой точки.</p>}
      </TabPanel>
    </SideCard>
  );
}
