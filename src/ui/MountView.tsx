import type { Calc } from '../core/types';
import type { Core } from '../core/assembly';
import type { MBox, MDev, MTag, Mount } from '../core/mounting';
import type { PartState } from '../core/buildsteps';
import { DH, FRAME, MOD, PINY, mountSheets, mounting } from '../core/mounting';
import { fs } from '../core/format';
import { Tip } from './common';
import { FaceArt } from './DevFace';
import { MarkGlyph, markAt } from './DevMark';
import type { Mark } from '../core/panelcard';
import { inPoles } from '../core/protection';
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

const thick = (S: number): number => Math.round((0.75 + 0.42 * Math.sqrt(S)) * 100) / 100;

function rows(name: string, room: number, max: number): string[] {
  const out: string[] = [];
  let left = name.trim().split(/\s+/);
  while (left.length && out.length < max) {
    if (left[0].length > room && out.length < max - 1) {
      out.push(left[0].slice(0, room - 1) + '-');
      left = [left[0].slice(room - 1), ...left.slice(1)];
      continue;
    }
    let line = left[0];
    let k = 1;
    while (k < left.length && (line + ' ' + left[k]).length <= room) line += ' ' + left[k++];
    left = left.slice(k);
    const cut = line.length > room || (out.length === max - 1 && left.length > 0);
    out.push(cut ? line.slice(0, room - 1).trimEnd() + '…' : line);
  }
  return out;
}

function Tag({ t, st = 'on' }: { t: MTag; st?: PartState }) {
  const wide = t.w > 30;
  const cx = t.x + t.w / 2;
  if (wide) {
    return (
      <g className={cls('mnt-tag', st)} data-tag={t.g}>
        <rect x={t.x} y={t.y} width={t.w} height={t.h} rx={1.2} />
        {rows(t.name, Math.floor(t.w / 3.4), 3).map((x, i) => <text key={i} x={cx} y={t.y + 9 + i * 7} textAnchor="middle" fontSize={5.6}>{x}</text>)}
        <text className="mnt-tag-s" x={cx} y={t.y + t.h - 6} textAnchor="middle" fontSize={6.4}>{t.cable}</text>
      </g>
    );
  }
  const names = rows(t.name, 12, 2);
  const at = (dx: number) => 'translate(' + (cx + dx) + ' ' + (t.y + t.h - 14) + ') rotate(-90)';
  return (
    <g className={cls('mnt-tag', st)} data-tag={t.g}>
      <rect x={t.x} y={t.y} width={t.w} height={t.h} rx={1.2} />
      {names.map((x, i) => <text key={i} transform={at(names.length > 1 ? (i ? 5.6 : -1.4) : 2)} fontSize={5.4}>{x}</text>)}
      <text className="mnt-tag-s" x={cx} y={t.y + t.h - 4} textAnchor="middle" fontSize={5.4} textLength={t.cable.length > 5 ? t.w - 2 : undefined} lengthAdjust="spacingAndGlyphs">{t.cable}</text>
    </g>
  );
}

function Plate({ d, text, base, st = 'on' }: { d: MDev; text: string; base: string; st?: PartState }) {
  const room = Math.floor((d.w - 3) / 3.3);
  return (
    <g className={cls(base, st)}>
      <rect x={d.x + 1} y={d.my} width={d.w - 2} height={11} rx={1.2} />
      <text x={d.x + d.w / 2} y={d.my + 7.8} textAnchor="middle" fontSize={d.g ? 7 : 5.8}>{text.length > room ? text.slice(0, room - 1) + '…' : text}</text>
    </g>
  );
}

function Device({ d, i, three, st = 'on', mark }: { d: MDev; i: number; three: boolean; st?: PartState; mark?: Mark }) {
  const sub = d.kind === 'in' ? inPoles({ supply: three ? 3 : 1 }) : d.kind === 'mcb' ? '' : d.kind === 'rcd' ? (d.d.ma ?? '') + 'мА' : d.sub;
  return (
    <g className={cls('mnt-dev k-' + d.kind, st)} data-dev={i}>
      <title>{d.title}</title>
      <rect className="mnt-sh" x={d.x + 1.4} y={d.y + 2.6} width={d.w} height={d.h} rx={2} />
      <g transform={'translate(' + d.x + ' ' + d.y + ')'}><FaceArt d={d.d} sub={sub} dead={false} ty={d.ty} icu={d.icu} />{mark && <MarkGlyph mark={mark} {...markAt(d.d.mod)} />}</g>
    </g>
  );
}

function Box({ b, id }: { b: MBox; id: string }) {
  const { x, y, w, h, door } = b;
  const hinge = (k: number) => <rect key={k} className="mnt-hinge" x={x - 4} y={y + h * k - 11} width={7} height={22} rx={1.8} />;
  return (
    <>
      <path className="mnt-door" d={'M' + (x + 1) + ' ' + (y + 3) + 'L' + (x - door) + ' ' + (y - 0) + 'V' + (y + h) + 'L' + (x + 1) + ' ' + (y + h - 3) + 'Z'} />
      <path className="mnt-door-in" d={'M' + (x - 6) + ' ' + (y + 11) + 'L' + (x - door + 6) + ' ' + (y + 9) + 'V' + (y + h - 9) + 'L' + (x - 6) + ' ' + (y + h - 11) + 'Z'} />
      <rect className="mnt-lock" x={x - door + 2} y={y + h / 2 - 16} width={3} height={32} rx={1.5} />
      {[0.15, 0.85].map(hinge)}
      <rect className="mnt-frame" x={x} y={y} width={w} height={h} rx={5} fill={'url(#' + id + 'f)'} />
      <rect className="mnt-plate" x={x + FRAME} y={y + FRAME} width={w - FRAME * 2} height={h - FRAME * 2} rx={2} fill={'url(#' + id + 'b)'} />
      <path className="mnt-inset" d={'M' + (x + FRAME + 1.5) + ' ' + (y + h - FRAME) + 'V' + (y + FRAME + 1.5) + 'H' + (x + w - FRAME)} />
    </>
  );
}

function Glands({ b }: { b: MBox }) {
  return b.glands.map((g, i) => <rect key={i} className="mnt-gland" x={g.x} y={b.y - 1} width={g.w} height={FRAME + 3} rx={2.4} />);
}

type StateOf = (key: string) => PartState;

const always: StateOf = () => 'on';

export function MountSvg({ m, title, st = always, wide, view, marks }: { marks?: readonly Mark[]; m: Mount; title: string; st?: StateOf; wide?: boolean; view?: [number, number, number, number] }) {
  const id = useId();
  const uid = 'mnt' + id.replace(/[^a-zA-Z0-9]/g, '');
  const three = m.wires.some(w => w.c === 'L2');
  const devSt = m.devs.map((_, i) => st('dev:' + i));
  const busSt = m.buses.map((_, i) => st('bus:' + i));
  const wireSt = m.wires.map((_, i) => st('wire:' + i));
  const show = (s: PartState) => s !== 'hide';
  const pins = new Map<string, number>();
  m.devs.forEach((d, i) => {
    if (!show(devSt[i])) return;
    d.top.forEach(p => pins.set(p.x + ',' + (d.y + PINY), d.y - 6));
    d.bot.forEach(p => pins.set(p.x + ',' + (d.y + DH - PINY), d.y + DH));
  });
  const ends = m.wires.flatMap((w, wi) => {
    if (!show(wireSt[wi])) return [];
    return [w.pts[0], w.pts[w.pts.length - 1]].flatMap(p => {
      const y = pins.get(p[0] + ',' + p[1]);
      return y === undefined ? [] : [{ x: p[0], y, s: wireSt[wi] }];
    });
  });
  const focusHoles = m.buses.flatMap((b, bi) => b.holes.map((h, hi) => ({ h, b, s: st('hole:' + bi + ':' + hi) }))).filter(o => o.s === 'focus');
  const ring = (key: string, x: number, y: number, w: number, h: number, s: PartState) => (s === 'new' || s === 'focus') && <rect key={key} className={'mnt-ring ps-' + s} x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={5} />;
  return (
    <svg className="mnt" viewBox={(view ?? [0, 0, m.w, m.h]).join(' ')} style={{ minWidth: wide ? Math.round(m.w * 1.3) + 'px' : undefined }} role="img" aria-labelledby={id} fontSize={8}>
      <title id={id}>{title}</title>
      <defs>
        <linearGradient id={uid + 'f'} x1="0" y1="0" x2="1" y2="1"><stop className="mnt-g1" offset="0" /><stop className="mnt-g2" offset="1" /></linearGradient>
        <linearGradient id={uid + 'b'} x1="0" y1="0" x2="0" y2="1"><stop className="mnt-g3" offset="0" /><stop className="mnt-g4" offset="1" /></linearGradient>
        <linearGradient id={uid + 'r'} x1="0" y1="0" x2="0" y2="1"><stop className="mnt-r1" offset="0" /><stop className="mnt-r2" offset=".14" /><stop className="mnt-r1" offset=".24" /><stop className="mnt-r1" offset=".72" /><stop className="mnt-r2" offset=".88" /><stop className="mnt-r1" offset="1" /></linearGradient>
      </defs>
      {show(st('plate')) && <g className={cls('mnt-box', st('plate'))}>{m.boxes.map((b, i) => <Box key={i} b={b} id={uid} />)}</g>}
      {m.rails.map((r, i) => show(st('rail:' + i)) && (
        <g key={i} className={cls('mnt-rail', st('rail:' + i))}>
          <rect x={r.x} y={r.y} width={r.w} height={35} rx={1} fill={'url(#' + uid + 'r)'} />
          {Array.from({ length: Math.floor((r.w - 6) / MOD) }, (_, k) => <rect key={k} className="mnt-slot" x={r.x + 9 + k * MOD} y={r.y + 15} width={9} height={5} rx={2.5} />)}
        </g>
      ))}
      {m.sheaths.map(s => show(st('tag:' + s.g)) && <path key={s.g} className={cls('mnt-sheath', st('tag:' + s.g))} d={'M' + s.x + ' ' + s.y + 'v' + s.h} />)}
      <g className="mnt-wires">
        {m.wires.map((w, i) => {
          if (!show(wireSt[i])) return null;
          const d = path(w.pts);
          const t = thick(w.sq);
          return (
            <g key={i} className={cls('mnt-w', wireSt[i])}>
              <path className="mnt-case" d={d} strokeWidth={t + 0.7} />
              {w.c === 'PE' ? (
                <>
                  <path className="w-pe-a" d={d} strokeWidth={t} />
                  <path className="w-pe-b" d={d} strokeWidth={t} />
                </>
              ) : <path className={CLS[w.c]} d={d} strokeWidth={t} />}
            </g>
          );
        })}
      </g>
      {ends.map((e, i) => <rect key={i} className={cls('mnt-fer', e.s)} x={e.x - 1.5} y={e.y} width={3} height={6} rx={0.6} />)}
      {m.combs.map((c, i) => {
        const s = st('comb:' + i);
        return show(s) && (
          <g key={i} className={cls('mnt-comb', s)}>
            {c.teeth.map((t, k) => <path key={k} className="mnt-tooth" d={'M' + t.x + ' ' + (c.y - 2) + 'V' + (c.y + 4)} />)}
            <rect className="mnt-comb-b" x={c.x} y={c.y - 7.6} width={c.w} height={6.4} rx={1} />
            {c.cores.map((k, j) => <rect key={k} className={'mnt-bar ' + CLS[k]} x={c.x + 1.5} y={c.y - 6.8 + j * 4.8 / c.cores.length} width={c.w - 3} height={Math.min(2.2, 4 / c.cores.length)} rx={0.4} />)}
          </g>
        );
      })}
      {m.devs.map((d, i) => show(devSt[i]) && <Device key={i} i={i} d={d} three={three} st={devSt[i]} mark={marks?.[i]} />)}
      {m.buses.map((b, i) => show(busSt[i]) && (
        <g key={b.name} className={cls('mnt-bus k-' + b.kind, busSt[i])}>
          <rect className="mnt-bus-ins" x={b.x} y={b.y - 5} width={7} height={10} rx={1.5} />
          <rect className="mnt-bus-ins" x={b.holes[b.holes.length - 1].x + 3.5} y={b.y - 5} width={7} height={10} rx={1.5} />
          <rect className="mnt-bus-bar" x={b.x + 5} y={b.y - 3.4} width={b.holes.length * 7 + 4} height={6.8} rx={0.8} />
          {b.holes.map((h, k) => <circle key={k} className={'mnt-hole' + (h.label ? ' used' : '')} cx={h.x} cy={b.y} r={2.1} />)}
          {b.holes.map((h, k) => h.label && <text key={k} className="mnt-hl" fontSize={5.4} x={h.x} y={b.y + 7} transform={'rotate(90 ' + h.x + ' ' + (b.y + 7) + ')'} dominantBaseline="central">{h.label}</text>)}
          <text className="mnt-bn" x={b.x} y={b.y + 31} fontSize={6.6}>{b.name} · {b.size} отв.</text>
        </g>
      ))}
      {m.input && show(st('input')) && (
        <g className={cls('mnt-in', st('input'))}>
          <rect className="mnt-in-c" x={m.input.x} y={m.input.y - 2} width={m.input.w} height={m.input.h + 2} rx={2} />
          <text x={m.input.x + m.input.w / 2} y={m.input.y + 13} textAnchor="middle" fontSize={7}>{m.input.cable || m.input.g}</text>
        </g>
      )}
      {show(st('plate')) && <g className={cls('mnt-box', st('plate'))}>{m.boxes.map((b, i) => <Glands key={i} b={b} />)}</g>}
      {m.devs.map((d, i) => {
        if (d.g) {
          const s = st('mark:' + i);
          return show(s) && <Plate key={'m' + i} d={d} text={d.g} base="mnt-mark" st={s} />;
        }
        return d.cap && show(devSt[i]) && <Plate key={'m' + i} d={d} text={d.cap} base="mnt-mark" st={devSt[i]} />;
      })}
      {m.tags.map(t => show(st('tag:' + t.g)) && <Tag key={t.g} t={t} st={st('tag:' + t.g)} />)}
      {m.rails.map((r, i) => ring('rl' + i, r.x, r.y, r.w, 35, st('rail:' + i)))}
      {m.devs.map((d, i) => ring('r' + i, d.x, d.y, d.w, d.h, devSt[i]))}
      {m.combs.map((c, i) => ring('c' + i, c.x, c.y - 8, c.w, 12, st('comb:' + i)))}
      {m.buses.map((b, i) => ring('b' + i, b.x, b.y - 6, b.w, 12, busSt[i]))}
      {m.input && ring('in', m.input.x, m.input.y, m.input.w, m.input.h, st('input'))}
      {m.tags.map(t => ring('t' + t.g, t.x, t.y, t.w, t.h, st('tag:' + t.g)))}
      {focusHoles.map(({ h, b }, i) => <circle key={i} className="mnt-ring ps-focus" cx={h.x} cy={b.y} r={5} />)}
      {m.wires.map((w, i) => w.s && w.lx !== undefined && show(wireSt[i]) && (
        <text key={i} className={cls('mnt-s', wireSt[i])} x={w.lx} y={w.ly} textAnchor="middle" fontSize={6}>{fs(w.s)} мм²</text>
      ))}
      {m.input && show(st('input')) && <text className={cls('mnt-cap', st('input'))} x={m.input.x + m.input.w + 8} y={m.input.y + 13} fontSize={7}>{m.input.name}</text>}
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

const ABOUT = 'Аппараты стоят на рейках так, как на щитке. Перемычки подписаны сечением, под автоматом указаны группа и её кабель, N и PE группы идут тем же сечением на свои шины. Чем больше сечение, тем толще провод на рисунке.';

export function MountView({ a, print }: { a: Calc; print?: boolean }) {
  const m = mounting(a);
  if (!m) return null;
  const title = 'Монтажная схема щитка: ' + m.devs.length + ' аппаратов на ' + m.rails.length + ' DIN-рейках, шины N и PE, провода фаз, нуля и защитного проводника';
  const views = print ? mountSheets(m) : [];
  return (
    <>
      <h3 className="sec-t">Монтажная схема{!print && <Tip label="О монтажной схеме">{ABOUT}</Tip>}</h3>
      {print && <p className="muted">{ABOUT}</p>}
      {!print && <p className="muted schem-hint">Схема шире экрана: листайте её вбок или поверните телефон.</p>}
      {print ? views.map((v, i) => (
        <figure key={i} className="mnt-wrap mnt-page">
          {views.length > 1 && <figcaption>{'Монтажная схема, часть ' + (i + 1) + ' из ' + views.length}</figcaption>}
          <MountSvg m={m} title={title} view={v} />
        </figure>
      )) : <div className="mnt-wrap" role="region" aria-label="Монтажная схема, прокручивается" tabIndex={0}><MountSvg m={m} wide title={title} /></div>}
      <WireKey three={a.c.supply === 3} />
    </>
  );
}
