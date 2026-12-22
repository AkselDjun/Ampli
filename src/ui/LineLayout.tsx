import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Calc, Device, Line, LineResult } from '../core/types';
import { autoIcu } from '../core/devset';
import { has } from '../core/calc';
import { NB, fs, pn } from '../core/format';
import { TYPES } from '../core/norms';
import { cableName } from '../core/protection';
import { DevFace } from './DevFace';
import { IconChev, IconClose } from './Icons';
import { Button, IconButton } from './kit';
import '../styles/devface.css';
import './linelayout.css';

export type Variant = 'rows' | 'chain' | 'window';
export const VariantCtx = createContext<Variant>('rows');
type Key = 'type' | 'len' | 'phase' | 'room' | 'cond' | 'prot' | 'dev' | 'uzo' | 'prio' | 'haveDev' | 'haveCab';
type Props = { l: Line; r: LineResult | null; a: Calc; uzoLine: boolean; parts: Record<Key, ReactNode> };

function useFacts({ l, r, a, uzoLine }: Props) {
  const u = r && r.uzo !== null ? a.uzos[r.uzo] : null;
  const ok = !!r && !r.empty && !!r.In;
  const own = Object.keys(l.dev ?? {}).length > 0;
  const us = u ? a.c.uzoSet?.[u.zone] : undefined;
  const ownU = !!us && Object.keys(us).length > 0;
  return {
    u, ok, own, ownU,
    dev: ok ? r.curve + r.In : 'Нет',
    devSub: ok ? [r.poles, fs(l.dev?.icu ?? autoIcu(a.c.zs)) + NB + 'кА', r.rcbo ? r.ma + NB + 'мА, тип ' + r.rcdT : '', l.dev?.brand ?? ''].filter(Boolean).join(', ') : 'Добавьте приборы',
    uzo: u ? u.In + NB + 'А' : '',
    uzoSub: u ? [u.ma + NB + 'мА', 'тип ' + u.rt, u.sel ? 'селективное' : '', u.brand].filter(Boolean).join(', ') : '',
    devName: uzoLine ? 'Автомат' : 'Дифавтомат',
    len: (l.lenTyp ? '≈' : '') + (pn(l.len, 0) > 0 ? fs(pn(l.len, 0)) + NB + 'м' : 'не указана'),
    cond: l.out ? 'На улице' : l.wet ? 'Особо опасные' : 'Обычные',
    prio: l.prio === 'p' ? 'Приоритетная' : l.prio === 's' ? 'Отключается' : 'Нет',
    have: [has(l, 'dev') ? 'аппарат' : '', has(l, 'cab') ? 'кабель' : ''].filter(Boolean).join(' и ') || 'Ничего'
  };
}

const Own = ({ on }: { on: boolean }) => (on ? <span className="basis user">Задано вами</span> : null);

function Rows(p: Props) {
  const { parts: x, r, uzoLine } = p;
  const f = useFacts(p);
  const [open, setOpen] = useState('');
  const row = (k: string, name: string, val: string, body: ReactNode, own = false) => (
    <div className={'lr' + (open === k ? ' on' : '')} key={k}>
      <button type="button" className="lr-b" aria-expanded={open === k} onClick={() => setOpen(open === k ? '' : k)}>
        <span className="lr-n">{name}</span><span className="lr-v">{val}</span><Own on={own} /><IconChev />
      </button>
      {open === k && <div className="lr-p">{body}</div>}
    </div>
  );
  return (
    <div className="ll">
      <div className="ll-top">{x.type}{x.len}{x.room}{x.phase}</div>
      <div className="lr-list">
        {row('prot', 'Защита от утечки', uzoLine ? 'УЗО помещения' : 'Свой дифавтомат', x.prot)}
        {f.ok && row('dev', f.devName, f.dev + ', ' + f.devSub, <>{x.dev}</>, f.own)}
        {f.ok && f.u && row('uzo', 'УЗО помещения', f.uzo + ', ' + f.uzoSub, x.uzo, f.ownU)}
        {x.cond && row('cond', 'Условия', f.cond, x.cond)}
        {x.prio && row('prio', 'Реле приоритета', f.prio, x.prio)}
        {f.ok && row('have', 'Уже стоит', f.have, <>{x.haveDev}{x.haveCab}</>)}
      </div>
      {f.ok && r && <p className="muted ll-cab">Кабель {cableName(r)}</p>}
    </div>
  );
}

const face = (kind: Device['kind'], label: string, mod: number): Device => ({ kind, mod, label, sub: '', title: '', st: 'ok' });

function Chain(p: Props) {
  const { parts: x, r, l } = p;
  const f = useFacts(p);
  const [at, setAt] = useState('cab');
  const nodes: { k: string; name: string; val: string; sub: string; art: ReactNode; own?: boolean }[] = [];
  if (f.ok && f.u) nodes.push({ k: 'uzo', name: 'УЗО', val: f.uzo, sub: f.uzoSub, own: f.ownU, art: <DevFace d={face('uzo', f.u.In + 'А', 2)} sub="" dead={false} ty={f.u.rt} mini /> });
  if (f.ok && r) nodes.push({ k: 'dev', name: f.devName, val: f.dev, sub: f.devSub, own: f.own, art: <DevFace d={face(r.rcbo ? 'rcd' : 'mcb', f.dev, r.rcbo ? 2 : 1)} sub="" dead={false} mini /> });
  nodes.push({ k: 'cab', name: 'Кабель', val: f.len, sub: r && r.S ? cableName(r) : '', art: <span className="lc-w" /> });
  nodes.push({ k: 'room', name: 'Помещение', val: l.zone || 'Не указано', sub: TYPES[l.type].label, art: <span className="lc-r" /> });
  const cur = nodes.some(n => n.k === at) ? at : 'cab';
  return (
    <div className="ll">
      <div className="lc" role="group" aria-label="Линия от щитка до помещения" data-n={nodes.length}>
        {nodes.map(n => (
          <button type="button" key={n.k} className={'lc-n k-' + n.k} aria-pressed={cur === n.k} onClick={() => setAt(n.k)}>
            <span className="lc-a" aria-hidden="true">{n.art}</span>
            <span className="lc-l">{n.name}</span>
            <b>{n.val}</b>
            <small>{n.sub}</small>
            <Own on={!!n.own} />
          </button>
        ))}
      </div>
      <div className="lc-p">
        {cur === 'uzo' && <>{x.prot}{x.uzo}</>}
        {cur === 'dev' && <>{!f.u && x.prot}{x.dev}{x.haveDev}</>}
        {cur === 'cab' && <div className="ll-top">{x.len}{x.phase}{x.haveCab}</div>}
        {cur === 'room' && <div className="ll-top">{x.type}{x.room}{x.cond}{x.prio}</div>}
      </div>
    </div>
  );
}

function Win(p: Props) {
  const { parts: x, r, uzoLine } = p;
  const f = useFacts(p);
  const [on, setOn] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (on) ref.current?.showModal(); }, [on]);
  const extra = [f.cond !== 'Обычные' ? 'Условия: ' + f.cond.toLowerCase() : '', f.prio !== 'Нет' ? 'Реле приоритета: ' + f.prio.toLowerCase() : '', f.have !== 'Ничего' ? 'Уже стоит: ' + f.have : ''].filter(Boolean);
  const any = f.own || f.ownU;
  return (
    <div className="ll">
      <div className="ll-top">{x.type}{x.len}{x.room}{x.phase}</div>
      {f.ok && r && (
        <div className="lw">
          <div className="lw-h"><h3>{any ? 'Аппараты, часть задана вами' : 'Аппараты подобраны автоматически'}</h3><Button size="sm" variant="tonal" onClick={() => setOn(true)}>Настроить</Button></div>
          <dl>
            <div><dt>{f.devName}</dt><dd><b>{f.dev}</b> {f.devSub}<Own on={f.own} /></dd></div>
            {f.u && uzoLine && <div><dt>УЗО помещения</dt><dd><b>{f.uzo}</b> {f.uzoSub}<Own on={f.ownU} /></dd></div>}
            <div><dt>Кабель</dt><dd>{cableName(r)}</dd></div>
            {extra.map(t => <div key={t}><dt>{t.split(': ')[0]}</dt><dd>{t.split(': ')[1]}</dd></div>)}
          </dl>
        </div>
      )}
      {on && (
        <dialog ref={ref} className="lw-d" aria-label="Настройка аппаратов группы" onClose={() => setOn(false)}>
          <div className="lw-dh"><h2>Аппараты группы</h2><IconButton label="Закрыть" onClick={() => ref.current?.close()}><IconClose /></IconButton></div>
          <div className="lw-db">{x.prot}{x.dev}{x.uzo}{x.cond}{x.prio}<div className="lw-hv">{x.haveDev}{x.haveCab}</div></div>
          <div className="lw-df"><Button variant="primary" onClick={() => ref.current?.close()}>Готово</Button></div>
        </dialog>
      )}
    </div>
  );
}

export function LineLayout(p: Props) {
  const v = useContext(VariantCtx);
  return v === 'rows' ? <Rows {...p} /> : v === 'chain' ? <Chain {...p} /> : <Win {...p} />;
}
