import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Calc, Line, LineProt, LineType, Phase, Photo } from '../core/types';
import { NB, fmt, fs, groupNo, plural, pn, round2 } from '../core/format';
import { STATUS, TYPES, TYPE_KEYS } from '../core/norms';
import { ZONES } from '../core/rooms';
import { byUsage, catalog, searchCatalog, topUsed } from '../core/catalog';
import { cableAmps, whyRows } from '../core/why';
import { lineReserve, reserveLenText, reserveWText } from '../core/reserve';
import type { Action } from '../store/reducer';
import { toastOk } from './toast';
import { IconChev, IconClose, IconDown, IconSearch, IconTrash } from './Icons';
import { usePop } from './pop';
import { useMenuKeys, usePopLayer } from './menu';
import { PhotoStrip } from './PhotoStrip';
import { FixBar } from './FixBar';
import { fixFor } from '../core/fixes';
import { roomGroups } from '../core/zonelist';
import { openNotes } from '../core/notes';
import { cableName } from '../core/protection';
import { rcdTag } from '../core/devset';
import { Err, TabPanel, Tabs, errAttrs } from './common';
import { mediaMatches } from './media';
import { ChoiceField, Empty, FieldLabel, StepField } from './fields';
import { LEN_EMPTY, TEXT_MAX, asLabel, fieldErr } from '../core/limits';
import type { FieldErr } from '../core/limits';
import { useLib } from '../store/LibContext';
import { parseApps } from '../core/quick';
import { appCos, appW, has, lineRcd, zoneOf } from '../core/calc';
import { Button, IconButton } from './kit';
import type { Sent } from '../core/sent';
import { lineChanges } from '../core/sent';
import { whenLabel } from '../core/recent';
import { LineNotes } from './LineNotes';
import { DevFields } from './DevFields';
import { useNow } from './now';
import { BP, useMedia } from './media';

const SOLO_W = 2000;

const CHIP_MAX = 6;
const CHIP_MAX_PHONE = 3;

function Flash({ v }: { v: string }) {
  const prev = useRef(v);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (prev.current === v) return;
    prev.current = v;
    setN(k => k + 1);
  }, [v]);
  return <b key={n} className={n ? 'flash' : undefined}>{v}</b>;
}

type EdTab = 'apps' | 'line' | 'meas' | 'notes' | 'why';
type FxKey = 'i' | 'in' | 's' | 'du' | 'iz' | 'z';
const FX_TITLE: Record<FxKey, string> = { i: 'Ток', in: 'Автомат', s: 'Кабель', du: 'Потеря напряжения', iz: 'Кабель', z: 'Короткое замыкание' };

function Tile({ k, on, onFx, label, val, unit, tone, sub, main, bar }: { sub?: string; main?: boolean; bar?: number; k: FxKey; on: FxKey | null; onFx: (k: FxKey) => void; label: string; val: string; unit?: string; tone?: 'warn' | 'bad' }) {
  return (
    <button type="button" className={'tile' + (main ? ' main' : '') + (on === k ? ' on' : '')} aria-pressed={on === k} data-tip="Показать формулу" onClick={() => onFx(k)}>
      <span className="lbl">{label}</span>
      <span className={'tv mono' + (tone ? ' ' + tone : '')}><Flash v={val} />{unit && <small>{unit}</small>}</span>
      {bar !== undefined && <span className="tile-b" aria-hidden="true"><i className={tone} style={{ transform: 'scaleX(' + Math.max(0, Math.min(1, bar)) + ')' }} /></span>}
      {sub && <span className="tile-s">{sub}</span>}
    </button>
  );
}

export function Editor({
  l, idx, a, dispatch, onPick, onDelete, photos, sent
}: {
  sent?: Sent;
  photos: Photo[];
  l: Line | null;
  idx: number;
  a: Calc;
  dispatch: (x: Action) => void;
  onPick: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const { lib, dispatch: libDispatch } = useLib();
  const now = useNow();
  const chips = useRef<HTMLDivElement>(null);
  const focusNew = useRef(false);
  const [tab, setTab] = useState<EdTab>('apps');
  const [search, setSearch] = useState('');
  const [quick, setQuick] = useState<string | null>(null);
  const [quickMsg, setQuickMsg] = useState('');
  const [allChips, setAllChips] = useState(false);
  const chipMax = useMedia(BP.aboveTablet, true) ? CHIP_MAX : CHIP_MAX_PHONE;
  const resRef = useRef<HTMLDivElement>(null);
  const [fxPick, setFx] = useState<{ id: string; k: FxKey } | null>(null);
  const [mini, setMini] = useState(false);
  const [brOn, setBrOn] = useState(false);
  const [extOn, setExtOn] = useState(false);
  const { ref: menuRef, open: menuOpen, setOpen: setMenuOpen } = usePop<HTMLDivElement>();
  const { listRef: mkListRef, triggerRef: mkTriggerRef, onKeyDown: mkKeyDown, back: mkBack } = useMenuKeys(menuOpen, () => setMenuOpen(false));
  usePopLayer(menuOpen, mkTriggerRef, mkListRef);
  const powRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const lid = l?.id;
  const [lidSeen, setLidSeen] = useState(lid);
  if (lid !== lidSeen) {
    setLidSeen(lid);
    setMini(false);
    setBrOn(false);
    if (l && !l.apps.length) setTab('apps');
  }
  useEffect(() => {
    const el = resRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setMini(!e.isIntersecting && e.boundingClientRect.top < (e.rootBounds ? e.rootBounds.top : 56) + 1), { rootMargin: '-56px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [lid]);
  const xr = l ? a.rows.find(y => y.l.id === l.id)?.r : undefined;
  const speak = xr && !xr.empty && xr.In ? 'ток ' + fmt(xr.I, 1) + ' А, автомат ' + xr.curve + xr.In + ', кабель ' + fs(xr.S as number) + ' мм², потеря ' + fmt(xr.drop, 1) + ' %, ' + STATUS[xr.status].toLowerCase() : (xr && !xr.empty ? 'подбор невозможен' : '');
  const [say, setSay] = useState('');
  const last = useRef<{ id: string | undefined; v: string }>({ id: undefined, v: '' });
  useEffect(() => {
    const prev = last.current;
    last.current = { id: lid, v: speak };
    if (prev.id !== lid) {
      setSay('');
      return;
    }
    if (prev.v === speak || !speak) return;
    const t = window.setTimeout(() => setSay(groupNo(idx) + ': ' + speak), 700);
    return () => window.clearTimeout(t);
  }, [lid, speak, idx]);
  if (!l) {
    return (
      <section className="col col-edit" id="editor" tabIndex={-1} aria-label="Редактор группы">
        <Empty>Выберите группу слева или добавьте новую.</Empty>
      </section>
    );
  }
  const x = a.rows.find(y => y.l.id === l.id);
  const r = x ? x.r : null;
  const reserve = r ? lineReserve(l, r, a.c, a.house?.sip.drop ?? 0) : null;
  const three = a.c.supply === 3;
  const phItems: [Phase, string][] = [['L1', 'L1'], ['L2', 'L2'], ['L3', 'L3']];
  if (l.type === 'power') phItems.push(['3', '3 фазы']);
  const tag = TYPES[l.type].tag;
  const keepChips = (fn: () => void) => {
    const sl = chips.current ? chips.current.scrollLeft : 0;
    fn();
    requestAnimationFrame(() => {
      if (chips.current) chips.current.scrollLeft = sl;
    });
  };
  const fix = r ? fixFor(l, r, a.c) : null;
  const cat = catalog();
  const found = searchCatalog(cat, search, lib.usage, tag);
  const have = (name: string): boolean => l.type === 'power' && !search.trim() && l.apps.some(ap => ap.name.trim() !== '' && ap.name.toLowerCase().includes(name.toLowerCase()));
  const often = topUsed(cat, lib.usage, tag).filter(it => !have(it.name));
  const solo = l.type === 'power' && l.apps.some(x => appW(x) >= SOLO_W);
  const presets = solo ? [] : byUsage(catalog().filter(it => it.tags.indexOf(tag) >= 0 && !have(it.name) && (search.trim() || !often.some(o => o.key === it.key))), lib.usage);
  const addFrom = (name: string, w: number) => {
    keepChips(() => dispatch({ t: 'addApp', line: l.id, name, w, ...(/лент/i.test(name) ? { m: 5 } : {}) }));
    libDispatch({ t: 'use', name });
    setSearch('');
  };
  const nMeas = (['zs', 'ins', 'leak', 'rcd'] as const).filter(k => String(l.meas?.[k] ?? '').trim() !== '').length;
  const nPhotos = photos.filter(ph => ph.line === l.id).length;
  const uzoLine = lineRcd(l, a.c);
  const morePrio = l.type === 'power';
  const zones = Array.from(new Set([...a.rows.map(y => (y.l.zone ?? '').trim()).filter(Boolean), ...ZONES]));
  const hasBr = !!r && r.len > pn(l.len, 0);
  const showBr = brOn || l.apps.some(ap => pn(ap.br, 0) > 0);
  const showExt = extOn || l.apps.some(ap => !!ap.alt || String(ap.cos ?? '').trim() !== '');
  const addEmpty = () => keepChips(() => { focusNew.current = true; dispatch({ t: 'addApp', line: l.id }); });
  const onPowKey = (e: React.KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const next = l.apps[i + 1];
    if (next) powRefs.current[next.id]?.focus();
    else addEmpty();
  };
  const peers = a.rows.map((_y, i) => i).filter(i => zoneOf(a.rows[i].l).toLowerCase() === zoneOf(l).toLowerCase());
  const pi = peers.indexOf(idx);
  const prevPeer = pi > 0 ? peers[pi - 1] : -1;
  const nextPeer = pi >= 0 && pi < peers.length - 1 ? peers[pi + 1] : -1;
  const lenErr = r && !r.empty ? (String(l.len).trim() === '' ? LEN_EMPTY : fieldErr('len', l.len)) : fieldErr('len', pn(l.len, 1) > 0 ? l.len : '');
  const sockErr = fieldErr('sockets', l.sockets);
  const perErr = fieldErr('perSocket', l.perSocket);
  const appErrs = (ap: Line['apps'][number]): { f: string; e: FieldErr }[] => ([
    ['w', ap.m !== undefined ? fieldErr('wpm', ap.w) : fieldErr('w', ap.w), 'Мощность'],
    ['n', ap.m !== undefined ? fieldErr('m', ap.m) : fieldErr('n', ap.n), ap.m !== undefined ? 'Длина ленты' : 'Количество'],
    ['br', showBr ? fieldErr('br', ap.br) : null, 'Отвод от коробки'],
    ['cos', showExt ? fieldErr('cos', ap.cos) : null, 'cos φ']
  ] as [string, FieldErr | null, string][]).flatMap(([f, e, label]) => (e ? [{ f, e: asLabel(label, e) }] : []));
  const measErr = { zs: fieldErr('zs', l.meas?.zs), ins: fieldErr('ins', l.meas?.ins), leak: fieldErr('leak', l.meas?.leak), rcd: fieldErr('rcd', l.meas?.rcd) };
  const room = (l.zone ?? '').trim();
  const prot = r && !r.empty && r.In ? [r.rcbo ? 'дифавтомат ' + r.ma + NB + 'мА' : r.rcd ? 'УЗО ' + (room && r.zone !== room ? '«' + r.zone + '» ' : '') + r.ma + NB + 'мА' : '', r.rcd ? rcdTag(r.rcdT).replace(' ', NB) : ''].filter(Boolean).join(', ') : '';
  const load = r && !r.empty && r.In ? r.I / r.In : 0;
  const iz = r && !r.empty ? cableAmps(r, a.c) : null;
  const uzoTips = r && r.uzo !== undefined && r.uzo !== null ? a.uzos[r.uzo]?.tips ?? [] : [];
  const fx = fxPick && fxPick.id === l.id ? fxPick.k : null;
  const pickFx = (k: FxKey) => setFx(fx === k ? null : { id: l.id, k });
  const cur: EdTab = tab === 'why' && (!r || r.empty) ? 'apps' : tab;
  const order = roomGroups(a.rows.map(y => y.l)).flatMap(g => g.items).map(i => a.rows[i].l.id);
  const at = order.indexOf(l.id);
  const fxRow = fx && r && !r.empty ? whyRows(l, r, a.c).find(w => w.title === FX_TITLE[fx]) ?? null : null;
  const cond = a.c.house ? (
    <ChoiceField<string> className="blk" name={'w-' + l.id} label="Условия" value={l.out ? 'out' : (l.wet ? 'wet' : 'dry')} items={[['dry', 'Обычные'], ['wet', 'Особо опасные'], ['out', 'На улице']]} onChange={v => dispatch({ t: 'lineWet', id: l.id, wet: v === 'wet', out: v === 'out' })} />
  ) : (
    <ChoiceField<string> className="blk" name={'w-' + l.id} label="Условия" value={l.wet ? 'wet' : 'dry'} items={[['dry', 'Обычные'], ['wet', 'Вне помещения или особо опасные']]} onChange={v => dispatch({ t: 'lineWet', id: l.id, wet: v === 'wet' })} />
  );
  const setLen = (v: number) => dispatch({ t: 'lineField', id: l.id, field: 'len', value: Math.max(0, Math.min(500, round2(v))) });
  return (
    <section className="col col-edit" id="editor" tabIndex={-1} aria-label="Редактор группы">
      <div className="box ed">
        <h2 className="vh">Группа {groupNo(idx)} {l.name || 'Без названия'}</h2>
        <p className="vh ed-say" aria-live="polite" aria-atomic="true">{say}</p>
        <div className="ed-head">
          <span className="no" data-t={l.type}>{groupNo(idx)}<span className="vh">, {TYPES[l.type].short}</span></span>
          <div className="ed-tw">
            <input className="ed-name" aria-label="Название группы" maxLength={TEXT_MAX.line} value={l.name} onChange={e => dispatch({ t: 'lineField', id: l.id, field: 'name', value: e.target.value })} />
            <p className="ed-sub">
              <span>{[room || 'Без помещения', l.out ? 'на улице' : '', pn(l.len, 0) > 0 ? (l.lenTyp ? '≈' : '') + fs(pn(l.len, 0)) + NB + 'м' : '', prot].filter(Boolean).join(', ')}</span>
              {r && !r.empty && <span className={'pill ' + r.status}>{STATUS[r.status]}{r.status === 'ok' && r.tips.length > 0 ? ' · ' + r.tips.length + ' ' + plural(r.tips.length, ['совет', 'совета', 'советов']) : ''}</span>}
            </p>
          </div>
          <div className="ed-acts">
            <IconButton className="ed-prev" label="Предыдущая группа" tip="Предыдущая группа" disabled={at <= 0} onClick={() => onPick(order[at - 1])}><IconChev /></IconButton>
            <IconButton className="ed-next" label="Следующая группа" tip="Следующая группа" disabled={at < 0 || at >= order.length - 1} onClick={() => onPick(order[at + 1])}><IconChev /></IconButton>
            <IconButton className="ed-del" label="Удалить группу" tip="Удалить группу" onClick={() => onDelete(l.id)}><IconTrash /></IconButton>
          </div>
        </div>
        <div className="ed-top">
          {r && (
            <>
              {mini && !r.empty && r.In && document.getElementById('ab-sub') && createPortal(
                <button type="button" className={'ed-mini ' + r.status} onClick={() => resRef.current?.scrollIntoView({ block: 'center', behavior: mediaMatches('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth' })}>
                  <span className="vh">{'Группа ' + groupNo(idx) + ': '}</span>
                  <i className="dot" aria-hidden="true">{r.status === 'ok' ? '' : '!'}</i>
                  <Flash v={fmt(r.I, 1) + NB + 'А'} />
                  <Flash v={r.curve + r.In} />
                  <Flash v={fs(r.S as number) + NB + 'мм²'} />
                  <Flash v={'ΔU ' + fmt(r.drop, 1) + NB + '%'} />
                  <span className="vh">{', ' + STATUS[r.status].toLowerCase() + '. Показать расчёт'}</span>
                </button>,
              document.getElementById('ab-sub') as HTMLElement
              )}
              {r.empty ? (
                <p className="ed-empty">Добавьте приборы ниже, расчёт появится здесь.</p>
              ) : (
                <>
                  <div className={'ed-res ' + r.status} ref={resRef} key={l.id}>
                    <Tile k="in" main on={fx} onFx={pickFx} label="Автомат" val={r.In ? r.curve + r.In : '—'} tone={r.In ? undefined : 'bad'} />
                    <Tile k="s" main on={fx} onFx={pickFx} label="Кабель" val={r.S ? fs(r.S) : '—'} unit={r.S ? 'мм²' : undefined} />
                    <Tile k="i" on={fx} onFx={pickFx} label="Ток" val={fmt(r.I, 1)} unit="А" bar={load} tone={load > 1 ? 'bad' : load > 0.9 ? 'warn' : undefined} sub={r.In ? 'автомат ' + r.In + NB + 'А, загрузка ' + fmt(load * 100, 0) + NB + '%' : undefined} />
                    <Tile k="iz" on={fx} onFx={pickFx} label="Кабель держит" val={iz ? fs(Math.floor(iz * 10) / 10) : '—'} unit={iz ? 'А' : undefined} bar={iz && r.In ? r.In / iz : 0} sub={r.In ? 'не меньше ' + r.In + NB + 'А' : undefined} />
                    <Tile k="du" on={fx} onFx={pickFx} label="Потеря напряжения" val={fmt(r.drop, 1)} unit="%" bar={r.limit > 0 ? r.drop / r.limit : 0} tone={r.drop > r.limit ? 'bad' : undefined} sub={'предел ' + fs(round2(r.limit)) + NB + '%'} />
                    <Tile k="z" on={fx} onFx={pickFx} label="Петля фаза-нуль" val={r.ik > 0 ? fmt(230 / r.ik, 2) : '—'} unit={r.ik > 0 ? 'Ом' : undefined} bar={r.ik > 0 ? r.ikNeed / r.ik : 0} tone={r.ik > 0 && r.ik < r.ikNeed ? 'bad' : undefined} sub={r.ik > 0 && r.ikNeed > 0 ? 'предел ' + fmt(Math.floor(23000 / r.ikNeed) / 100, 2) + NB + 'Ом' : undefined} />
                  </div>
                  {fxRow ? (
                    <div className="fx" role="region" aria-label={'Формула: ' + fxRow.title}>
                      <div className="fx-h"><b>{fxRow.title}</b><button type="button" className="fx-x" aria-label="Скрыть формулу" onClick={() => setFx(null)}><IconClose /></button></div>
                      <pre className="fx-code mono">{fxRow.formula}{fxRow.note ? '\n' + fxRow.note : ''}</pre>
                    </div>
                  ) : !r.In && <p className="fx-hint">Подбор невозможен, см. замечание ниже.</p>}
                </>
              )}
              <div className="ed-msg">
                {fix && (
                  <FixBar
                    fix={fix}
                    bad={r.status === 'bad'}
                    onApply={() => {
                      if (!fix.act) return;
                      if (fix.act.k === 'wet') {
                        dispatch({ t: 'lineWet', id: l.id, wet: true });
                        toastOk('Отмечено как мокрое');
                        return;
                      }
                      if (fix.act.k === 'curve') {
                        dispatch({ t: 'lineDev', id: l.id, field: 'curve', value: fix.act.curve });
                        toastOk('Кривая ' + fix.act.curve + ' поставлена');
                        return;
                      }
                      if (fix.act.k === 'len') dispatch({ t: 'lineField', id: l.id, field: 'len', value: fix.act.len });
                      else dispatch({ t: 'splitLine', id: l.id, mode: fix.act.k });
                      toastOk('Исправлено');
                    }}
                  />
                )}
                <ul className={'notes' + (r.status === 'bad' ? ' bad' : '')}>
                  {!r.empty && r.notes.map(n => <li key={n}>{n}</li>)}
                </ul>
                {!r.empty && r.tips.length > 0 && (
                  <details className="tips-fold" open={r.tips.length === 1}>
                    <summary>{'Советы · ' + r.tips.length}<IconDown /></summary>
                    <ul className="notes">
                      {r.tips.map(n => <li key={n} className="tip-n">{n}</li>)}
                    </ul>
                  </details>
                )}
                {!r.empty && r.rcd && !r.rcbo && uzoTips.length > 0 && (
                  <details className="tips-fold">
                    <summary>{'Для всего УЗО «' + r.zone + '»'}<IconDown /></summary>
                    <ul className="notes">
                      {uzoTips.map(n => <li key={n} className="tip-n">{n}</li>)}
                    </ul>
                  </details>
                )}
                {sent && x && (() => {
                  const since = lineChanges(sent.lines.find(y => y.id === l.id), x);
                  return since.length > 0 && (
                    <div className="since" role="note">
                      <b>Изменено после отправки сметы {whenLabel(sent.at, now)}</b>
                      <ul>{since.map(t => <li key={t}>{t}</li>)}</ul>
                    </div>
                  );
                })()}
              </div>
            </>
          )}
        </div>
        <Tabs
          scope="ed"
          label="Разделы группы"
          cur={cur}
          onChange={v => setTab(v as EdTab)}
          items={[
            { id: 'apps', label: 'Приборы', n: l.apps.length || undefined },
            { id: 'line', label: 'Линия и аппарат', dot: lenErr ? 'Проверьте длину линии' : undefined },
            { id: 'meas', label: 'Замеры', n: nMeas + nPhotos || undefined },
            { id: 'notes', label: 'Заметки', n: openNotes(l.notes) || undefined },
            ...(r && !r.empty ? [{ id: 'why', label: 'Расчёт' }] : [])
          ]}
        />
        <TabPanel scope="ed" id="apps" cur={cur}>
          <div className="ed-cq">
            {l.type === 'socket' && (
              <div className="grid3 sock">
                <label className="f">
                  <span className="lbl">Розеток, шт</span>
                  <input type="text" inputMode="numeric" min={0} step={1} aria-label="Розеток в группе, шт" placeholder="0" {...errAttrs(sockErr, 'e-sock-' + l.id)} value={String(l.sockets ?? '')} onChange={e => dispatch({ t: 'lineField', id: l.id, field: 'sockets', value: e.target.value })} />
                </label>
                <label className="f">
                  <span className="lbl">На розетку, Вт</span>
                  <input type="text" inputMode="numeric" min={0} step="any" aria-label="Нагрузка на розетку, Вт" placeholder="0" {...errAttrs(perErr, 'e-per-' + l.id)} value={String(l.perSocket ?? '')} onChange={e => dispatch({ t: 'lineField', id: l.id, field: 'perSocket', value: e.target.value })} />
                </label>
                <Err e={sockErr && asLabel('Розеток', sockErr)} id={'e-sock-' + l.id} />
                <Err e={perErr && asLabel('На розетку', perErr)} id={'e-per-' + l.id} />
              </div>
            )}
            <div className={'apps' + (showBr ? '' : ' no-br')}>
              {l.apps.length > 0 && (
                <div className="app app-h">
                  <span>Прибор</span>
                  <span>Мощность</span>
                  <span>Штук / длина</span>
                  {showBr && <span>От коробки</span>}
                  <span className="a-sum">Всего</span>
                  <span />
                </div>
              )}
              {l.apps.map((ap, i) => {
                const errs = appErrs(ap);
                const at = (f: string) => errAttrs(errs.find(x => x.f === f)?.e, 'e-' + f + '-' + ap.id);
                return (
                  <div className="app" key={ap.id}>
                    <input className="a-name" aria-label="Название прибора" placeholder="Название прибора" maxLength={TEXT_MAX.app} value={ap.name} ref={el => { if (el && focusNew.current && i === l.apps.length - 1) { focusNew.current = false; el.focus(); } }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); powRefs.current[ap.id]?.focus(); } }} onChange={e => dispatch({ t: 'appField', line: l.id, id: ap.id, field: 'name', value: e.target.value })} />
                    <label className="a-w">
                      <span className="lbl a-lbl">Мощность</span>
                      <span className="fld" data-sfx={ap.m !== undefined ? 'Вт/м' : 'Вт'}>
                        <input aria-label={ap.m !== undefined ? 'Мощность, Вт на метр' : 'Мощность, Вт'} type="text" inputMode="numeric" enterKeyHint="next" min={0} step="any" placeholder="0" {...at('w')} value={String(ap.w)} ref={el => { powRefs.current[ap.id] = el; }} onKeyDown={e => onPowKey(e, i)} onChange={e => dispatch({ t: 'appField', line: l.id, id: ap.id, field: 'w', value: e.target.value })} />
                      </span>
                    </label>
                    {ap.m !== undefined ? (
                      <label className="a-n">
                        <span className="lbl a-lbl">Длина ленты</span>
                        <span className="fld" data-sfx="м">
                          <input aria-label="Длина ленты, м" type="text" inputMode="decimal" min={0} step="any" {...at('n')} value={String(ap.m)} onChange={e => dispatch({ t: 'appField', line: l.id, id: ap.id, field: 'm', value: e.target.value })} />
                        </span>
                      </label>
                    ) : (
                      <div className="a-n">
                        <span className="lbl a-lbl">Штук</span>
                        <div className="step">
                          <button type="button" aria-label="Меньше" onClick={() => dispatch({ t: 'appField', line: l.id, id: ap.id, field: 'n', value: Math.max(1, Math.min(999, pn(ap.n, 1) - 1)) })}>−</button>
                          <input aria-label="Количество" type="text" inputMode="numeric" min={0} step={1} {...at('n')} value={String(ap.n)} onChange={e => dispatch({ t: 'appField', line: l.id, id: ap.id, field: 'n', value: e.target.value })} />
                          <button type="button" aria-label="Больше" onClick={() => dispatch({ t: 'appField', line: l.id, id: ap.id, field: 'n', value: Math.max(1, Math.min(999, pn(ap.n, 1) + 1)) })}>+</button>
                        </div>
                      </div>
                    )}
                    {showBr && (
                      <label className="a-br">
                        <span className="lbl a-lbl">От коробки</span>
                        <span className="fld" data-sfx="м">
                          <input aria-label="Отвод от коробки, м" type="text" inputMode="decimal" min={0} step="any" placeholder="0" {...at('br')} value={String(ap.br ?? '')} onChange={e => dispatch({ t: 'appField', line: l.id, id: ap.id, field: 'br', value: e.target.value })} />
                        </span>
                      </label>
                    )}
                    <span className="a-sum mono">{fmt(appW(ap), 0)}<small>{NB}Вт</small></span>
                    <IconButton className="a-del" label="Удалить прибор" tip="Удалить прибор" onClick={() => keepChips(() => { dispatch({ t: 'delApp', line: l.id, id: ap.id }); if (ap.name.trim() || pn(ap.w, 0) > 0) toastOk('Прибор удалён: ' + (ap.name.trim() || 'без названия')); })}><IconClose /></IconButton>
                    {showExt && (
                      <div className="a-ext">
                        <label className="a-alt">
                          <input type="checkbox" checked={!!ap.alt} onChange={e => dispatch({ t: 'appAlt', line: l.id, id: ap.id, on: e.target.checked })} />
                          <span>Не одновременно</span>
                        </label>
                        <label className="a-cos">
                          <span className="lbl a-lbl">cos φ</span>
                          <input aria-label="cos φ прибора" type="text" inputMode="decimal" placeholder={fs(appCos({ ...ap, cos: undefined }))} {...at('cos')} value={String(ap.cos ?? '')} onChange={e => dispatch({ t: 'appField', line: l.id, id: ap.id, field: 'cos', value: e.target.value })} />
                        </label>
                      </div>
                    )}
                    {errs.map(x => <Err key={x.f} e={x.e} id={'e-' + x.f + '-' + ap.id} />)}
                  </div>
                );
              })}
            </div>
            {reserve && reserve.w > 0 && <p className="muted len-note">{reserveWText(reserve)}</p>}
            {showExt && <p className="muted len-note">Из приборов «Не одновременно» в расчёт идёт самый мощный.</p>}
            <div className="search">
              <IconSearch />
              <input type="search" aria-label="Найти прибор" placeholder="Найти прибор" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            {found.length > 0 && (
              <ul className="found" aria-label="Найденные приборы">
                {found.map(it => (
                  <li key={it.key}>
                    <button type="button" onClick={() => addFrom(it.name, it.w)}>
                      <span>+ {it.name}</span>
                      <span className="muted">{it.w} Вт</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {search.trim() && found.length === 0 && (
              <button className="chip custom" type="button" onClick={() => { keepChips(() => dispatch({ t: 'addApp', line: l.id, name: search.trim() })); libDispatch({ t: 'use', name: search }); setSearch(''); }}>
              + Добавить «{search.trim()}»
              </button>
            )}
            {solo && !search.trim() && <p className="muted ed-solo">Мощный прибор идёт своей группой. Другой мощный прибор добавьте новой группой.</p>}
            {!solo && !search.trim() && often.length > 0 && (
              <div className="chips often" aria-label="Часто используемые">
                {often.map(it => (
                  <button key={'o' + it.key} className="chip hot" type="button" data-tip={it.w + ' Вт'} onClick={() => addFrom(it.name, it.w)}>
                  + {it.name}
                  </button>
                ))}
              </div>
            )}
            <div className={'chips' + (allChips ? ' all' : '')} ref={chips}>
              <button className="chip custom" type="button" onClick={addEmpty}>+ Свой прибор</button>
              {presets.slice(0, allChips ? presets.length : chipMax).map(it => (
                <button key={it.key} className="chip" type="button" data-tip={it.w + ' Вт'} onClick={() => addFrom(it.name, it.w)}>
                + {it.name}
                </button>
              ))}
              {presets.length > chipMax && (
                <button className="chip more" type="button" aria-expanded={allChips} onClick={() => setAllChips(!allChips)}>{allChips ? 'Свернуть' : 'Ещё ' + (presets.length - chipMax)}</button>
              )}
            </div>
            <div className="ed-more" ref={menuRef}>
              <button className="link ed-more-b" ref={mkTriggerRef} type="button" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>Ещё: список, отводы, порядок<IconDown /></button>
              {menuOpen && (
                <div className="ed-menu" popover="manual" role="menu" aria-label="Действия с группой" ref={el => { mkListRef.current = el; }} onKeyDown={mkKeyDown}>
                  <button type="button" role="menuitem" onClick={() => { mkBack(); setQuick(quick === null ? '' : null); setQuickMsg(''); }}>{quick === null ? 'Вставить список текстом' : 'Скрыть вставку списком'}</button>
                  {(brOn || !showBr) && <button type="button" role="menuitem" onClick={() => { mkBack(); setBrOn(!brOn); }}>{brOn ? 'Скрыть отводы к точкам' : 'Указать отводы к точкам'}</button>}
                  {(extOn || !showExt) && <button type="button" role="menuitem" onClick={() => { mkBack(); setExtOn(!extOn); }}>{extOn ? 'Скрыть cos φ и одновременность' : 'Указать cos φ и одновременность'}</button>}
                  {prevPeer >= 0 && <button type="button" role="menuitem" onClick={() => { mkBack(); dispatch({ t: 'moveLine', id: l.id, to: a.rows[prevPeer].l.id }); toastOk('Группа перемещена на место ' + groupNo(prevPeer)); }}>Переставить раньше, на место {groupNo(prevPeer)}</button>}
                  {nextPeer >= 0 && <button type="button" role="menuitem" onClick={() => { mkBack(); dispatch({ t: 'moveLine', id: l.id, to: a.rows[nextPeer].l.id }); toastOk('Группа перемещена на место ' + groupNo(nextPeer)); }}>Переставить позже, на место {groupNo(nextPeer)}</button>}
                </div>
              )}
            </div>
            {quick !== null && (
              <div className="quick">
                <textarea aria-label="Список приборов" rows={3} placeholder="чайник 2200, духовка 2,5 кВт, лампы 60 x5" value={quick} onChange={e => setQuick(e.target.value)} />
                <div className="copy-row">
                  <Button variant="primary" onClick={() => {
                    const r = parseApps(quick);
                    if (r.apps.length) dispatch({ t: 'addApps', line: l.id, apps: r.apps });
                    setQuickMsg((r.apps.length ? 'Добавлено: ' + r.apps.length : 'Ничего не добавлено') + (r.skipped.length ? '. Не разобрано: ' + r.skipped.join('; ') : ''));
                    if (r.apps.length) setQuick(r.skipped.join('\n'));
                  }}>Добавить</Button>
                  <span role="status" className="muted">{quickMsg}</span>
                </div>
              </div>
            )}
          </div>
        </TabPanel>
        <TabPanel scope="ed" id="line" cur={cur}>
          <div className="ed-cq">
            <div className="ed-two">
              <div className="ed-part ed-core">
                <ChoiceField<LineType> className="blk" name={'t-' + l.id} label="Тип" value={l.type} items={TYPE_KEYS.map(k => [k, TYPES[k].short])} onChange={v => dispatch({ t: 'lineType', id: l.id, type: v })} />
                <StepField
                  className="len-f"
                  label="Длина до распредкоробки, м"
                  tip="Если распредкоробки нет, укажите всю длину линии от щитка."
                  tipLabel="Что указать в длине"
                  aria="Длина до распредкоробки, м"
                  value={l.len}
                  onChange={v => dispatch({ t: 'lineField', id: l.id, field: 'len', value: v })}
                  onStep={d => setLen(pn(l.len, 0) + d)}
                  d={1}
                  min={0}
                  max={500}
                  step="any"
                  less="Короче"
                  more="Длиннее"
                  err={lenErr}
                />
                {three && <ChoiceField<Phase> className="ph-f" name={'p-' + l.id} label="Фаза" value={l.phase} items={phItems} onChange={v => dispatch({ t: 'linePhase', id: l.id, phase: v })} />}
                {l.lenTyp && (
                  <div className="len-typ" role="group" aria-label="Типовая длина">
                    <p>Длина типовая, не измерена. Введите свою или подтвердите эту</p>
                    <Button size="sm" variant="tonal" onClick={() => { dispatch({ t: 'lineLenOk', id: l.id }); toastOk('Длина подтверждена'); }}>Подтвердить {fs(pn(l.len, 0))}{NB}м</Button>
                  </div>
                )}
                {r && reserve && reserve.by && <p className="muted len-note">{reserveLenText(r, reserve)}</p>}
                {hasBr && r && <p className="muted len-note">{'До дальней точки ' + fmt(r.len, 0) + ' м, кабеля всего ' + fmt(r.cable, 0) + ' м.'}</p>}
                <div className="f">
                  <FieldLabel label="Помещение" tip={uzoLine ? 'Группы одного помещения ставятся под одно УЗО. Название печатается на щитке, бирках и в паспорте.' : 'Подпись группы на щитке, бирках и в паспорте.'} tipLabel="Зачем указывать помещение" />
                  <input className="ed-zone" list={'zones-' + l.id} aria-label={uzoLine ? 'Помещение для УЗО' : 'Помещение группы'} placeholder="Например, кухня" maxLength={60} value={l.zone ?? ''} onChange={e => dispatch({ t: 'lineField', id: l.id, field: 'zone', value: e.target.value })} />
                  <datalist id={'zones-' + l.id}>
                    {zones.map(z => <option key={z} value={z} />)}
                  </datalist>
                </div>
                {(a.c.house || l.type !== 'light') && cond}
              </div>
              <div className="ed-part ed-dev">
                <ChoiceField<LineProt> className="blk" name={'pt-' + l.id} label="Защита от утечки" value={uzoLine ? 'rcd' : 'rcbo'} items={[['rcd', 'УЗО помещения'], ['rcbo', 'Дифавтомат']]} onChange={v => dispatch({ t: 'lineProt', id: l.id, prot: v })} tipLabel="О защите группы" tip={'В проекте по умолчанию ' + (a.c.rcdMode ? 'УЗО на помещение' : 'дифавтомат на группу') + '. Группе можно поставить другую защиту: например, остальные группы под УЗО помещения, а стиральная машина или котёл на своём дифавтомате.'} />
                {r && !r.empty && r.In ? <DevFields l={l} r={r} a={a} dispatch={dispatch} /> : null}
                {r && !r.empty && r.S ? <div className="kvr ed-cab"><span className="lbl">Кабель</span><span className="mono">{cableName(r)}</span></div> : null}
                {morePrio && (
                  <ChoiceField<string> className="blk" name={'pr-' + l.id} label="Реле приоритета нагрузки" value={l.prio ?? ''} items={[['', 'Нет'], ['p', 'Приоритетная'], ['s', 'Отключается']]} onChange={v => dispatch({ t: 'prio', set: { [l.id]: v === 'p' || v === 's' ? v : '' } })} />
                )}
                {r && !r.empty && r.In ? (
                  <fieldset className="blk ed-have">
                    <legend className="lbl">Уже стоит, в смету не входит</legend>
                    <label>
                      <input type="checkbox" checked={has(l, 'dev')} onChange={e => dispatch({ t: 'lineHave', id: l.id, key: 'dev', on: e.target.checked })} />
                      <span>{r.rcbo ? 'Дифавтомат' : 'Автомат'} группы</span>
                    </label>
                    <label>
                      <input type="checkbox" checked={has(l, 'cab')} onChange={e => dispatch({ t: 'lineHave', id: l.id, key: 'cab', on: e.target.checked })} />
                      <span>Кабель проложен</span>
                    </label>
                  </fieldset>
                ) : null}
              </div>
            </div>
          </div>
        </TabPanel>
        <TabPanel scope="ed" id="meas" cur={cur}>
          <div className="meas">
            <div className="grid3">
              <label className="f">
                <span className="lbl">Петля фаза-нуль, Ом</span>
                <input type="text" inputMode="decimal" min={0} step={0.01} aria-label="Замер петли фаза-нуль, Ом" {...errAttrs(measErr.zs, 'e-mzs-' + l.id)} value={String(l.meas?.zs ?? '')} onChange={e => dispatch({ t: 'lineMeas', id: l.id, field: 'zs', value: e.target.value })} />
                <Err e={measErr.zs} id={'e-mzs-' + l.id} />
              </label>
              <label className="f">
                <span className="lbl">Изоляция, МОм</span>
                <input type="text" inputMode="decimal" min={0} step={0.1} aria-label="Замер сопротивления изоляции, МОм" {...errAttrs(measErr.ins, 'e-mins-' + l.id)} value={String(l.meas?.ins ?? '')} onChange={e => dispatch({ t: 'lineMeas', id: l.id, field: 'ins', value: e.target.value })} />
                <Err e={measErr.ins} id={'e-mins-' + l.id} />
              </label>
              <label className="f">
                <span className="lbl">Ток утечки, мА</span>
                <input type="text" inputMode="decimal" min={0} step={0.1} aria-label="Замер тока утечки, мА" {...errAttrs(measErr.leak, 'e-mleak-' + l.id)} value={String(l.meas?.leak ?? '')} onChange={e => dispatch({ t: 'lineMeas', id: l.id, field: 'leak', value: e.target.value })} />
                <Err e={measErr.leak} id={'e-mleak-' + l.id} />
              </label>
              {r?.rcd && (
                <label className="f">
                  <span className="lbl">УЗО при IΔn, мс</span>
                  <input type="text" inputMode="numeric" min={0} step={1} aria-label="Замер времени отключения УЗО, мс" {...errAttrs(measErr.rcd, 'e-mrcd-' + l.id)} placeholder={'до ' + fmt(r.rcdLim, 0)} value={String(l.meas?.rcd ?? '')} onChange={e => dispatch({ t: 'lineMeas', id: l.id, field: 'rcd', value: e.target.value })} />
                  <Err e={measErr.rcd} id={'e-mrcd-' + l.id} />
                </label>
              )}
            </div>
            <div className="blk">
              <span className="lbl">Фото группы</span>
              <PhotoStrip
                name={'line'}
                line={l.id}
                tags={['before', 'after', 'wall', 'plate', 'meas']}
                total={photos.length}
                photos={photos.filter(ph => ph.line === l.id)}
                onAdd={photo => dispatch({ t: 'photoAdd', photo })}
                onDel={id => dispatch({ t: 'photoDel', id })}
                onNote={(id, value) => dispatch({ t: 'photoNote', id, value })}
                onTraces={(id, traces, ref) => dispatch({ t: 'photoTraces', id, traces, ref })}
              />
            </div>
          </div>
        </TabPanel>
        <TabPanel scope="ed" id="notes" cur={cur}>
          <LineNotes
            key={l.id}
            notes={l.notes ?? []}
            now={now}
            onAdd={text => dispatch({ t: 'noteAdd', line: l.id, text })}
            onToggle={id => dispatch({ t: 'noteToggle', line: l.id, id })}
            onDel={id => dispatch({ t: 'noteDel', line: l.id, id })}
          />
        </TabPanel>
        {r && !r.empty && (
          <TabPanel scope="ed" id="why" cur={cur}>
            <dl className="why-b">
              {whyRows(l, r, a.c).map(w => (
                <div key={w.title} style={{ display: 'contents' }}>
                  <dt>{w.title}</dt>
                  <dd>
                    <span className="w-f">{w.formula}</span>
                    {w.note && <span className="w-n">{w.note}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </TabPanel>
        )}
      </div>
    </section>
  );
}
