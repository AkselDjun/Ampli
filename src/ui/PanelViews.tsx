import { useEffect, useId, useState } from 'react';
import type { ReactNode } from 'react';
import type { Calc } from '../core/types';
import type { MoveCheck } from '../core/panelcard';
import { devCard, devMarks, devName, devNo, findDevs, litParts } from '../core/panelcard';
import { related } from '../core/panelrel';
import { DH, mounting } from '../core/mounting';
import { STATUS } from '../core/norms';
import { plural } from '../core/format';
import { Seg } from './common';
import { Button } from './kit';
import { PanelPane } from './Side';
import { PanelDash } from './PanelDash';
import { MountSvg, WireKey } from './MountView';
import { Schematic, schemHidden, schemY } from './Schematic';
import { ZoomBox, ZoomCtl, clampZoom, usePinch } from './ZoomBox';
import { mediaMatches } from './media';
import '../styles/assembly.css';
import '../styles/buildsteps.css';
import '../styles/panelview.css';

export type PanelView = 'look' | 'mount' | 'scheme';

const VIEWS: [PanelView, string][] = [['look', 'Внешний вид'], ['mount', 'Монтаж'], ['scheme', 'Схема']];
const LOOK_MAX = 2.5;
const MOUNT_PX = 1.05;
const SCHEME_PX = 600;
const HITS = 6;

function Finder({ a, onPick }: { a: Calc; onPick: (i: number) => void }) {
  const id = useId();
  const [q, setQ] = useState('');
  const hits = findDevs(a, q);
  const go = (i: number) => {
    onPick(i);
    setQ('');
  };
  return (
    <div className="pv-find">
      <label className="vh" htmlFor={id}>Найти линию или аппарат</label>
      <input id={id} type="search" value={q} maxLength={60} autoComplete="off" placeholder="Найти: кухня, чайник, 05" onChange={e => setQ(e.target.value)} onKeyDown={e => {
        if (e.key === 'Enter' && hits.length) {
          e.preventDefault();
          go(hits[0]);
        } else if (e.key === 'Escape' && q) {
          e.stopPropagation();
          setQ('');
        }
      }} />
      <p className="vh" role="status">{q.trim() ? (hits.length ? 'Найдено: ' + hits.length + ' ' + plural(hits.length, ['аппарат', 'аппарата', 'аппаратов']) : 'Ничего не нашлось') : ''}</p>
      {q.trim() && (
        <div className="pv-hits">
          {hits.length ? (
            <ul aria-label="Найденные аппараты">
              {hits.slice(0, HITS).map(i => (
                <li key={i}><button type="button" onClick={() => go(i)}><b className="mono">{devNo(a, i) || a.devs[i].label}</b><span>{devName(a, i)}</span>{devNo(a, i) && <small className="mono">{a.devs[i].label}</small>}</button></li>
              ))}
              {hits.length > HITS && <li className="pv-more">{'Ещё ' + (hits.length - HITS) + '. Уточните запрос'}</li>}
            </ul>
          ) : <p>Ничего не нашлось. Попробуйте помещение, прибор или номер группы.</p>}
        </div>
      )}
    </div>
  );
}

function Peek({ a, at, watch }: { a: Calc; at: number; watch: string }) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = document.querySelector('.pd-g');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting && e.boundingClientRect.top > 0));
    io.observe(el);
    return () => io.disconnect();
  }, [watch]);
  if (!away || at < 0) return null;
  const c = devCard(a, at);
  const show = () => document.querySelector('.pd-g')?.scrollIntoView({ block: 'center', behavior: mediaMatches('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth' });
  return (
    <button type="button" className="pv-peek" onClick={show}>
      <b className="mono">{c.no || a.devs[at].label}</b>
      <span>{c.name}</span>
      <small>{[c.no ? a.devs[at].label : '', c.load ? c.load.pct + ' %' : '', c.no || c.status !== 'ok' ? STATUS[c.status] : ''].filter(Boolean).join(', ')}</small>
      <em>К карточке</em>
    </button>
  );
}

export function PanelViews({ a, sel, hot, onHot, onPick, onOpen, onMove, check, onFeed, onBalance }: {
  a: Calc;
  sel: string | null;
  hot: string | null;
  onHot: (id: string | null) => void;
  onPick: (id: string) => void;
  onOpen: (id: string) => void;
  onMove: (id: string, to: string, zone?: string) => void;
  check: (id: string, to: string, zone?: string) => MoveCheck;
  onFeed: () => void;
  onBalance: () => void;
}) {
  const uid = useId();
  const [view, setView] = useState<PanelView>('look');
  const [zoom, setZoom] = useState<Record<PanelView, number | null>>({ look: 1, mount: null, scheme: null });
  const [chain, setChain] = useState(true);
  const [pinned, setPinned] = useState<{ devs: Calc['devs']; i: number } | null>(null);
  const [look, setLook] = useState<HTMLDivElement | null>(null);
  const pin = pinned?.devs === a.devs ? pinned.i : null;
  const at = pin ?? a.devs.findIndex(d => d.lid && d.lid === sel);
  const marks = devMarks(a);
  const [set] = useState<Record<PanelView, (z: number) => void>>(() => ({
    look: z => setZoom(q => ({ ...q, look: Math.min(LOOK_MAX, z) })),
    mount: z => setZoom(q => ({ ...q, mount: z })),
    scheme: z => setZoom(q => ({ ...q, scheme: z }))
  }));
  usePinch(view === 'look' ? look : null, zoom.look ?? 1, set.look, LOOK_MAX);
  const pickAt = (i: number) => {
    const lid = a.devs[i]?.lid;
    if (lid) {
      setPinned(null);
      onPick(lid);
    } else setPinned({ devs: a.devs, i });
  };
  const dash = <PanelDash a={a} at={at} onAt={pickAt} onOpen={onOpen} onFeed={onFeed} onBalance={onBalance} />;
  const m = view === 'mount' ? mounting(a) : null;
  const on = m && at >= 0 && chain ? litParts(a, m, at) : null;
  const rel = view === 'scheme' && at >= 0 && chain ? related(a.devs, at, a.rows.map(x => x.l.id)) : null;
  const hidden = view === 'scheme' ? schemHidden(a) : [];
  const box = m && at >= 0 ? m.devs[at] : null;
  const say = at >= 0 ? '. Выбран аппарат: ' + (devNo(a, at) + ' ' + devName(a, at)).trim() : '';
  const drawing = (body: ReactNode, foot: ReactNode) => (
    <section className="box pane-panel" aria-label={view === 'mount' ? 'Монтажная схема щитка' : 'Однолинейная схема щитка'}>
      <div className="box-h">
        <h2>{view === 'mount' ? 'Монтаж' : 'Однолинейная схема'}</h2>
        <Button size="sm" className="pp-mode" aria-pressed={chain} onClick={() => setChain(!chain)}>Выделить цепь</Button>
      </div>
      <div className="pp-body">{body}</div>
      {dash}
      <div className="pp-foot">{foot}</div>
    </section>
  );
  return (
    <div className="pv" data-view={view}>
      <div className="pv-bar">
        <Seg<PanelView> name={uid + 'v'} label="Вид щитка" value={view} items={VIEWS} onChange={setView} />
        <Finder a={a} onPick={pickAt} />
        <ZoomCtl z={zoom[view] ?? 1} max={view === 'look' ? LOOK_MAX : undefined} onZoom={z => set[view](clampZoom(z))} />
      </div>
      {view === 'look' && (
        <div ref={setLook} className="pv-look">
          <PanelPane a={a} marks={marks} zoom={zoom.look ?? 1} pin={pin} onPin={i => setPinned(i === null ? null : { devs: a.devs, i })} check={check} sel={sel} hot={hot} onHot={onHot} onPick={id => { setPinned(null); onPick(id); }} onMove={onMove} zones aside={dash} />
        </div>
      )}
      {view === 'mount' && m && drawing(
        <ZoomBox label="Монтажная схема, прокручивается" z={zoom.mount} min={m.w * MOUNT_PX} onZoom={set.mount} onDev={pickAt} focus={box ? { key: at + ':' + a.devs.length, x: (box.x + box.w / 2) / m.w, y: (box.y + DH / 2) / m.h } : null}>
          <MountSvg m={m} marks={marks} title={'Монтажная схема щитка' + say} st={k => {
            if (k === 'dev:' + at) return 'new';
            return !on || k === 'plate' || k.startsWith('rail:') || on.has(k) || k.startsWith('hole:') ? 'on' : 'done';
          }} />
        </ZoomBox>,
        <WireKey three={a.c.supply === 3} />
      )}
      {view === 'scheme' && drawing(
        <ZoomBox label="Однолинейная схема, прокручивается" z={zoom.scheme} min={SCHEME_PX} onZoom={set.scheme} onDev={pickAt} focus={at >= 0 ? { key: at + ':' + a.devs.length, x: 0, y: schemY(a, at) } : null}>
          <Schematic a={a} live={{ sel: at, lit: rel, marks }} />
        </ZoomBox>,
        hidden.length > 0 && (
          <div className="pv-hid">
            <span>Цепи управления на схеме не показаны:</span>
            {hidden.map(i => <button key={i} type="button" className="chip" aria-pressed={i === at} onClick={() => pickAt(i)}>{devName(a, i)}</button>)}
          </div>
        )
      )}
      <Peek a={a} at={at} watch={view} />
    </div>
  );
}
