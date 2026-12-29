import type { Calc, Device, Row, Uzo } from '../core/types';
import type { Mark } from '../core/panelcard';
import { MarkGlyph } from './DevMark';
import { phaseKey } from '../core/calc';
import { fmt } from '../core/format';
import { cableName, inCableName, inOf, spdName, vrContactor } from '../core/protection';

const cut = (t: string, n: number): string => (t.length > n ? t.slice(0, n - 1) + '…' : t);

type Entry = { k: 'g'; x: Row; i: number; sub: boolean } | { k: 'u'; u: Uzo; n: number };

const TOP = 78;
const STEP = 50;
const PART = 16;

function entriesOf(a: Calc): Entry[] {
  const ok = (x: Row) => !x.r.empty && !!x.r.In;
  const entries: Entry[] = [];
  if (a.uzos.length) {
    a.uzos.forEach(u => {
      entries.push({ k: 'u', u, n: u.groups.length });
      u.groups.forEach(i => entries.push({ k: 'g', x: a.rows[i], i, sub: true }));
    });
    a.rows.forEach((x, i) => {
      if (ok(x) && x.r.uzo === null) entries.push({ k: 'g', x, i, sub: false });
    });
  } else {
    a.rows.forEach((x, i) => {
      if (ok(x)) entries.push({ k: 'g', x, i, sub: false });
    });
  }
  return entries;
}

export interface SchemLive {
  sel: number;
  lit: ReadonlySet<number> | null;
  marks: readonly Mark[];
}

export function schemGuards(a: Calc): { series: number; spd: number } {
  const vr = a.devs.findIndex(vrContactor);
  return { series: vr >= 0 ? vr : a.devs.findIndex(d => d.kind === 'vr'), spd: a.devs.findIndex(d => d.kind === 'spd') };
}

export function schemHidden(a: Calc): number[] {
  const { series } = schemGuards(a);
  return a.devs.flatMap((d, i) => (d.kind === 'prio' || (d.kind === 'vr' && i !== series) ? [i] : []));
}

export function schemY(a: Calc, i: number): number {
  const { series, spd } = schemGuards(a);
  const d = a.devs[i];
  const top = TOP + (Number(series >= 0) + Number(spd >= 0)) * STEP;
  const list = entriesOf(a);
  const h = top + Math.max(1, list.length) * STEP + 8;
  const k = list.findIndex(e => (e.k === 'u' ? d?.kind === 'uzo' && e.u.zone === d.zone : e.x.l.id === d?.lid));
  if (k >= 0) return (top + k * STEP + 12) / h;
  return (i === spd ? TOP + 12 : i === series ? top - STEP + 12 : 52) / h;
}

export const schemParts = (a: Calc): number => Math.max(1, Math.ceil(entriesOf(a).length / PART));

export function Schematic({ a, part, live }: { a: Calc; part?: number; live?: SchemLive }) {
  const c = a.c;
  const entries = entriesOf(a);
  const guards = live ? schemGuards(a) : { series: -1, spd: -1 };
  const top = TOP + (Number(guards.series >= 0) + Number(guards.spd >= 0)) * STEP;
  const step = STEP;
  const h = top + Math.max(1, entries.length) * step + 8;
  const from = part ? top + part * PART * step - 6 : 0;
  const to = part !== undefined && part < schemParts(a) - 1 ? top + (part + 1) * PART * step - 6 : h;
  const bus = 60;
  const inLabel = inOf(a);
  const inCable = a.inS ? inCableName(c, a.inS) : '';
  const t = { fill: 'currentColor', stroke: 'none' } as const;
  const lastTop = (() => {
    let last = -1;
    entries.forEach((e, k) => {
      if (e.k === 'u' || !e.sub) last = k;
    });
    return last;
  })();
  const indexOf = (test: (d: Device) => boolean): number => (live ? a.devs.findIndex(test) : -1);
  const at = (i: number) => (live && i >= 0 ? { 'data-dev': i, className: 'sc-e' + (i === live.sel ? ' sel' : '') + (live.lit && !live.lit.has(i) ? ' off' : '') } : {});
  const zone = (i: number, x: number, y: number) => {
    const mark = live && i >= 0 ? live.marks[i] : null;
    return live && i >= 0 && (
      <>
        <rect className="sc-hit" x={x} y={y - 22} width={636 - x} height={44} rx={5} />
        {mark && <MarkGlyph mark={mark} x={624} y={y - 8} />}
      </>
    );
  };
  const inAt = indexOf(d => d.kind === 'in');
  return (
    <svg className="schem" viewBox={'0 ' + from + ' 640 ' + (to - from)} role="img" aria-label="Однолинейная схема щитка" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <text x="10" y="16" {...t} fontSize="12">{c.supply === 3 ? 'Сеть 400/230 В' : 'Сеть 230 В'}</text>
      <g {...at(inAt)}>
        {zone(inAt, bus - 26, 52)}
        <path d={'M' + bus + ' 22V38'} />
        <rect x={bus - 18} y="38" width="36" height="28" rx="4" />
        <text x={bus} y="57" textAnchor="middle" {...t} fontSize="12" fontWeight="700">{a.inIn ? 'C' + a.inIn : ''}</text>
        <text x={bus + 30} y="50" {...t} fontSize="12" fontWeight="700">Вводной автомат {inLabel}</text>
        <text x={bus + 30} y="64" {...t} fontSize="11">{inCable}</text>
      </g>
      <path d={'M' + bus + ' 66V' + (top + Math.max(0, lastTop) * step + 12)} strokeWidth="3" />
      {guards.spd >= 0 && (
        <g {...at(guards.spd)}>
          {zone(guards.spd, bus + 6, TOP + 12)}
          <path d={'M' + bus + ' ' + (TOP + 12) + 'H130'} />
          <rect x="130" y={TOP - 2} width="64" height="28" rx="4" />
          <text x="162" y={TOP + 16} textAnchor="middle" {...t} fontSize="11" fontWeight="700">УЗИП</text>
          <path d={'M194 ' + (TOP + 12) + 'H206M206 ' + (TOP + 4) + 'V' + (TOP + 20) + 'M211 ' + (TOP + 7) + 'V' + (TOP + 17) + 'M216 ' + (TOP + 10) + 'V' + (TOP + 14)} />
          <text x="226" y={TOP + 16} {...t} fontSize="12" fontWeight="700">{spdName(c)}</text>
        </g>
      )}
      {guards.series >= 0 && (
        <g {...at(guards.series)}>
          {zone(guards.series, bus - 26, top - step + 12)}
          <rect className="sc-box" x={bus - 18} y={top - step - 2} width="36" height="28" rx="4" />
          <text x={bus} y={top - step + 16} textAnchor="middle" {...t} fontSize="11" fontWeight="700">{a.devs[guards.series].label}</text>
          <text x={bus + 30} y={top - step + 16} {...t} fontSize="12" fontWeight="700">{vrContactor(a.devs[guards.series]) ? 'Контактор ввода' : 'Реле напряжения'}</text>
        </g>
      )}
      {entries.map((e, k) => {
        const y = top + k * step + 12;
        if (e.k === 'u') {
          const u = e.u;
          const i = indexOf(d => d.kind === 'uzo' && d.zone === u.zone);
          return (
            <g key={'u' + u.zone} {...at(i)}>
              {zone(i, bus + 6, y)}
              <path d={'M' + bus + ' ' + y + 'H130'} />
              <rect x="130" y={y - 14} width="64" height="28" rx="4" strokeDasharray="4 3" />
              <text x="162" y={y - 2} textAnchor="middle" {...t} fontSize="10" fontWeight="700">{u.In + ' А'}</text>
              <text x="162" y={y + 9} textAnchor="middle" {...t} fontSize="9">{u.ma + ' мА' + (u.rt !== 'AC' || u.sel ? ', ' + u.rt + (u.sel ? ' S' : '') : '')}</text>
              <path d={'M194 ' + y + 'H206V' + (y + e.n * step)} strokeWidth="2.5" />
              <text x="214" y={y - 3} {...t} fontSize="12" fontWeight="700">УЗО: {cut(u.zone, 34)}</text>
              <text x="214" y={y + 12} {...t} fontSize="11">своя шина N, групп: {e.n}</text>
            </g>
          );
        }
        const r = e.x.r;
        const own = indexOf(d => d.lid === e.x.l.id);
        const x0 = e.sub ? 206 : bus;
        const b = e.sub ? 226 : 130;
        const ph = c.supply === 3 ? (r.three ? '3Ф' : phaseKey(e.x.l, false)) : '';
        return (
          <g key={e.x.l.id} {...at(own)}>
            {zone(own, x0 + 2, y)}
            <path d={'M' + x0 + ' ' + y + 'H' + b} />
            {ph && <text x={x0 + 6} y={y - 5} {...t} fontSize="10">{ph}</text>}
            <rect x={b} y={y - 14} width="56" height="28" rx="4" />
            <text x={b + 28} y={y + 4} textAnchor="middle" {...t} fontSize="12" fontWeight="700">{r.curve}{r.In}</text>
            {r.rcbo && (
              <>
                <rect x={b + 56} y={y - 14} width="52" height="28" rx="4" strokeDasharray="4 3" />
                <text x={b + 82} y={y + 4} textAnchor="middle" {...t} fontSize="11">{r.ma} мА</text>
              </>
            )}
            <path d={'M' + (b + (r.rcbo ? 108 : 56)) + ' ' + y + 'H' + (b + 132)} />
            <text x={b + 140} y={y - 3} {...t} fontSize="12" fontWeight="700">Г{e.i + 1} {cut(e.x.l.name.trim() || 'Без названия', e.sub ? 26 : 34)}</text>
            <text x={b + 140} y={y + 12} {...t} fontSize="11">{r.arc ? 'УЗДП · ' : ''}{cableName(r)} · {fmt(r.pInst, 0)} Вт · {fmt(r.I, 1)} А</text>
          </g>
        );
      })}
    </svg>
  );
}
