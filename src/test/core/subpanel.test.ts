import { describe, expect, it } from 'vitest';
import type { Board, Cfg, Line } from '../../core/types';
import { calcAll, loopOhm } from '../../core/calc';
import { ALL_STEPS } from '../../core/norms';
import { boardLines, mainLines, panels } from '../../core/boards';
import { newProject, normProject } from '../../core/project';
import { blank } from '../../core/templates';
import { packProject, unpackProject } from '../../core/share';
import { checksOf } from '../../core/checks';
import { buildSpec } from '../../core/spec';

const cfg = (c: Partial<Cfg> = {}): Cfg => ({ ...blank().cfg, supply: 1, ko: 1, zs: 0.3, method: 'wall', prot: 'rcbo', ...c });
const group = (id: string, w: number, more: Partial<Line> = {}): Line => ({ id, name: id, type: 'power', phase: 'L1', len: 10, zone: '', apps: [{ id: id + 'a', name: 'Прибор', w, n: 1 }], ...more });
const feed = (more: Partial<Line> = {}, board: Board = {}): Line => ({ id: 'bath', name: 'Баня', type: 'power', phase: 'L1', len: 30, zone: '', apps: [], feed: board, ...more });
const inBath = (l: Line): Line => ({ ...l, board: 'bath' });

describe('подщиток', () => {
  const lines = [group('a', 2000), feed(), inBath(group('b', 2200)), inBath(group('c', 1500))];
  const a = calcAll(lines, cfg());
  const sub = a.subs?.[0];
  if (!sub) throw new Error('no sub');

  it('группы делятся по щиткам, питание подщитка остаётся группой главного', () => {
    expect(a.rows.map(x => x.l.id)).toEqual(['a', 'bath']);
    expect(sub.l.id).toBe('bath');
    expect(sub.a.rows.map(x => x.l.id)).toEqual(['b', 'c']);
    expect(mainLines(lines).map(l => l.id)).toEqual(['a', 'bath']);
    expect(boardLines(lines, 'bath').map(l => l.id)).toEqual(['b', 'c']);
  });

  it('мощность и ток ввода такие же, как если бы все группы стояли в главном щитке', () => {
    for (const supply of [1, 3]) for (const ko of [1, 0.5]) {
      const c = cfg({ supply, ko });
      const phase = supply === 3 ? '3' : 'L1';
      const all = [group('a', 2000), group('b', 2200, { phase: 'L2' }), group('c', 1500, { phase: 'L3' })];
      const flat = calcAll(all, c);
      const split = calcAll([all[0], feed({ phase }), inBath(all[1]), inBath(all[2])], c);
      expect(split.sumInst).toBeCloseTo(flat.sumInst, 6);
      expect(split.P).toBeCloseTo(flat.P, 6);
      expect(split.Itot).toBeCloseTo(flat.Itot, 6);
      if (supply === 3) expect(split.phases).toEqual(flat.phases);
    }
  });

  it('однофазный подщиток нагружает только свою фазу', () => {
    const x = calcAll([feed({ phase: 'L2' }), inBath(group('b', 2200, { phase: 'L1' })), inBath(group('c', 2200, { phase: 'L3' }))], cfg({ supply: 3 }));
    expect(x.phases?.L1).toBe(0);
    expect(x.phases?.L3).toBe(0);
    expect(x.phases?.L2).toBeCloseTo(4400 / 230, 6);
    expect(x.subs?.[0].a.c.supply).toBe(1);
  });

  it('автомат питания равен вводному подщитка и на две ступени выше его групп, ввод дома ещё на две выше', () => {
    const f = a.rows[1].r;
    const top = Math.max(...sub.a.rows.map(x => x.r.In ?? 0));
    expect(f.In).toBe(sub.a.inIn);
    expect(ALL_STEPS.indexOf(f.In ?? 0) - ALL_STEPS.indexOf(top)).toBeGreaterThanOrEqual(2);
    expect(ALL_STEPS.indexOf(a.inIn ?? 0) - ALL_STEPS.indexOf(f.In ?? 0)).toBeGreaterThanOrEqual(2);
  });

  it('потеря напряжения считается от ввода: предел групп подщитка меньше на потерю в питающей линии', () => {
    const f = a.rows[1].r;
    expect(f.drop).toBeGreaterThan(0);
    expect(f.drop).toBeLessThanOrEqual(2);
    expect(sub.a.rows[0].r.limit).toBeCloseTo(5 - f.drop, 6);
  });

  it('петля в подщитке складывается из петли сети и питающей линии', () => {
    const f = a.rows[1].r;
    expect(sub.a.c.zs).toBeCloseTo(0.3 + loopOhm(f.S ?? 0, 30), 6);
    expect(sub.a.rows[0].r.ik).toBeCloseTo(230 / (sub.a.c.zs + loopOhm(sub.a.rows[0].r.S ?? 0, 10)), 6);
    const m = calcAll([feed({ meas: { zs: 0.8 } }), inBath(group('b', 2200))], cfg());
    expect(m.subs?.[0].a.c.zs).toBeCloseTo(0.8, 6);
  });

  it('далёкий подщиток получает более толстый кабель, а не потерю сверх нормы', () => {
    const far = calcAll([feed({ len: 90 }), inBath(group('b', 3500))], cfg());
    const near = calcAll([feed({ len: 5 }), inBath(group('b', 3500))], cfg());
    expect(far.rows[0].r.S ?? 0).toBeGreaterThan(near.rows[0].r.S ?? 0);
    expect(far.rows[0].r.drop).toBeLessThanOrEqual(2);
  });

  it('питающая линия без УЗО, защита людей стоит у групп подщитка', () => {
    expect(a.rows[1].r.rcd).toBe(false);
    expect(a.rows[1].r.zone).toBe('');
    expect(sub.a.rows.every(x => x.r.rcd)).toBe(true);
    const own = calcAll([feed({}, { prot: 'rcd' }), inBath(group('b', 2200))], cfg());
    expect(own.uzos).toHaveLength(0);
    expect(own.subs?.[0].a.uzos).toHaveLength(1);
  });

  it('пустой подщиток просит добавить группы и ничего не требует от ввода', () => {
    const x = calcAll([group('a', 2000), feed()], cfg());
    expect(x.rows[1].r.empty).toBe(true);
    expect(x.subs?.[0].a.inIn).toBeNull();
    expect(x.Itot).toBeCloseTo(2000 / 230, 6);
  });

  it('проверки ввода дома не повторяются в подщитке', () => {
    const x = calcAll([feed(), inBath(group('b', 2200))], cfg({ obj: 'house', sip: 20, spd: 'on' }));
    expect(x.house).toBeDefined();
    expect(x.subs?.[0].a.house).toBeUndefined();
    expect(x.subs?.[0].a.hint3).toBe(false);
  });

  it('уличные группы и котёл в подщитке дома проверяются так же, как в главном', () => {
    const boiler = group('k', 2000, { name: 'Котёл', apps: [{ id: 'k1', name: 'Котёл', w: 2000, n: 1 }, { id: 'k2', name: 'Насос', w: 300, n: 1 }] });
    const x = calcAll([group('a', 2000), feed(), inBath(boiler), inBath(group('y', 500, { type: 'socket', out: true }))], cfg({ obj: 'house' }));
    const texts = checksOf((x.subs ?? [])[0].a).map(c => c.t);
    expect(texts.some(t => t.startsWith('Котёл на общей группе'))).toBe(true);
    expect(texts.some(t => t.startsWith('Уличные группы'))).toBe(true);
    expect(texts.some(t => /СИП|Повторное заземление/.test(t))).toBe(false);
  });

  it('группа без своего подщитка возвращается в главный', () => {
    const x = calcAll([group('a', 1000), { ...group('b', 1000), board: 'нет' }], cfg());
    expect(x.rows).toHaveLength(2);
    expect(x.subs).toBeUndefined();
  });

  it('проект без подщитков считается как раньше', () => {
    expect(calcAll([group('a', 1000)], cfg()).subs).toBeUndefined();
  });

  it('щитки проекта идут списком: главный, затем подщитки со своими данными', () => {
    const p = { ...newProject(blank(), 'Дом'), cfg: cfg(), lines };
    const list = panels(p, a);
    expect(list.map(x => [x.id, x.name, x.p.lines.length])).toEqual([['', 'Главный щиток', 2], ['bath', 'Баня', 2]]);
    expect(list[1].a).toBe(sub.a);
    expect(list[1].p.lines).toEqual(sub.a.rows.map(x => x.l));
  });

  it('спецификация общая: два щитка, два вводных, кабель питания один раз', () => {
    const spec = buildSpec(a);
    const n = (rx: RegExp) => spec.filter(i => rx.test(i.name)).reduce((s, i) => s + (i.n ?? 0), 0);
    expect(n(/^Щиток на/)).toBe(2);
    expect(n(/^Вводной автомат/)).toBe(2);
    expect(spec.filter(i => i.note === 'кабель ввода в щиток')).toHaveLength(1);
    expect(new Set(spec.map(i => i.name)).size).toBe(spec.length);
  });

  it('связь групп с подщитком переживает файл, ссылку и копию проекта', () => {
    const p = { ...newProject(blank(), 'Дом'), cfg: cfg(), lines };
    for (const q of [normProject(JSON.parse(JSON.stringify(p))), normProject(JSON.parse(JSON.stringify(p)), true), unpackProject(packProject(p)), newProject(p, 'Копия')]) {
      if (!q) throw new Error('lost');
      const f = q.lines.find(l => l.feed);
      expect(q.lines.map(l => l.board)).toEqual([undefined, undefined, f?.id, f?.id]);
    }
  });

  it('подщиток внутри подщитка и чужая ссылка на щиток отбрасываются', () => {
    const p = { ...newProject(blank(), 'Дом'), cfg: cfg(), lines: [feed(), { ...feed(), id: 'x', board: 'bath' }, { ...group('b', 100), board: 'a' }, group('a', 100)] };
    const q = normProject(JSON.parse(JSON.stringify(p)), true);
    expect(q?.lines.map(l => l.board)).toEqual([undefined, undefined, undefined, undefined]);
  });
});
