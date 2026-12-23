import '../styles/linecards.css';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Board, Calc, Line, Phase, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { has } from '../core/calc';
import { boardLines, boardName, panelView } from '../core/boards';
import { netChecks, netState } from '../core/checks';
import { cfgErr, fieldErr, LEN_EMPTY, TEXT_MAX } from '../core/limits';
import { NB, fmt, fs, plural, pn, round2 } from '../core/format';
import { BOX_NAME, STATUS } from '../core/norms';
import { cableName } from '../core/protection';
import { Err, Seg, Stepper, TabPanel, Tabs } from './common';
import { IconChev, IconPanel, IconTrash } from './Icons';
import { IconButton } from './kit';
import { DevFields } from './DevFields';
import { Pop } from './Popover';
import { CardRow as Row, CardTile as Tile } from './SideCard';
import { toastOk } from './toast';

type Flag = 'vr' | 'spd' | 'away' | 'haveBox' | 'haveIn';

export function FeedCard({ l, p, a, open, dispatch, onOpen, onDelete }: {
  l: Line;
  p: Project;
  a: Calc;
  open: boolean;
  dispatch: (x: Action) => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [tab, setTab] = useState('feed');
  const b: Board = l.feed ?? {};
  const v = panelView(p, a, l.id);
  const q = v.a;
  const r = a.rows.find(x => x.l.id === l.id)?.r ?? null;
  const live = r && !r.empty ? r : null;
  const picked = live?.In ? live : null;
  const n = boardLines(p.lines, l.id).length;
  const three = Number(p.cfg.supply) === 3;
  const set = (field: keyof Omit<Board, 'uzoSet'>, value: string | boolean | null) => dispatch({ t: 'boardSet', id: l.id, field, value });
  const setLen = (x: number) => dispatch({ t: 'lineField', id: l.id, field: 'len', value: Math.max(0, Math.min(500, round2(x))) });
  const len = pn(l.len, 0);
  const lenErr = live && String(l.len).trim() === '' ? LEN_EMPTY : fieldErr('len', live || len > 0 ? l.len : '');
  const ko = b.ko ?? 1;
  const koErr = cfgErr('ko', ko);
  const st = live ? (live.status === 'bad' || netState(q) === 'bad' ? 'bad' : live.status === 'warn' || netState(q) === 'warn' ? 'warn' : 'ok') : null;
  const bad = [...(live?.status === 'bad' ? live.notes : []), ...(live ? netChecks(q).filter(x => x.k === 'bad').map(x => x.t) : [])];
  const warn = [...(live?.status !== 'bad' ? live?.notes ?? [] : []), ...(live?.tips ?? []), ...(live ? netChecks(q).filter(x => x.k === 'warn').map(x => x.t) : [])];
  const load = q.inIn ? q.Itot / q.inIn : 0;
  const check = (field: Flag, label: string, note: string) => (
    <label className="nc-r nc-ck">
      <span className="nc-l"><span className="nc-t">{label}</span><small>{note}</small></span>
      <input type="checkbox" name={field} checked={!!b[field]} onChange={e => set(field, e.target.checked)} />
    </label>
  );
  const have = (key: 'dev' | 'cab', label: string, note: ReactNode) => (
    <label className="nc-r nc-ck">
      <span className="nc-l"><span className="nc-t">{label}</span><small>{note}</small></span>
      <input type="checkbox" checked={has(l, key)} onChange={e => dispatch({ t: 'lineHave', id: l.id, key, on: e.target.checked })} />
    </label>
  );
  const prot = b.prot ?? (a.c.rcdMode ? 'rcd' : 'rcbo');
  return (
    <section className="col col-edit" id="editor" tabIndex={-1} aria-label="Питание подщитка">
      <div className="box ed nc fc">
        <h2 className="vh">Подщиток {boardName(l)}</h2>
        <div className="ed-head">
          <span className="no nc-no" aria-hidden="true"><IconPanel /></span>
          <div className="ed-tw">
            <input className="ed-name" aria-label="Название подщитка" maxLength={TEXT_MAX.line} value={l.name} onChange={e => dispatch({ t: 'lineField', id: l.id, field: 'name', value: e.target.value })} />
            <p className="ed-sub">
              <span>{['Подщиток', n + NB + plural(n, ['группа', 'группы', 'групп']), len > 0 ? (l.lenTyp ? '≈' : '') + fs(len) + NB + 'м от главного' : ''].filter(Boolean).join(', ')}</span>
              {st && <span className={'pill ' + st}>{STATUS[st]}</span>}
            </p>
          </div>
          <div className="ed-acts">
            <IconButton className="ed-del" label="Удалить подщиток" tip="Удалить подщиток" onClick={() => onDelete(l.id)}><IconTrash /></IconButton>
          </div>
        </div>
        <div className="ed-top">
          {live ? (
            <div className="ed-res">
              <Tile main label="Автомат питания" val={live.In ? live.curve + live.In : '—'} bad={!live.In} sub={live.In ? 'в главном щитке' : 'подбор невозможен'} />
              <Tile main label="Кабель питания" val={live.S ? fs(live.S) : '—'} unit={live.S ? 'мм²' : undefined} sub={live.S ? cableName(live) : undefined} />
              <Tile label="Мощность" val={fmt(q.P / 1000, 1)} unit="кВт" sub={'установлено ' + fmt(q.sumInst / 1000, 1) + NB + 'кВт'} />
              <Tile label={q.c.supply === 3 ? 'Макс. фаза' : 'Ток'} val={fmt(q.Itot, 1)} unit="А" bar={load} sub={q.inIn ? 'вводной подщитка C' + q.inIn : undefined} />
              <Tile label="Потеря до подщитка" val={fmt(live.drop, 1)} unit="%" bar={live.limit > 0 ? live.drop / live.limit : 0} bad={live.drop > live.limit} sub={'предел ' + fs(round2(live.limit)) + NB + '%'} />
              <Tile label="Петля у подщитка" val={fmt(q.c.zs, 2)} unit="Ом" sub={q.c.zs > 0 ? 'ток КЗ ' + fmt(230 / q.c.zs, 0) + NB + 'А' : undefined} />
            </div>
          ) : <p className="ed-empty">Добавьте в подщиток группы с приборами, и здесь появятся автомат и кабель питания.</p>}
          {bad.length + warn.length > 0 && (
            <div className="ed-msg">
              {bad.length > 0 && <ul className="notes bad">{bad.map(t => <li key={t}>{t}</li>)}</ul>}
              {warn.length > 0 && <ul className="notes">{warn.map(t => <li key={t}>{t}</li>)}</ul>}
            </div>
          )}
          <button className="nc-r nc-go" type="button" onClick={() => onOpen(open ? '' : l.id)}>
            <IconPanel />
            <span className="nc-l"><span className="nc-t">{open ? 'Группы главного щитка' : 'Группы подщитка'}</span><small>{open ? 'вернуться к списку главного щитка' : n ? n + NB + plural(n, ['группа', 'группы', 'групп']) + ', корпус на ' + q.size + NB + 'мод.' : 'пока нет, добавьте первую'}</small></span>
            <IconChev />
          </button>
        </div>
        <Tabs scope="fc" label="Разделы подщитка" cur={tab} onChange={setTab} items={[{ id: 'feed', label: 'Питание' }, { id: 'panel', label: 'Щиток' }]} />
        <TabPanel scope="fc" id="feed" cur={tab}>
          <Row label="Длина кабеля" tipLabel="О длине кабеля питания" tip="От главного щитка до подщитка. По ней считаются потеря напряжения и петля фаза-нуль для всех групп подщитка." note={lenErr ? <Err e={lenErr} id={'e-fl-' + l.id} /> : l.lenTyp ? <small>типовая, не измерена. <button type="button" className="link" onClick={() => { dispatch({ t: 'lineLenOk', id: l.id }); toastOk('Длина подтверждена'); }}>Подтвердить {fs(len)}{NB}м</button></small> : <small>м, от главного щитка</small>}>
            <Stepper label="Длина кабеля до подщитка, м" value={l.len} d={1} min={0} max={500} step="any" less="Короче" more="Длиннее" err={lenErr} errId={'e-fl-' + l.id} onChange={x => dispatch({ t: 'lineField', id: l.id, field: 'len', value: x })} onStep={d => setLen(len + d)} />
          </Row>
          {three && (
            <Row label="Фазы" note={<small>{l.phase === '3' ? '400 В, кабель на пять жил' : '230 В, кабель на три жилы'}</small>}>
              <Seg<Phase> name={'fp-' + l.id} label="Фазы питания подщитка" value={l.phase} items={[['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3'], ['3', '3Ф']]} onChange={x => dispatch({ t: 'linePhase', id: l.id, phase: x })} />
            </Row>
          )}
          {check('away', 'Отдельная постройка', 'баня, гараж или хозблок: покажем совет о заземлении и УЗИП')}
          {picked && (
            <Row label="Автомат питания" note={<small>{Object.keys(l.dev ?? {}).length ? 'задан вами' : 'не меньше вводного подщитка'}</small>}>
              <Pop label="Изменить: автомат питания" className="btn sm fc-b" face="Изменить"><DevFields only="dev" l={l} r={picked} a={a} dispatch={dispatch} /></Pop>
            </Row>
          )}
          {have('dev', 'Автомат питания уже стоит', 'не войдёт в спецификацию и смету')}
          {have('cab', 'Кабель питания уже проложен', 'не войдёт в спецификацию и смету')}
        </TabPanel>
        <TabPanel scope="fc" id="panel" cur={tab}>
          <Row label="Коэффициент Ко" tipLabel="О коэффициенте подщитка" tip="Какая часть приборов подщитка работает одновременно. Влияет на его вводной автомат, автомат и кабель питания. К общей мощности дома затем применяется Ко из «Параметров сети»." note={koErr ? <Err e={koErr} id={'e-fk-' + l.id} /> : <small>1, если всё включается сразу</small>}>
            <Stepper label="Коэффициент одновременности подщитка" value={ko} d={0.05} min={0.3} max={1} step={0.05} err={koErr} errId={'e-fk-' + l.id} onChange={x => set('ko', x)} onStep={d => set('ko', String(Math.min(1, Math.max(0.3, round2(pn(ko, 1) + d)))))} />
          </Row>
          <Row label="Защита групп" note={<small>{prot === 'rcd' ? 'одно УЗО на помещение' : 'свой на каждую группу'}</small>}>
            <Seg name={'fr-' + l.id} label="Защита групп подщитка" value={prot} items={[['rcd', 'УЗО'], ['rcbo', 'Дифавтомат']]} onChange={x => set('prot', x)} />
          </Row>
          {check('vr', 'Реле контроля напряжения', 'отдельное реле в подщитке')}
          {check('spd', 'УЗИП тип 2', 'от импульсных перенапряжений, полезен в отдельной постройке')}
          <Row label="Распределительные коробки">
            <select aria-label="Распределительные коробки подщитка" value={b.box ?? ''} onChange={e => set('box', e.target.value || null)}>
              <option value="">Как в проекте</option>
              {(['brick', 'gkl', 'surface'] as const).map(k => <option key={k} value={k}>{BOX_NAME[k]}</option>)}
            </select>
          </Row>
          {check('haveBox', 'Корпус подщитка уже стоит', 'не войдёт в спецификацию и смету')}
          {check('haveIn', 'Вводной подщитка уже стоит', 'не войдёт в спецификацию и смету')}
        </TabPanel>
      </div>
    </section>
  );
}
