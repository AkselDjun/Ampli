import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { assembly } from '../../core/assembly';
import { MOD, PINY, mounting } from '../../core/mounting';
import type { Mount, MWire } from '../../core/mounting';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Cfg, Line } from '../../core/types';

const z = (l: Line, zone: string, o: Partial<Line> = {}): Line => ({ ...l, zone, ...o });
const cfg = (o: Partial<Cfg> = {}): Cfg => ({ ...defaultCfg(), ...o });

const flat = (): Line[] => [
  z(mkLine('Свет кухни', 'light', 8, [['Светильник', 60, 2]]), 'Кухня'),
  z(mkLine('Розетки кухни', 'socket', 10, [['Чайник', 2000, 1]]), 'Кухня'),
  z(mkLine('Духовой шкаф', 'power', 9, [['Духовой шкаф', 3500, 1]]), 'Кухня'),
  z(mkLine('Розетки ванной', 'socket', 7, [['Фен', 1800, 1]]), 'Ванная', { wet: true }),
  z(mkLine('Свет комнат', 'light', 12, [['Люстра', 100, 3]]), 'Комнаты')
];

const last = (w: MWire): [number, number] => w.pts[w.pts.length - 1];

const inside = (m: Mount) => {
  m.wires.forEach(w => w.pts.forEach(([x, y]) => {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThanOrEqual(m.w);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y).toBeLessThanOrEqual(m.h);
  }));
};

const orthogonal = (m: Mount) => {
  m.wires.forEach(w => w.pts.slice(1).forEach(([x, y], i) => {
    const [px, py] = w.pts[i];
    expect(x === px || y === py).toBe(true);
  }));
};

describe('wiring diagram of the board', () => {
  it('has nothing to draw without groups', () => {
    expect(mounting(calcAll([], cfg()))).toBeNull();
  });

  describe('with an RCD per room', () => {
    const a = calcAll(flat(), cfg({ prot: 'rcd' }));
    const m = mounting(a)!;
    const asm = assembly(a);

    it('places every device of the board on its rail in the board order', () => {
      expect(m.devs.map(d => d.label)).toEqual(a.devs.map(d => d.label));
      m.devs.forEach(d => expect(d.w).toBe(a.devs[m.devs.indexOf(d)].mod * MOD));
      expect(m.rails).toHaveLength(asm.rails.length);
    });

    it('draws a cable for every group with its cores and section', () => {
      expect(m.tags.map(t => t.g)).toEqual(asm.lines.map(l => l.g));
      const oven = asm.lines.find(l => l.name === 'Духовой шкаф')!;
      const tag = m.tags.find(t => t.g === oven.g)!;
      expect(tag.cable).toBe('3×' + String(a.rows[oven.idx].r.S).replace('.', ','));
    });

    it('lands the N of every group on the bus of its RCD and the PE on the PE bus', () => {
      asm.lines.forEach(l => {
        const zone = a.uzos[a.rows[l.idx].r.uzo as number].zone;
        const n = m.wires.find(w => w.ref === l.g && w.c === 'N')!;
        const nBus = m.buses.find(b => b.name === 'Шина N · ' + zone)!;
        const nHole = nBus.holes.find(h => h.t === l.g)!;
        expect(last(n)).toEqual([nHole.x, nBus.y]);
        const pe = m.wires.find(w => w.ref === l.g && w.c === 'PE')!;
        const peBus = m.buses.find(b => b.kind === 'pe')!;
        const peHole = peBus.holes.find(h => h.t === l.g)!;
        expect(last(pe)).toEqual([peHole.x, peBus.y]);
      });
    });

    it('feeds every RCD with a phase jumper and its N from the main N bus', () => {
      a.uzos.forEach(u => {
        const name = 'УЗО «' + u.zone + '»';
        const dev = m.devs.find(d => d.title === 'УЗО ' + u.In + ' А ' + u.ma + ' мА: ' + u.zone)!;
        const l = m.wires.find(w => w.ref === name && w.c === 'L')!;
        expect(last(l)).toEqual([dev.top[0].x, dev.y + PINY]);
        expect(l.s).toBe(asm.wires.find(w => w.to === name)!.s);
        const n = m.wires.find(w => w.ref === name && w.c === 'N')!;
        const main = m.buses.find(b => b.name === 'Шина N ввода')!;
        expect(n.pts[0]).toEqual([main.holes.find(h => h.t === name)!.x, main.y]);
        expect(last(n)).toEqual([dev.top[1].x, dev.y + PINY]);
      });
    });

    it('draws a comb over breakers that share an RCD on one rail', () => {
      const combs = asm.rails.flatMap(r => r.combs);
      expect(m.combs).toHaveLength(combs.length);
      m.combs.forEach(c => expect(c.cores).toEqual(['L']));
    });

    it('takes the colours of ГОСТ 33542-2015 for every wire', () => {
      expect(new Set(m.wires.map(w => w.c))).toEqual(new Set(['L', 'N', 'PE']));
    });

    it('routes every wire with straight segments inside the drawing', () => {
      orthogonal(m);
      inside(m);
    });

    it('keeps the buses inside the drawing width', () => {
      m.buses.forEach(b => expect(b.x + b.w).toBeLessThanOrEqual(m.w));
    });
  });

  describe('with RCBOs', () => {
    const a = calcAll(flat(), cfg({ prot: 'rcbo' }));
    const m = mounting(a)!;

    it('lands the group N on the RCBO and only the PE on a bus', () => {
      m.tags.forEach(t => {
        const dev = m.devs.find(d => d.g === t.g)!;
        const n = m.wires.find(w => w.ref === t.g && w.c === 'N' && w.k === 'line')!;
        expect(last(n)).toEqual([dev.bot.find(p => p.c === 'N')!.x, dev.y + dev.h - PINY]);
        expect(m.wires.some(w => w.ref === t.g && w.c === 'PE')).toBe(true);
      });
    });

    it('uses a comb with phase and neutral', () => {
      expect(m.combs.length).toBeGreaterThan(0);
      m.combs.forEach(c => expect(c.cores).toEqual(['L', 'N']));
    });
  });

  describe('on three phases with a voltage relay and a surge protector', () => {
    const lines = [
      ...flat(),
      z(mkLine('Плита', 'power', 6, [['Плита', 9000, 1]]), 'Кухня', { phase: '3' })
    ];
    const a = calcAll(lines, cfg({ prot: 'rcd', supply: 3, vr: 'on', spd: 'on' }));
    const m = mounting(a)!;

    it('brings three phases and N of the input cable to the main breaker', () => {
      const cores = m.wires.filter(w => w.ref === 'Ввод').map(w => w.c);
      expect(cores).toEqual(expect.arrayContaining(['L1', 'L2', 'L3', 'N', 'PE']));
    });

    it('connects the surge protector to the N and PE buses', () => {
      const spd = m.wires.filter(w => w.ref === 'УЗИП');
      expect(spd.map(w => w.c)).toEqual(expect.arrayContaining(['N', 'PE']));
    });

    it('routes every wire with straight segments inside the drawing', () => {
      orthogonal(m);
      inside(m);
    });
  });
});
