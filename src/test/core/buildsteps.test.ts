import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { assembly } from '../../core/assembly';
import { buildSteps, partBox, partState, stepView } from '../../core/buildsteps';
import type { BuildPlan } from '../../core/buildsteps';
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

const everyPartOnce = (p: BuildPlan) => {
  const keys = [
    'plate',
    ...p.m.rails.map((_, i) => 'rail:' + i),
    ...p.m.devs.map((_, i) => 'dev:' + i),
    ...p.m.combs.map((_, i) => 'comb:' + i),
    ...p.m.buses.map((_, i) => 'bus:' + i),
    ...p.m.wires.map((_, i) => 'wire:' + i),
    ...p.m.tags.map(t => 'tag:' + t.g),
    ...(p.m.input ? ['input'] : [])
  ];
  keys.forEach(k => expect(p.at.has(k), k).toBe(true));
  const all = p.steps.flatMap(s => s.add);
  expect(new Set(all).size).toBe(all.length);
};

describe('step-by-step board assembly', () => {
  it('has no steps without groups', () => {
    expect(buildSteps(calcAll([], cfg()))).toBeNull();
  });

  describe('with an RCD per room', () => {
    const a = calcAll(flat(), cfg({ prot: 'rcd' }));
    const p = buildSteps(a)!;
    const asm = assembly(a);

    it('goes from the box through devices, combs and buses to each group, marking and the final check', () => {
      const kinds = p.steps.map(s => s.kind);
      expect(kinds[0]).toBe('box');
      expect(kinds[1]).toBe('input');
      expect(kinds.filter(k => k === 'zone')).toHaveLength(a.uzos.length);
      expect(kinds.indexOf('comb')).toBeGreaterThan(kinds.lastIndexOf('zone'));
      expect(kinds.indexOf('bus')).toBeGreaterThan(kinds.indexOf('comb'));
      expect(kinds.indexOf('feed')).toBeGreaterThan(kinds.indexOf('bus'));
      expect(kinds.filter(k => k === 'line')).toHaveLength(asm.lines.length);
      expect(kinds.slice(-2)).toEqual(['mark', 'check']);
    });

    it('shows every part of the wiring diagram on exactly one step', () => {
      everyPartOnce(p);
    });

    it('places each RCD together with the breakers of its room', () => {
      a.uzos.forEach(u => {
        const s = p.steps.find(x => x.title === 'УЗО «' + u.zone + '»')!;
        const devs = s.add.map(k => a.devs[Number(k.slice(4))]);
        expect(devs[0].kind).toBe('uzo');
        expect(devs.slice(1).map(d => d.title)).toEqual(u.groups.map(i => 'Г' + (i + 1) + ' ' + a.rows[i].l.name));
      });
    });

    it('explains each group cable with its section, terminal and buses', () => {
      const oven = asm.lines.find(l => l.name === 'Духовой шкаф')!;
      const s = p.steps.find(x => x.title === oven.g + ' · Духовой шкаф')!;
      const S = String(a.rows[oven.idx].r.S).replace('.', ',');
      expect(s.lead).toBe('Провод ' + S + ' мм², L на автомат ' + oven.dev + ' ' + oven.g + ', N на шину N · Кухня, PE на шину PE.');
      expect(s.items).toContain('L коричневый: нижний зажим, автомат ' + oven.dev);
      expect(s.items).toContain('PE жёлто-зелёный: шина PE');
      const wires = s.add.filter(k => k.startsWith('wire:')).map(k => p.m.wires[Number(k.slice(5))]);
      expect(wires.map(w => w.c).sort()).toEqual(['L', 'N', 'PE']);
      expect(s.add).toContain('tag:' + oven.g);
      const devK = a.devs.findIndex(d => d.lid === a.rows[oven.idx].l.id);
      expect(s.focus).toContain('dev:' + devK);
      expect(s.focus.filter(k => k.startsWith('hole:'))).toHaveLength(2);
    });

    it('marks new parts, dims finished ones and hides what comes later', () => {
      const bus = p.steps.findIndex(s => s.kind === 'bus');
      expect(partState(p, bus, 'bus:0')).toBe('new');
      expect(partState(p, bus, 'plate')).toBe('done');
      expect(partState(p, bus, 'tag:Г1')).toBe('hide');
      expect(partState(p, 0, 'dev:0')).toBe('hide');
      expect(partState(p, p.steps.length - 1, 'tag:Г1')).toBe('on');
    });
  });

  it('gives RCBO groups their own step and lands N on the RCBO', () => {
    const a = calcAll(flat(), cfg({ prot: 'rcbo' }));
    const p = buildSteps(a)!;
    everyPartOnce(p);
    expect(p.steps.some(s => s.kind === 'zone')).toBe(false);
    const rcbo = p.steps.find(s => s.kind === 'rcbo')!;
    expect(rcbo.title).toBe('Дифавтоматы');
    const line = p.steps.find(s => s.kind === 'line')!;
    expect(line.lead).toContain('N на нижний зажим N дифавтомата');
    expect(line.lead).toContain('на дифавтомат');
  });

  it('wires all three phases of a three-phase group and colours them by GOST', () => {
    const lines = [
      ...flat(),
      z(mkLine('Плита', 'power', 6, [['Электроплита', 9000, 1]]), 'Кухня', { phase: '3' })
    ];
    const a = calcAll(lines, cfg({ prot: 'rcd', supply: 3 }));
    const p = buildSteps(a)!;
    everyPartOnce(p);
    const stove = p.steps.find(s => s.title.endsWith('· Плита'))!;
    expect(stove.lead).toContain('L1, L2, L3 на автомат');
    expect(stove.items).toContain('L1 коричневый, L2 чёрный и L3 серый: нижний зажим, автомат ' + stove.lead.split('на автомат ')[1].split(' Г')[0]);
    const feed = p.steps.find(s => s.kind === 'feed')!;
    expect(feed.lead).toContain('L1 коричневый, L2 чёрный, L3 серый и N синий');
  });

  it('adds voltage relay, surge protection and the house PEN split', () => {
    const a = calcAll(flat(), cfg({ prot: 'rcd', spd: 'on', vr: 'on', obj: 'house' }));
    const p = buildSteps(a)!;
    everyPartOnce(p);
    expect(p.steps.find(s => s.kind === 'guard')!.title).toBe('Реле напряжения и УЗИП');
    expect(p.steps.find(s => s.kind === 'feed')!.items[0]).toContain('PEN');
  });
});

describe('step framing', () => {
  const a = calcAll(flat(), cfg({ prot: 'rcd' }));
  const p = buildSteps(a)!;

  it('shows the whole board for the box and the final check', () => {
    expect(stepView(p, 0)).toEqual([0, 0, p.m.w, p.m.h]);
    expect(stepView(p, p.steps.length - 1)).toEqual([0, 0, p.m.w, p.m.h]);
  });

  it('frames the new parts with their rail and keeps the frame inside the board', () => {
    p.steps.forEach((s, i) => {
      const [x, y, w, h] = stepView(p, i);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(p.m.w + 1);
      expect(y + h).toBeLessThanOrEqual(p.m.h + 1);
      s.add.forEach(k => {
        const b = partBox(p.m, k);
        if (!b || k === 'plate') return;
        expect(b[0]).toBeGreaterThanOrEqual(x - 1);
        expect(b[0] + b[2]).toBeLessThanOrEqual(x + w + 1);
      });
    });
    const input = p.steps.findIndex(s => s.kind === 'input');
    const [, , w] = stepView(p, input);
    expect(w).toBeGreaterThanOrEqual(p.m.rails[0].w);
  });
});
