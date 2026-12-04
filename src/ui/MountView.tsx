import type { Calc } from '../core/types';
import type { Core } from '../core/assembly';
import type { MTag, MWire } from '../core/mounting';
import { mounting } from '../core/mounting';
import { fs } from '../core/format';
import { useId } from 'react';

const CLS: Record<Core, string> = { L: 'w-l1', L1: 'w-l1', L2: 'w-l2', L3: 'w-l3', N: 'w-n', PE: 'w-pe' };

const path = (w: MWire): string => w.pts.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('');

function Tag({ t, cls }: { t: MTag; cls: string }) {
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h / 2;
  return (
    <g className={cls}>
      <rect x={t.x} y={t.y} width={t.w} height={t.h} rx={3} />
      <text x={cx} y={cy} transform={'rotate(-90 ' + cx + ' ' + cy + ')'} textAnchor="middle" dominantBaseline="central">{t.cable || t.g}</text>
    </g>
  );
}

export function MountView({ a, print }: { a: Calc; print?: boolean }) {
  const id = useId();
  const m = mounting(a);
  if (!m) return null;
  const svg = (
    <svg className="mnt" viewBox={'0 0 ' + m.w + ' ' + m.h} style={{ minWidth: print ? undefined : Math.round(m.w * 1.3) + 'px' }} role="img" aria-labelledby={id} fontSize={8}>
      <title id={id}>Монтажная схема щитка: {m.devs.length} аппаратов на {m.rails.length} DIN-рейках, шины N и PE, провода фаз, нуля и защитного проводника</title>
      {m.rails.map((r, i) => <rect key={i} className="mnt-rail" x={r.x} y={r.y} width={r.w} height={10} rx={1} />)}
      {m.devs.map((d, i) => (
        <g key={i} className={'mnt-dev k-' + d.kind}>
          <title>{d.title}</title>
          <rect x={d.x + 1} y={d.y} width={d.w - 2} height={d.h} rx={3} />
          <text className="mnt-lb" fontSize={9} fontWeight={600} x={d.x + d.w / 2} y={d.y + d.h / 2 - 4} textAnchor="middle">{d.label}</text>
          <text className="mnt-sb" x={d.x + d.w / 2} y={d.y + d.h / 2 + 9} textAnchor="middle">{d.sub}</text>
          {d.top.map((p, k) => <circle key={'t' + k} className="mnt-pin" cx={p.x} cy={d.y} r={1.8} />)}
          {d.bot.map((p, k) => <circle key={'b' + k} className="mnt-pin" cx={p.x} cy={d.y + d.h} r={1.8} />)}
        </g>
      ))}
      <g className="mnt-wires" fill="none">
        {m.wires.map((w, i) => w.c === 'PE' ? (
          <g key={i} className="w-pe">
            <path className="w-pe-a" d={path(w)} />
            <path className="w-pe-b" d={path(w)} />
          </g>
        ) : <path key={i} className={CLS[w.c]} d={path(w)} />)}
      </g>
      {m.combs.map((c, i) => (
        <g key={i} className="mnt-comb">
          {c.teeth.map((t, k) => <path key={k} className={CLS[t.c]} d={'M' + t.x + ' ' + c.y + 'V' + (c.y + 9)} />)}
          {c.cores.map((k, j) => <rect key={k} className={'mnt-bar ' + CLS[k]} x={c.x} y={c.y - (j + 1) * 2.6} width={c.w} height={2.2} />)}
        </g>
      ))}
      {m.input && <Tag t={m.input} cls="mnt-tag mnt-in" />}
      {m.tags.map(t => <Tag key={t.g} t={t} cls="mnt-tag" />)}
      {m.wires.filter(w => w.s && w.lx !== undefined).map((w, i) => (
        <text key={i} className="mnt-s" x={w.lx} y={w.ly} textAnchor="middle">{fs(w.s as number)} мм²</text>
      ))}
      {m.input && <text className="mnt-cap" x={m.input.x + m.input.w + 6} y={m.input.y + 12}>Кабель ввода</text>}
      {m.buses.map(b => (
        <g key={b.name} className={'mnt-bus k-' + b.kind}>
          <rect className="mnt-bus-bar" x={b.x} y={b.y} width={b.w} height={8} rx={2} />
          {b.holes.map((h, k) => (
            <g key={k}>
              <circle className={h.t ? 'mnt-hole on' : 'mnt-hole'} cx={h.x} cy={b.y + 4} r={2.2} />
              {h.label && <text className="mnt-hl" fontSize={7} x={h.x} y={b.y + 12} transform={'rotate(90 ' + h.x + ' ' + (b.y + 12) + ')'} dominantBaseline="central">{h.label}</text>}
            </g>
          ))}
          <text className="mnt-bn" x={b.x} y={b.y + 50}>{b.name} · {b.size} отв.</text>
        </g>
      ))}
    </svg>
  );
  return (
    <>
      <h3 className="sec-t">Монтажная схема</h3>
      <p className="muted">Аппараты стоят на рейках так, как на щитке. Перемычки подписаны сечением, жилы кабеля группы подписаны на бирке под автоматом, N и PE группы идут тем же сечением на свои шины.</p>
      {!print && <p className="muted schem-hint">Схема шире экрана: листайте её вбок или поверните телефон.</p>}
      {print ? <div className="mnt-wrap">{svg}</div> : <div className="mnt-wrap" role="region" aria-label="Монтажная схема, прокручивается" tabIndex={0}>{svg}</div>}
      <ul className="mnt-key" aria-label="Цвета жил по ГОСТ 33542-2015">
        {(a.c.supply === 3 ? [['l1', 'L1 коричневый'], ['l2', 'L2 чёрный'], ['l3', 'L3 серый']] : [['l1', 'L коричневый']]).concat([['n', 'N синий'], ['pe', 'PE жёлто-зелёный']]).map(([k, t]) => (
          <li key={k}><i className={'asm-sw sw-' + k} aria-hidden="true" />{t}</li>
        ))}
      </ul>
    </>
  );
}
