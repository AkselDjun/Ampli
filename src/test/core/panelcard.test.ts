import { describe, expect, it } from 'vitest';
import { backLines, devCard, devMarks, findDevs, litParts, moveCheck, movePlan } from '../../core/panelcard';
import { calcAll } from '../../core/calc';
import { houseSample } from '../../core/houseSample';
import { mounting } from '../../core/mounting';
import { newProject } from '../../core/project';
import { roomLine, sample } from '../../core/templates';
import type { Project } from '../../core/types';

const flat = (): Project => newProject(sample(), 'Квартира');
const calc = (p: Project) => calcAll(p.lines, p.cfg);

describe('карточка аппарата щитка', () => {
  it('у автомата группы показывает номинал, кабель, нагрузку и приборы из проекта', () => {
    const p = flat();
    const a = calc(p);
    const i = a.devs.findIndex(d => d.kind === 'mcb');
    const x = a.rows.find(r => r.l.id === a.devs[i].lid)!;
    const c = devCard(a, i);
    const facts = Object.fromEntries(c.facts);
    expect(c.name).toBe(x.l.name);
    expect(facts['Автомат']).toContain(x.r.curve + x.r.In);
    expect(facts['Кабель']).toContain(String(x.r.S).replace('.', ','));
    expect(c.load).toEqual({ I: x.r.I, In: x.r.In, pct: Math.round(x.r.I / x.r.In! * 100) });
    expect(c.serves[0].apps).toEqual(x.l.apps.filter(q => q.name.trim()).map(q => q.name.trim()));
  });

  it('цепь идёт от ввода через УЗО помещения к автомату', () => {
    const a = calc(flat());
    const i = a.devs.findIndex(d => d.kind === 'mcb' && a.devs.some(u => u.kind === 'uzo' && u.zone === d.zone));
    const kinds = devCard(a, i).chain.map(j => a.devs[j].kind);
    expect(kinds[0]).toBe('in');
    expect(kinds[kinds.length - 2]).toBe('uzo');
    expect(kinds[kinds.length - 1]).toBe('mcb');
    expect(kinds).not.toContain('spd');
  });

  it('у УЗО перечисляет группы под ним, у вводного все группы щитка', () => {
    const a = calc(flat());
    const u = a.devs.findIndex(d => d.kind === 'uzo');
    expect(devCard(a, u).serves.map(s => s.i)).toEqual(a.uzos[0].groups);
    expect(devCard(a, 0).serves).toHaveLength(a.rows.filter(x => !x.r.empty && x.r.In).length);
  });

  it('УЗИП ничего не питает, поэтому потребителей у него нет', () => {
    const p = houseSample();
    const a = calc(p);
    const i = a.devs.findIndex(d => d.kind === 'spd');
    expect(i).toBeGreaterThan(0);
    expect(devCard(a, i).serves).toEqual([]);
    expect(devCard(a, i).load).toBeNull();
  });

  it('нарушение группы отмечено на автомате и описано в карточке теми же словами', () => {
    const p = flat();
    p.lines[1].apps.push({ id: 'big', name: 'Печь', w: 20000, n: 1 });
    p.lines[1].dev = { In: 6 };
    const a = calc(p);
    const i = a.devs.findIndex(d => d.lid === p.lines[1].id);
    expect(a.rows[1].r.status).toBe('bad');
    expect(devMarks(a)[i]).toBe('bad');
    expect(devCard(a, i).notes).toEqual(a.rows[1].r.notes);
  });
});

describe('поиск на щитке', () => {
  it('находит автомат по номеру, помещению и прибору, а УЗО по помещению', () => {
    const a = calc(flat());
    const lid = (q: string) => findDevs(a, q).map(i => a.devs[i].lid ?? a.devs[i].kind);
    expect(lid('02')).toEqual([a.rows[1].l.id]);
    expect(lid('ванная')).toContain('uzo');
    expect(lid('УЗО')).toEqual(a.uzos.map(() => 'uzo'));
    expect(lid('ввод')).toEqual(['in']);
    expect(lid('  ')).toEqual([]);
    expect(lid('трактор')).toEqual([]);
  });
});

describe('цепь на монтажной схеме', () => {
  it('подсвечивает автомат, кабель и провода своей группы и не трогает чужие', () => {
    const a = calc(flat());
    const m = mounting(a)!;
    const i = a.devs.findIndex(d => d.kind === 'mcb');
    const g = 'Г' + (a.rows.findIndex(x => x.l.id === a.devs[i].lid) + 1);
    const lit = litParts(a, m, i);
    expect(lit.has('dev:' + i)).toBe(true);
    expect(lit.has('dev:0')).toBe(true);
    expect(lit.has('tag:' + g)).toBe(true);
    m.wires.forEach((w, k) => {
      if (w.k === 'line') expect(lit.has('wire:' + k)).toBe(w.ref === g);
      if (w.ref.startsWith('УЗО')) expect(lit.has('wire:' + k)).toBe(w.ref.startsWith('УЗО «' + a.devs[i].zone + '»'));
    });
  });
});

describe('перестановка автомата', () => {
  it('меняет порядок групп и возвращается вместе с помещением', () => {
    const p = flat();
    const [x, y] = [p.lines[1], p.lines[p.lines.length - 1]];
    const moved = movePlan(p.lines, x.id, y.id, y.zone);
    expect(moved.find(l => l.id === x.id)?.zone).toBe(y.zone);
    expect(moved.map(l => l.id)).not.toEqual(p.lines.map(l => l.id));
    expect(backLines(moved, p.lines, moved)).toEqual(p.lines);
  });

  it('возврат не трогает правки, сделанные после перестановки', () => {
    const p = flat();
    const moved = movePlan(p.lines, p.lines[0].id, p.lines[2].id);
    const extra = roomLine('Новая', 'socket', 9, 'Кухня', [['Чайник', 2000, 1]]);
    const later = [...moved.map(l => (l.id === p.lines[1].id ? { ...l, len: 33, zone: 'Кабинет' } : l)), extra];
    const back = backLines(later, p.lines, moved);
    expect(back.map(l => l.id)).toEqual([...p.lines.map(l => l.id), extra.id]);
    expect(back[1].len).toBe(33);
    expect(back[1].zone).toBe('Кабинет');
  });

  it('место проверяется расчётом: внутри помещения корпус прежний', () => {
    const p = flat();
    const a = calc(p);
    const peers = p.lines.filter(l => l.zone === p.lines[0].zone);
    const r = moveCheck(p, a, '', peers[0].id, peers[1].id);
    expect(r).toEqual({ size: a.size, boxes: 1, grows: false });
  });

  it('предупреждает, когда новому составу нужен корпус больше', () => {
    const p = flat();
    p.lines = [
      roomLine('Розетки 1', 'socket', 9, 'Кухня', [['Чайник', 2000, 1]]),
      ...Array.from({ length: 30 }, (_, i) => roomLine('Линия ' + i, 'socket', 9, 'Комната ' + (i % 3), [['Чайник', 2000, 1]]))
    ];
    const a = calc(p);
    const r = moveCheck(p, { ...a, size: 12 }, '', p.lines[0].id, p.lines[1].id);
    expect(r.grows).toBe(true);
    expect(r.size).toBeGreaterThan(12);
  });
});
