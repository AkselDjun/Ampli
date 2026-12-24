import type { ReactNode } from 'react';
import { MAIN_PANEL, boardName, boardOf, hasBoards } from '../core/boards';
import type { Calc, Device, Line, LineProt, LineResult, LineType, Phase, Status } from '../core/types';
import type { Action } from '../store/reducer';
import type { Reserve } from '../core/reserve';
import type { FieldErr } from '../core/limits';
import { NB, fmt, fs, plural, pn, round2 } from '../core/format';
import { TYPES, TYPE_KEYS } from '../core/norms';
import { autoIcu } from '../core/devset';
import { cableAmps } from '../core/why';
import { has } from '../core/calc';
import { reserveLenText } from '../core/reserve';
import { DevFace } from './DevFace';
import { DevFields } from './DevFields';
import { ChoiceField, FieldLabel } from './fields';
import { Err, Stepper } from './common';
import { Pop } from './Popover';
import { IconDown } from './Icons';
import { toastOk } from './toast';
import '../styles/linecards.css';

export function MsgLine({ list, tone, empty, children }: { list: string[]; tone: Status; empty: boolean; children: (close: () => void) => ReactNode }) {
  if (!list.length) return empty ? null : <div className="lmsg none" aria-hidden="true" />;
  return (
    <Pop label="Замечания и советы" plain className={'lmsg ' + tone} face={<><b><span className="vh">Замечания и советы: </span>{list.length}</b><span className="lmsg-t">{list[0]}</span><IconDown /></>}>
      {children}
    </Pop>
  );
}

const CableArt = () => (
  <svg viewBox="0 0 64 46" className="ca">
    <path d="M0 23H30" className="ca-j" />
    <path d="M28 23C38 23 38 9 48 9H56" className="ca-w l" />
    <path d="M28 23H56" className="ca-w n" />
    <path d="M28 23C38 23 38 37 48 37H56" className="ca-w pe" />
    <path d="M28 23C38 23 38 37 48 37H56" className="ca-w pe2" />
    <path d="M56 9H63M56 23H63M56 37H63" className="ca-c" />
  </svg>
);

const face = (kind: Device['kind'], label: string, mod: number): Device => ({ kind, mod, label, sub: '', title: '', st: 'ok' });

function Card({ art, name, val, tags, facts, children }: { art: ReactNode; name: string; val: string; tags: (string | false)[]; facts: [string, string][]; children: ReactNode }) {
  const tag = tags.filter(Boolean).join(', ');
  return (
    <section className="lk" aria-label={name}>
      <div className="lk-a mini" aria-hidden="true">{art}</div>
      <div className="lk-h">
        <h3>{name}</h3>
        <b>{val}</b>
        {tag && <span className="basis user">{tag[0].toUpperCase() + tag.slice(1)}</span>}
      </div>
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <Pop label={'Изменить: ' + name} className="btn sm lk-b" face="Изменить">{children}</Pop>
    </section>
  );
}

function Have({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="lk-have">
      <input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function LineCards({ l, r, a, uzoLine, reserve, lenErr, zones, cond, boards = [], onFloorPlan, dispatch }: {
  onFloorPlan?: () => void;
  boards?: Line[];
  l: Line;
  r: LineResult | null;
  a: Calc;
  uzoLine: boolean;
  reserve: Reserve | null;
  lenErr: FieldErr | null;
  zones: string[];
  cond: ReactNode;
  dispatch: (x: Action) => void;
}) {
  const q = r && !r.empty && r.In && r.S ? r : null;
  const picked = r && !r.empty && r.In ? r : null;
  const u = q && q.uzo !== null ? a.uzos[q.uzo] : null;
  const us = u ? a.c.uzoSet?.[u.zone] : undefined;
  const iz = q ? cableAmps(q, a.c) : null;
  const three = a.c.supply === 3;
  const phases: [Phase, string][] = [['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3']];
  if (l.type === 'power') phases.push(['3', '3 фазы']);
  const setLen = (v: number) => dispatch({ t: 'lineField', id: l.id, field: 'len', value: Math.max(0, Math.min(500, round2(v))) });
  const errId = 'e-len-' + l.id;
  const dev = q ? q.curve + q.In : '—';
  const branches = !!q && q.len > pn(l.len, 0);
  const typical = !!l.lenTyp && !lenErr;
  const byPlan = lenErr ? undefined : l.byPlan;
  return (
    <div className="ed-cq">
      <div className="lks">
        <div className={'lks-top ed-core' + (three ? ' four' : '')}>
          <ChoiceField<LineType> className="blk" name={'t-' + l.id} label="Тип" value={l.type} items={TYPE_KEYS.map(k => [k, TYPES[k].short])} onChange={v => dispatch({ t: 'lineType', id: l.id, type: v })} />
          <div className="f">
            <FieldLabel label="Помещение" tip={uzoLine ? 'Группы одного помещения ставятся под одно УЗО. Название печатается на щитке, бирках и в паспорте.' : 'Подпись группы на щитке, бирках и в паспорте.'} tipLabel="Зачем указывать помещение" />
            <input className="ed-zone" list={'zones-' + l.id} aria-label={uzoLine ? 'Помещение для УЗО' : 'Помещение группы'} placeholder="Например, кухня" maxLength={60} value={l.zone ?? ''} onChange={e => dispatch({ t: 'lineField', id: l.id, field: 'zone', value: e.target.value })} />
            <datalist id={'zones-' + l.id}>
              {zones.map(z => <option key={z} value={z} />)}
            </datalist>
          </div>
          <div className="f len-f">
            <FieldLabel label="Длина до распредкоробки, м" tip="Если распредкоробки нет, укажите всю длину линии от щитка." tipLabel="Что указать в длине" />
            <Stepper label="Длина до распредкоробки, м" value={l.len} d={1} min={0} max={500} step="any" less="Короче" more="Длиннее" err={lenErr} errId={errId} onChange={v => dispatch({ t: 'lineField', id: l.id, field: 'len', value: v })} onStep={d => setLen(pn(l.len, 0) + d)} />
          </div>
          {three && <ChoiceField<Phase> className="ph-f" name={'p-' + l.id} label="Фаза" value={l.phase} items={phases} onChange={v => dispatch({ t: 'linePhase', id: l.id, phase: v })} />}
        </div>
        <div className="lks-w">
          <Err e={lenErr} id={errId} />
          {typical && (
            <div className="len-typ" role="group" aria-label="Типовая длина">
              <span>Длина типовая, не измерена.</span>
              <button type="button" className="link" onClick={() => { dispatch({ t: 'lineLenOk', id: l.id }); toastOk('Длина подтверждена'); }}>Подтвердить {fs(pn(l.len, 0))}{NB}м</button>
              {onFloorPlan && <button type="button" className="link" onClick={onFloorPlan}>Посчитать по плану</button>}
            </div>
          )}
          {byPlan && (
            <div className="len-typ">
              <span>Длина с плана, кабеля с отводами {fmt(pn(l.len, 0) + byPlan.br.reduce((s, m) => s + m, 0), 1)}{NB}м.</span>
              {onFloorPlan && <button type="button" className="link" onClick={onFloorPlan}>Открыть план</button>}
            </div>
          )}
          {!lenErr && !typical && !byPlan && <p className="len-note">{(r && reserve && reserveLenText(r, reserve)) || 'Длина считается от щитка до распредкоробки.'}</p>}
        </div>
        <div className="lks-g">
          <Card
            art={<DevFace d={face('mcb', dev, 1)} sub="" dead={!q} mini />}
            name="Автомат"
            val={dev}
            tags={[Object.keys(l.dev ?? {}).length > 0 && 'задано вами', has(l, 'dev') && 'уже стоит', l.prio === 'p' && 'приоритетная', l.prio === 's' && 'отключается']}
            facts={[['Полюса', q ? q.poles : '—'], ['КЗ на линии', q && q.ik > 0 ? fmt(q.ik, 0) + NB + 'А' : '—'], ['Отключит от', q ? fmt(q.ikNeed, 0) + NB + 'А' : '—'], ['Держит КЗ до', fs(l.dev?.icu ?? autoIcu(a.c.zs)) + NB + 'кА']]}
          >
            {picked ? (
              <>
                <DevFields only="dev" l={l} r={picked} a={a} dispatch={dispatch} />
                <Have on={has(l, 'dev')} onChange={on => dispatch({ t: 'lineHave', id: l.id, key: 'dev', on })}>{picked.rcbo ? 'Дифавтомат' : 'Автомат'} уже стоит, в смету не входит</Have>
              </>
            ) : <p className="muted">Автомат подберётся, когда добавите приборы.</p>}
            {hasBoards(boards) && (
              <label className="f">
                <span className="lbl">Стоит в щитке</span>
                <select value={boardOf(boards, l.id)} onChange={e => { dispatch({ t: 'lineBoard', id: l.id, board: e.target.value }); toastOk('Группа перенесена: ' + (boards.find(x => x.id === e.target.value)?.name || MAIN_PANEL)); }}>
                  <option value="">{MAIN_PANEL}</option>
                  {boards.filter(x => x.feed).map(x => <option key={x.id} value={x.id}>{boardName(x)}</option>)}
                </select>
              </label>
            )}
            {l.type === 'power' && (
              <ChoiceField<string> className="blk" name={'pr-' + l.id} label="Реле приоритета нагрузки" value={l.prio ?? ''} items={[['', 'Нет'], ['p', 'Приоритетная'], ['s', 'Отключается']]} onChange={v => dispatch({ t: 'prio', set: { [l.id]: v === 'p' || v === 's' ? v : '' } })} />
            )}
          </Card>
          <Card
            art={<DevFace d={face(uzoLine ? 'uzo' : 'rcd', u ? u.In + 'А' : dev, 2)} sub="" dead={!q} ty={q?.rcdT} mini />}
            name="Защита от утечки"
            val={q ? q.ma + NB + 'мА' : '—'}
            tags={[!!us && Object.keys(us).length > 0 && 'задано вами']}
            facts={[
              ['Аппарат', uzoLine ? 'УЗО' + (u ? ' ' + u.In + NB + 'А, ' + u.rt : '') : 'Дифавтомат' + (q ? ', ' + q.rcdT : '')],
              ['Условия', l.out ? 'на улице' : l.wet ? 'особо опасные' : 'обычные'],
              ['Под ним', u ? u.groups.length + NB + plural(u.groups.length, ['группа', 'группы', 'групп']) : uzoLine ? '—' : 'эта группа'],
              ['Ток нагрузки', u ? fmt(u.load, 1) + NB + 'А' : q ? fmt(q.I, 1) + NB + 'А' : '—']
            ]}
          >
            <ChoiceField<LineProt> className="blk" name={'pt-' + l.id} label="Защита от утечки" value={uzoLine ? 'rcd' : 'rcbo'} items={[['rcd', 'УЗО помещения'], ['rcbo', 'Дифавтомат']]} onChange={v => dispatch({ t: 'lineProt', id: l.id, prot: v })} tipLabel="О защите группы" tip={'В проекте по умолчанию ' + (a.c.rcdMode ? 'УЗО на помещение' : 'дифавтомат на группу') + '. Группе можно поставить другую защиту: например, остальные группы под УЗО помещения, а стиральная машина или котёл на своём дифавтомате.'} />
            {cond}
            {u && picked && <DevFields only="uzo" l={l} r={picked} a={a} dispatch={dispatch} />}
          </Card>
          <Card
            art={<CableArt />}
            name="Кабель"
            val={q ? (q.three ? 5 : 3) + '×' + fs(q.S as number) : '—'}
            tags={[has(l, 'cab') && 'уже проложен']}
            facts={[['Марка', q?.cab || 'ВВГнг(А)-LS'], ['Держит', iz ? fs(Math.floor(iz * 10) / 10) + NB + 'А' : '—'], ['Купить', !q ? '—' : has(l, 'cab') ? 'не нужно' : fmt(q.cable, 0) + NB + 'м'], ['Хватит до', reserve ? fmt(reserve.len, 0) + NB + 'м' : '—']]}
          >
            {picked && <Have on={has(l, 'cab')} onChange={on => dispatch({ t: 'lineHave', id: l.id, key: 'cab', on })}>Кабель уже проложен, в смету не входит</Have>}
            {branches && <p className="muted">{'До дальней точки ' + fmt(q.len, 0) + ' м, кабеля всего ' + fmt(q.cable, 0) + ' м.'}</p>}
            <p className="muted">Марка задаётся в «Параметрах сети» для всех групп, сечение подбирает расчёт.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
