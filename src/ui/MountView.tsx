import type { Calc } from '../core/types';
import type { Core } from '../core/assembly';
import type { MDev, MTag, Mount } from '../core/mounting';
import type { PartState } from '../core/buildsteps';
import { MOD, PINY, mounting } from '../core/mounting';
import { fs } from '../core/format';
import { Tip } from './common';
import { useId } from 'react';

const CLS: Record<Core, string> = { L: 'w-l1', L1: 'w-l1', L2: 'w-l2', L3: 'w-l3', N: 'w-n', PE: 'w-pe' };

type Pt = [number, number];

const clean = (pts: Pt[]): Pt[] => pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);

function path(raw: Pt[]): string {
  const pts = clean(raw);
  let d = 'M' + pts[0][0] + ' ' + pts[0][1];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    const a = Math.hypot(x - px, y - py);
    const b = Math.hypot(nx - x, ny - y);
    const r = Math.min(4, a / 2, b / 2);
    d += 'L' + (x - (x - px) / a * r) + ' ' + (y - (y - py) / a * r) + 'Q' + x + ' ' + y + ' ' + (x + (nx - x) / b * r) + ' ' + (y + (ny - y) / b * r);
  }
  const [lx, ly] = pts[pts.length - 1];
  return d + 'L' + lx + ' ' + ly;
}

const cls = (base: string, st: PartState): string => base + (st === 'on' ? '' : ' ps-' + st);

function Tag({ t, st = 'on' }: { t: MTag; st?: PartState }) {
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h / 2;
  return (
    <g className={cls('mnt-tag', st)}>
      <rect x={t.x} y={t.y} width={t.w} height={t.h} rx={Math.min(5, t.w / 2)} />
      <text x={cx} y={cy} transform={'rotate(-90 ' + cx + ' ' + cy + ')'} textAnchor="middle" dominantBaseline="central">{t.cable || t.g}</text>
    </g>
  );
}

function Screw({ x, y }: { x: number; y: number }) {
  return (
    <g className="mnt-screw">
      <circle cx={x} cy={y} r={3.2} />
      <path d={'M' + (x - 2) + ' ' + (y + 1.2) + 'L' + (x + 2) + ' ' + (y - 1.2)} />
    </g>
  );
}

function Device({ d, st = 'on' }: { d: MDev; st?: PartState }) {
  const mods = Math.max(1, Math.round(d.w / MOD));
  const cx = d.x + d.w / 2;
  const lw = mods > 1 ? d.w - 12 : 7;
  return (
    <g className={cls('mnt-dev k-' + d.kind, st)}>
      <title>{d.title}</title>
      <rect className="mnt-body" x={d.x + 1} y={d.y} width={d.w - 2} height={d.h} rx={3} />
      <rect className="mnt-term" x={d.x + 2.5} y={d.y + 1.5} width={d.w - 5} height={PINY * 2 - 1} rx={1.5} />
      <rect className="mnt-term" x={d.x + 2.5} y={d.y + d.h - PINY * 2 - 0.5} width={d.w - 5} height={PINY * 2 - 1} rx={1.5} />
      {Array.from({ length: mods - 1 }, (_, k) => <path key={k} className="mnt-pole" d={'M' + (d.x + (k + 1) * MOD) + ' ' + (d.y + PINY * 2 + 2) + 'V' + (d.y + d.h - PINY * 2 - 2)} />)}
      <text className="mnt-lb" x={cx} y={d.y + 25} textAnchor="middle" fontSize={9} fontWeight={600}>{d.label}</text>
      <rect className="mnt-lv" x={cx - lw / 2} y={d.y + 31} width={lw} height={14} rx={1.5} />
      {(d.kind === 'uzo' || d.kind === 'rcd') && <rect className="mnt-test" x={d.x + d.w - 9} y={d.y + 15} width={5} height={5} rx={1} />}
      <text className="mnt-sb" x={cx} y={d.y + d.h - 17} textAnchor="middle" fontSize={7}>{d.sub}</text>
    </g>
  );
}

type StateOf = (key: string) => PartState;

const always: StateOf = () => 'on';

export function MountSvg({ m, title, st = always, wide, view }: { m: Mount; title: string; st?: StateOf; wide?: boolean; view?: [number, number, number, number] }) {
  const id = useId();
  const devSt = m.devs.map((_, i) => st('dev:' + i));
  const busSt = m.buses.map((_, i) => st('bus:' + i));
  const wireSt = m.wires.map((_, i) => st('wire:' + i));
  const screws: { p: Pt; s: PartState }[] = [
    ...m.devs.flatMap((d, i) => [...d.top.map(p => [p.x, d.y + PINY] as Pt), ...d.bot.map(p => [p.x, d.y + d.h - PINY] as Pt)].map(p => ({ p, s: devSt[i] }))),
    ...m.buses.flatMap((b, i) => b.holes.map(h => ({ p: [h.x, b.y] as Pt, s: busSt[i] })))
  ].filter(o => o.s !== 'hide');
  const at = new Set(screws.map(({ p }) => p[0] + ',' + p[1]));
  const ends = m.wires.flatMap((w, wi) => {
    if (wireSt[wi] === 'hide') return [];
    const p = clean(w.pts);
    const out: { x: number; y: number; dir: number; s: PartState }[] = [];
    const tip = (e: Pt, n: Pt) => {
      if (at.has(e[0] + ',' + e[1]) && e[0] === n[0]) out.push({ x: e[0], y: e[1], dir: Math.sign(n[1] - e[1]), s: wireSt[wi] });
    };
    if (p.length > 1) {
      tip(p[0], p[1]);
      tip(p[p.length - 1], p[p.length - 2]);
    }
    return out;
  });
  const show = (s: PartState) => s !== 'hide';
  const focusHoles = m.buses.flatMap((b, bi) => b.holes.map((h, hi) => ({ h, b, s: st('hole:' + bi + ':' + hi) }))).filter(o => o.s === 'focus');
  const ring = (key: string, x: number, y: number, w: number, h: number, s: PartState) => (s === 'new' || s === 'focus') && <rect key={key} className={'mnt-ring ps-' + s} x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={5} />;
  return (
    <svg className="mnt" viewBox={(view ?? [0, 0, m.w, m.h]).join(' ')} style={{ minWidth: wide ? Math.round(m.w * 1.3) + 'px' : undefined }} role="img" aria-labelledby={id} fontSize={8}>
      <title id={id}>{title}</title>
      {show(st('plate')) && <rect className={cls('mnt-plate', st('plate'))} x={2} y={2} width={m.w - 4} height={m.h - 4} rx={10} />}
      {m.rails.map((r, i) => show(st('rail:' + i)) && (
        <g key={i} className={cls('mnt-rail', st('rail:' + i))}>
          <rect x={r.x} y={r.y} width={r.w} height={18} rx={1} />
          <rect className="mnt-rail-f" x={r.x} y={r.y + 5} width={r.w} height={8} />
          {Array.from({ length: Math.floor(r.w / 12) }, (_, k) => <rect key={k} className="mnt-slot" x={r.x + 3 + k * 12} y={r.y + 8} width={6} height={2} rx={1} />)}
        </g>
      ))}
      {m.rails.map((r, i) => ring('rl' + i, r.x, r.y, r.w, 18, st('rail:' + i)))}
      {m.devs.map((d, i) => ring('r' + i, d.x, d.y, d.w, d.h, devSt[i]))}
      {m.combs.map((c, i) => ring('c' + i, c.x, c.y - 12, c.w, 18, st('comb:' + i)))}
      {m.devs.map((d, i) => show(devSt[i]) && <Device key={i} d={d} st={devSt[i]} />)}
      {m.buses.map((b, i) => ring('b' + i, b.x, b.y - 6, b.w, 12, busSt[i]))}
      {m.buses.map((b, i) => show(busSt[i]) && (
        <g key={b.name} className={cls('mnt-bus k-' + b.kind, busSt[i])}>
          <rect className="mnt-bus-bar" x={b.x + 4} y={b.y - 3} width={b.w - 8} height={6} rx={1} />
          <rect className="mnt-bus-ins" x={b.x} y={b.y - 5} width={6} height={10} rx={1.5} />
          <rect className="mnt-bus-ins" x={b.x + b.w - 6} y={b.y - 5} width={6} height={10} rx={1.5} />
          {b.holes.map((h, k) => h.label && <text key={k} className="mnt-hl" fontSize={7} x={h.x} y={b.y + 8} transform={'rotate(90 ' + h.x + ' ' + (b.y + 8) + ')'} dominantBaseline="central">{h.label}</text>)}
          <text className="mnt-bn" x={b.x} y={b.y + 46}>{b.name} · {b.size} отв.</text>
        </g>
      ))}
      <g className="mnt-wires">
        {m.wires.map((w, i) => {
          if (!show(wireSt[i])) return null;
          const d = path(w.pts);
          return (
            <g key={i} className={cls('mnt-w', wireSt[i])}>
              <path className="mnt-case" d={d} />
              {w.c === 'PE' ? (
                <>
                  <path className="w-pe-a" d={d} />
                  <path className="w-pe-b" d={d} />
                </>
              ) : <path className={CLS[w.c]} d={d} />}
            </g>
          );
        })}
      </g>
      {m.combs.map((c, i) => {
        const s = st('comb:' + i);
        return show(s) && (
          <g key={i} className={cls('mnt-comb', s)}>
            {c.teeth.map((t, k) => <path key={k} className="mnt-tooth" d={'M' + t.x + ' ' + c.y + 'V' + (c.y + 5 + PINY)} />)}
            {c.cores.map((k, j) => <rect key={k} className={'mnt-bar ' + CLS[k]} x={c.x} y={c.y - (j + 1) * 2.6} width={c.w} height={2.2} rx={0.6} />)}
          </g>
        );
      })}
      {ends.map((e, i) => <rect key={i} className={cls('mnt-fer', e.s)} x={e.x - 1.7} y={e.dir > 0 ? e.y : e.y - 7} width={3.4} height={7} rx={0.8} />)}
      {screws.map(({ p: [x, y], s }, i) => <g key={i} className={s === 'on' || s === 'focus' || s === 'new' ? undefined : 'ps-' + s}><Screw x={x} y={y} /></g>)}
      {focusHoles.map(({ h, b }, i) => <circle key={i} className="mnt-ring ps-focus" cx={h.x} cy={b.y} r={6} />)}
      {m.input && show(st('input')) && <Tag t={m.input} st={st('input')} />}
      {m.input && ring('in', m.input.x, m.input.y, m.input.w, m.input.h, st('input'))}
      {m.tags.map(t => show(st('tag:' + t.g)) && <Tag key={t.g} t={t} st={st('tag:' + t.g)} />)}
      {m.tags.map(t => ring('t' + t.g, t.x, t.y, t.w, t.h, st('tag:' + t.g)))}
      {m.devs.map((d, i) => {
        const s = st('mark:' + i);
        if (!d.g || !show(s)) return null;
        const w = Math.max(14, d.w - 4);
        return (
          <g key={'m' + i} className={cls('mnt-mark', s)}>
            <rect x={d.x + d.w / 2 - w / 2} y={d.y + d.h + 1} width={w} height={8} rx={1.5} />
            <text x={d.x + d.w / 2} y={d.y + d.h + 5} textAnchor="middle" dominantBaseline="central" fontSize={6}>{d.g}</text>
          </g>
        );
      })}
      {m.wires.map((w, i) => w.s && w.lx !== undefined && show(wireSt[i]) && (
        <text key={i} className={cls('mnt-s', wireSt[i])} x={w.lx} y={w.ly} textAnchor="middle">{fs(w.s)} мм²</text>
      ))}
      {m.input && show(st('input')) && <text className={cls('mnt-cap', st('input'))} x={m.input.x + m.input.w + 6} y={m.input.y + 12}>Кабель ввода</text>}
    </svg>
  );
}

export function WireKey({ three }: { three: boolean }) {
  return (
    <ul className="mnt-key" aria-label="Цвета жил по ГОСТ 33542-2015">
      {(three ? [['l1', 'L1 коричневый'], ['l2', 'L2 чёрный'], ['l3', 'L3 серый']] : [['l1', 'L коричневый']]).concat([['n', 'N синий'], ['pe', 'PE жёлто-зелёный']]).map(([k, t]) => (
        <li key={k}><i className={'asm-sw sw-' + k} aria-hidden="true" />{t}</li>
      ))}
    </ul>
  );
}

export function MountView({ a, print }: { a: Calc; print?: boolean }) {
  const m = mounting(a);
  if (!m) return null;
  const svg = <MountSvg m={m} wide={!print} title={'Монтажная схема щитка: ' + m.devs.length + ' аппаратов на ' + m.rails.length + ' DIN-рейках, шины N и PE, провода фаз, нуля и защитного проводника'} />;
  return (
    <>
      <h3 className="sec-t">Монтажная схема{!print && <Tip label="О монтажной схеме">Аппараты стоят на рейках так, как на щитке. Перемычки подписаны сечением, жилы кабеля группы подписаны на бирке под автоматом, N и PE группы идут тем же сечением на свои шины.</Tip>}</h3>
      {print && <p className="muted">Аппараты стоят на рейках так, как на щитке. Перемычки подписаны сечением, жилы кабеля группы подписаны на бирке под автоматом, N и PE группы идут тем же сечением на свои шины.</p>}
      {!print && <p className="muted schem-hint">Схема шире экрана: листайте её вбок или поверните телефон.</p>}
      {print ? <div className="mnt-wrap">{svg}</div> : <div className="mnt-wrap" role="region" aria-label="Монтажная схема, прокручивается" tabIndex={0}>{svg}</div>}
      <WireKey three={a.c.supply === 3} />
    </>
  );
}
