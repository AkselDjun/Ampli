import { describe, expect, it } from 'vitest';
import { calcAll, lineRcd } from '../../core/calc';
import { assembly } from '../../core/assembly';
import { buildSpec } from '../../core/spec';
import { normProject, sampleProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';
import type { Cfg, Line } from '../../core/types';

const z = (l: Line, zone: string, o: Partial<Line> = {}): Line => ({ ...l, zone, ...o });
const cfg = (o: Partial<Cfg> = {}): Cfg => ({ ...defaultCfg(), ...o });

const flat = (): Line[] => [
  z(mkLine('Свет кухни', 'light', 8, [['Светильник', 60, 2]]), 'Кухня'),
  z(mkLine('Розетки кухни', 'socket', 10, [['Чайник', 2000, 1]]), 'Кухня'),
  z(mkLine('Стиральная машина', 'power', 9, [['Стиральная машина', 2200, 1]]), 'Кухня', { prot: 'rcbo' }),
  z(mkLine('Свет комнат', 'light', 12, [['Люстра', 100, 3]]), 'Комнаты')
];

describe('УЗО на помещение вместе с дифавтоматами', () => {
  it('ставит дифавтомат на отмеченную группу, остальные группы помещения остаются под УЗО', () => {
    const a = calcAll(flat(), cfg({ prot: 'rcd' }));
    const [light, sock, wash, room] = a.rows.map(x => x.r);
    expect(wash.rcbo).toBe(true);
    expect(wash.uzo).toBeNull();
    expect(wash.zone).toBe('');
    expect(light.rcbo).toBe(false);
    expect(sock.rcbo).toBe(false);
    expect(light.uzo).toBe(sock.uzo);
    expect(room.uzo).not.toBeNull();
    expect(a.uzos.map(u => u.zone)).toEqual(['Кухня', 'Комнаты']);
    expect(a.uzos[0].groups).toEqual([0, 1]);
  });

  it('ставит УЗО помещения на группы, отмеченные в проекте с дифавтоматами', () => {
    const lines: Line[] = flat().map(l => ({ ...l, prot: undefined }));
    lines[0] = { ...lines[0], prot: 'rcd' };
    lines[1] = { ...lines[1], prot: 'rcd' };
    const a = calcAll(lines, cfg({ prot: 'rcbo' }));
    expect(a.uzos).toHaveLength(1);
    expect(a.uzos[0].zone).toBe('Кухня');
    expect(a.uzos[0].groups).toEqual([0, 1]);
    expect(a.rows[2].r.rcbo).toBe(true);
    expect(a.rows[3].r.rcbo).toBe(true);
  });

  it('кладёт в щиток УЗО со своими автоматами и отдельные дифавтоматы', () => {
    const a = calcAll(flat(), cfg({ prot: 'rcd' }));
    const kinds = a.devs.filter(d => d.kind !== 'in').map(d => d.kind + (d.zone ? ':' + d.zone : ''));
    expect(kinds).toEqual(['uzo:Кухня', 'mcb:Кухня', 'mcb:Кухня', 'uzo:Комнаты', 'mcb:Комнаты', 'rcd']);
    expect(a.devs.find(d => d.kind === 'rcd')?.lid).toBe(a.rows[2].l.id);
  });

  it('спецификация считает и УЗО, и дифавтоматы', () => {
    const a = calcAll(flat(), cfg({ prot: 'rcd' }));
    const names = buildSpec(a).map(s => s.name).join('\n');
    expect(names).toMatch(/УЗО 2P/);
    expect(names).toMatch(/Дифавтомат/);
  });

  it('сборка питает дифавтомат от ввода, а автоматы под УЗО от своего УЗО', () => {
    const a = calcAll(flat(), cfg({ prot: 'rcd' }));
    const as = assembly(a);
    const text = JSON.stringify(as);
    expect(text).toContain('на дифавтомат');
    expect(as.buses.some(b => /Шина N · Кухня/.test(b.name))).toBe(true);
  });

  it('lineRcd берёт защиту группы, а без неё защиту проекта', () => {
    const c = { rcdMode: true };
    expect(lineRcd({ prot: undefined }, c)).toBe(true);
    expect(lineRcd({ prot: 'rcbo' }, c)).toBe(false);
    expect(lineRcd({ prot: 'rcd' }, { rcdMode: false })).toBe(true);
  });

  it('сохраняет защиту группы при загрузке и отбрасывает мусор', () => {
    const p = sampleProject();
    const raw = { ...p, lines: [{ ...p.lines[0], prot: 'rcbo' }, { ...p.lines[1], prot: 'xx' }] };
    const n = normProject(raw);
    if (!n) throw new Error('no project');
    expect(n.lines[0].prot).toBe('rcbo');
    expect('prot' in n.lines[1]).toBe(false);
  });
});

describe('выбор защиты группы в карточке', () => {
  it('запоминает дифавтомат, а выбор как у проекта убирает отметку', () => {
    const p = { ...sampleProject(), cfg: cfg({ prot: 'rcd' }) };
    const s0 = init({ cur: p.id, list: [p] });
    const id = p.lines[0].id;
    const s1 = reducer(s0, { t: 'lineProt', id, prot: 'rcbo' });
    expect(cur(s1).lines[0].prot).toBe('rcbo');
    const s2 = reducer(s1, { t: 'lineProt', id, prot: 'rcd' });
    expect('prot' in cur(s2).lines[0]).toBe(false);
  });

  it('копия и вынесенная группа сохраняют защиту', () => {
    const p = { ...sampleProject(), cfg: cfg({ prot: 'rcd' }) };
    const id = p.lines[0].id;
    const s1 = reducer(init({ cur: p.id, list: [p] }), { t: 'lineProt', id, prot: 'rcbo' });
    const s2 = reducer(s1, { t: 'dupLine', id });
    expect(cur(s2).lines[1].prot).toBe('rcbo');
  });
});
