import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Action } from '../store/reducer';
import type { Calc, Device, Line, LineResult, LineType } from '../core/types';
import { autoIcu } from '../core/devset';
import { cableAmps } from '../core/why';
import { NB, fmt, fs, plural, pn } from '../core/format';
import { TYPES } from '../core/norms';
import { cableName } from '../core/protection';
import { DevFace } from './DevFace';
import { IconDown } from './Icons';
import { Seg } from './common';
import { usePopLayer } from './menu';
import '../styles/devface.css';
import './linelayout.css';

export type Variant = 'table' | 'cards' | 'nav';
export const VariantCtx = createContext<Variant>('table');
type Key = 'type' | 'len' | 'phase' | 'room' | 'cond' | 'prot' | 'dev' | 'uzo' | 'prio' | 'haveDev' | 'haveCab';
type Props = { l: Line; r: LineResult | null; a: Calc; uzoLine: boolean; reserve: string; dispatch: (x: Action) => void; parts: Record<Key, ReactNode> };

function Pop({ label, className, face, children }: { label: string; className?: string; face: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  usePopLayer(open, btn, box);
  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    box.current?.querySelectorAll('details').forEach(d => { d.open = true; });
    const away = (e: Event) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <>
      <button type="button" ref={btn} className={className} aria-haspopup="dialog" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>{face}</button>
      {open && (
        <div ref={box} popover="manual" className="lpop" role="dialog" aria-label={label} tabIndex={-1} onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } }}>
          {children}
        </div>
      )}
    </>
  );
}

export function MsgLine({ r, uzo, children }: { r: LineResult; uzo: string[]; children: ReactNode }) {
  const all = r.empty ? [] : [...r.notes, ...r.tips, ...uzo];
  const tone = r.empty ? 'ok' : r.status;
  if (!all.length) return <p className="lmsg ok"><span>{r.empty ? 'Расчёт появится, когда добавите приборы' : 'Замечаний нет'}</span></p>;
  return <Pop label={'Замечания и советы: ' + all.length} className={'lmsg ' + tone} face={<><b>{all.length}</b><span>{all[0]}</span><IconDown /></>}>{children}</Pop>;
}

function useFacts({ l, r, a, uzoLine, reserve }: Props) {
  const ok = !!r && !r.empty && !!r.In && !!r.S;
  const u = ok && r.uzo !== null ? a.uzos[r.uzo] : null;
  const n = u ? u.groups.length : 0;
  const us = u ? a.c.uzoSet?.[u.zone] : undefined;
  const iz = ok ? cableAmps(r, a.c) : null;
  const icu = l.dev?.icu ?? autoIcu(a.c.zs);
  const kz = a.c.zs > 0 ? fmt(230 / a.c.zs / 1000, 1) + NB + 'кА' : '';
  const nGr = n + NB + plural(n, ['группа', 'группы', 'групп']);
  return {
    ok, u, own: Object.keys(l.dev ?? {}).length > 0, ownU: !!us && Object.keys(us).length > 0,
    dev: ok ? r.curve + r.In : '—', poles: ok ? r.poles : '—', icu: fs(icu) + NB + 'кА', kz,
    from: ok ? fmt(r.ikNeed, 0) + NB + 'А' : '—', ik: ok ? fmt(r.ik, 0) + NB + 'А' : '—',
    cab: ok ? cableName(r) : '—', cabLen: ok ? fmt(r.cable, 0) + NB + 'м' : '—', iz: iz ? fs(Math.floor(iz * 10) / 10) + NB + 'А' : '—',
    ma: ok ? r.ma + NB + 'мА' : '—', rt: ok ? (u ? u.rt : r.rcdT) : '—',
    uIn: u ? u.In + NB + 'А' : '—', uLoad: u ? fmt(u.load, 1) + NB + 'А' : '—', nGr,
    max: /до (\d+) м/.exec(reserve)?.[1] ?? '',
    uzoLine
  };
}

const Own = ({ on }: { on: boolean }) => (on ? <span className="basis user">Задано вами</span> : null);
const face = (kind: Device['kind'], label: string, mod: number): Device => ({ kind, mod, label, sub: '', title: '', st: 'ok' });

const CabArt = () => (
  <svg viewBox="0 0 64 46" aria-hidden="true" className="cab-art">
    <path d="M0 23H30" className="ca-j" /><path d="M28 23C38 23 38 9 48 9H56" className="ca-w l" /><path d="M28 23H56" className="ca-w n" /><path d="M28 23C38 23 38 37 48 37H56" className="ca-w pe" /><path d="M28 23C38 23 38 37 48 37H56" className="ca-w pe2" />
    <path d="M56 9H63M56 23H63M56 37H63" className="ca-c" />
  </svg>
);

const TypeSeg = ({ l, dispatch }: Pick<Props, 'l' | 'dispatch'>) => (
  <Seg<LineType> name={'lt-' + l.id} label="Тип группы" value={l.type} items={(Object.keys(TYPES) as LineType[]).map(k => [k, TYPES[k].short])} onChange={v => dispatch({ t: 'lineType', id: l.id, type: v })} />
);
const Room = ({ l, dispatch }: Pick<Props, 'l' | 'dispatch'>) => (
  <input aria-label="Помещение группы" placeholder="Например, кухня" maxLength={60} value={l.zone ?? ''} onChange={e => dispatch({ t: 'lineField', id: l.id, field: 'zone', value: e.target.value })} />
);
const Len = ({ l, dispatch }: Pick<Props, 'l' | 'dispatch'>) => {
  const set = (v: number) => dispatch({ t: 'lineField', id: l.id, field: 'len', value: Math.max(0, Math.min(500, v)) });
  return (
    <div className="step">
      <button type="button" aria-label="Короче" onClick={() => set(pn(l.len, 0) - 1)}>−</button>
      <input aria-label="Длина до распредкоробки, м" type="text" inputMode="decimal" value={String(l.len)} onChange={e => dispatch({ t: 'lineField', id: l.id, field: 'len', value: e.target.value })} />
      <button type="button" aria-label="Длиннее" onClick={() => set(pn(l.len, 0) + 1)}>+</button>
    </div>
  );
};
const Cond = ({ l, a, dispatch }: Pick<Props, 'l' | 'a' | 'dispatch'>) => (
  <select aria-label="Условия" value={l.out ? 'out' : l.wet ? 'wet' : 'dry'} onChange={e => dispatch({ t: 'lineWet', id: l.id, wet: e.target.value === 'wet', ...(a.c.house ? { out: e.target.value === 'out' } : {}) })}>
    <option value="dry">Обычные</option><option value="wet">Особо опасные</option>{a.c.house && <option value="out">На улице</option>}
  </select>
);
const LenWhy = ({ l, dispatch, reserve }: Pick<Props, 'l' | 'dispatch' | 'reserve'>) => l.lenTyp
  ? <>Типовая, не измерена. <button type="button" className="link" onClick={() => dispatch({ t: 'lineLenOk', id: l.id })}>Подтвердить</button></>
  : <>{reserve || 'От щитка до распредкоробки'}</>;

function Table(p: Props) {
  const { parts: x, l, r } = p;
  const f = useFacts(p);
  const row = (name: string, ctl: ReactNode, why: ReactNode) => (
    <div className="lt-r" role="row">
      <span className="lt-n" role="rowheader">{name}</span><div className="lt-c" role="cell">{ctl}</div><p className="lt-w" role="cell">{why}</p>
    </div>
  );
  const btn = (label: string, v: ReactNode, body: ReactNode) => f.ok ? <Pop label={label} className="lt-b" face={<><span>{v}</span><IconDown /></>}>{body}</Pop> : <span className="muted">—</span>;
  return (
    <div className="lt" role="table" aria-label="Линия и аппарат">
      {row('Тип', <TypeSeg {...p} />, 'Потеря напряжения не больше ' + (r ? fs(r.limit) : '5') + NB + '%')}
      {row('Помещение', <Room {...p} />, f.u ? 'Под общим УЗО здесь ' + f.nGr : 'Печатается на щитке и в паспорте')}
      {row('Длина, м', <Len {...p} />, <LenWhy {...p} />)}
      {row('Условия', <Cond {...p} />, f.ok ? 'Отключит при утечке не больше ' + f.ma : 'Влияют на защиту от утечки')}
      {row('Автомат', btn('Настроить автомат', <><b>{f.dev}</b> {f.poles}, {f.icu}</>, <>{x.dev}{x.haveDev}</>), f.ok ? 'При КЗ сразу отключит от ' + f.from + ', на линии ' + f.ik : 'Подберётся по приборам')}
      {row('Защита от утечки', btn('Настроить защиту от утечки', f.u ? <><b>УЗО {f.uIn}</b> {f.ma}, {f.rt}</> : <><b>Дифавтомат</b> {f.ma}, {f.rt}</>, <>{x.prot}{x.uzo}</>), f.u ? 'Ток всех групп под УЗО ' + f.uLoad : 'Утечка отключит только эту группу')}
      {row('Кабель', btn('Кабель группы', <b>{f.cab}</b>, <>{x.haveCab}<p className="muted">Марка кабеля задаётся в «Параметрах сети», сечение подбирает расчёт.</p></>), f.ok ? 'Купить ' + f.cabLen + ', держит ' + f.iz : 'Подберётся по автомату')}
      {row('Реле приоритета', l.type === 'power' ? btn('Реле приоритета', l.prio === 'p' ? 'Приоритетная' : l.prio === 's' ? 'Отключается' : 'Нет', x.prio) : <span className="lt-off">Нет</span>, l.type === 'power' ? 'Не даёт двум мощным группам работать вместе' : 'Доступно силовым группам')}
    </div>
  );
}

function Cards(p: Props) {
  const { parts: x, l, r } = p;
  const f = useFacts(p);
  const card = (art: ReactNode, name: string, val: string, own: boolean, facts: [string, string][], body: ReactNode) => (
    <section className="lk" aria-label={name}>
      <div className="lk-a" aria-hidden="true">{art}</div>
      <div className="lk-h"><h3>{name}</h3><b>{val}</b><Own on={own} /></div>
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <Pop label={'Изменить: ' + name} className="btn sm lk-b" face="Изменить">{body}</Pop>
    </section>
  );
  return (
    <div className="lks">
      <div className="lks-top">
        <div className="lf"><span>Тип</span><TypeSeg {...p} /></div>
        <div className="lf"><span>Помещение</span><Room {...p} /></div>
        <div className="lf"><span>Длина до коробки, м</span><Len {...p} /></div>
      </div>
      <p className="lks-w"><LenWhy {...p} /></p>
      <div className="lks-g">
        {card(<DevFace d={face('mcb', f.dev, 1)} sub="" dead={!f.ok} mini />, 'Автомат', f.dev, f.own, [['Полюса', f.poles], ['КЗ на линии', f.ik], ['Отключит от', f.from], ['Держит КЗ до', f.icu]], <>{x.dev}{x.haveDev}{l.type === 'power' && x.prio}</>)}
        {card(<DevFace d={face(f.u ? 'uzo' : 'rcd', f.u ? f.u.In + 'А' : f.dev, 2)} sub="" dead={!f.ok} ty={r?.rcdT} mini />, 'Защита от утечки', f.ma, f.ownU, f.u ? [['Аппарат', 'УЗО ' + f.uIn], ['Тип', f.rt], ['Под ним', f.nGr], ['Их ток', f.uLoad]] : [['Аппарат', 'Дифавтомат'], ['Тип', f.rt], ['Под ним', 'эта группа'], ['Ток', r ? fmt(r.I, 1) + NB + 'А' : '—']], <>{x.prot}{x.uzo}{x.cond}</>)}
        {card(<CabArt />, 'Кабель', r?.S ? (r.three ? 5 : 3) + '×' + fs(r.S) : '—', false, [['Марка', r?.cab || 'ВВГнг(А)-LS'], ['Держит', f.iz], ['Купить', f.cabLen], ['Длина до', f.max ? f.max + NB + 'м' : '—']], <>{x.haveCab}<p className="muted">Марка кабеля задаётся в «Параметрах сети», сечение подбирает расчёт.</p></>)}
      </div>
    </div>
  );
}

function Nav(p: Props) {
  const { parts: x, l } = p;
  const f = useFacts(p);
  const [at, setAt] = useState('line');
  const secs: { k: string; name: string; val: string; own?: boolean; why: ReactNode; body: ReactNode }[] = [
    { k: 'line', name: 'Линия', val: (pn(l.len, 0) ? fs(pn(l.len, 0)) + NB + 'м' : 'без длины') + ', ' + TYPES[l.type].short.toLowerCase(), why: <LenWhy {...p} />, body: <><div className="lf"><span>Тип</span><TypeSeg {...p} /></div><div className="lf2"><div className="lf"><span>Длина до коробки, м</span><Len {...p} /></div><div className="lf"><span>Помещение</span><Room {...p} /></div></div><div className="lf"><span>Условия</span><Cond {...p} /></div></> },
    { k: 'dev', name: 'Автомат', val: f.dev + ', ' + f.poles, own: f.own, why: f.ok ? 'При КЗ сразу отключит от ' + f.from + ', на линии ' + f.ik + '.' : 'Подберётся по приборам.', body: <>{x.dev}{x.haveDev}</> },
    { k: 'uzo', name: 'Защита от утечки', val: f.u ? 'УЗО ' + f.uIn + ', ' + f.ma : 'Дифавтомат, ' + f.ma, own: f.ownU, why: f.u ? 'Под этим УЗО ' + f.nGr + ', их ток ' + f.uLoad + '.' : 'Утечка отключит только эту группу.', body: <>{x.prot}{x.uzo}</> },
    { k: 'cab', name: 'Кабель', val: f.cab, why: f.ok ? 'Держит ' + f.iz + '. На группу купить ' + f.cabLen + '.' : 'Подберётся по автомату.', body: <><p className="muted">Марка кабеля задаётся в «Параметрах сети», сечение подбирает расчёт.</p>{x.haveCab}{l.type === 'power' && x.prio}</> }
  ];
  return (
    <div className="ln">
      <div className="ln-l" role="tablist" aria-label="Части линии">
        {secs.map(s => <button type="button" role="tab" key={s.k} aria-selected={at === s.k} onClick={() => setAt(s.k)}><span>{s.name}{s.own && <i aria-label="задано вами" />}</span><b>{s.val}</b></button>)}
      </div>
      <div className="ln-r">
        {secs.map(s => <div key={s.k} role="tabpanel" aria-label={s.name} className={'ln-p' + (at === s.k ? ' on' : '')}><p className="ln-w">{s.why}</p>{s.body}</div>)}
      </div>
    </div>
  );
}

export function LineLayout(p: Props) {
  const v = useContext(VariantCtx);
  return v === 'table' ? <Table {...p} /> : v === 'cards' ? <Cards {...p} /> : <Nav {...p} />;
}
