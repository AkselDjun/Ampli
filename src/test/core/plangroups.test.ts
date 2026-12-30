import { describe, expect, it } from 'vitest';
import type { PlanLevel, SitePlan } from '../../core/planpoints';
import type { Rect } from '../../core/roomplan';
import { rectAt } from '../../core/roomplan';
import { fillPlan } from '../../core/planfill';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import { gearFor, groupsFor } from '../../core/plangroups';
import { sample } from '../demo';

const room = (id: string, name: string, box: Rect) => ({ id, name, at: rectAt(box) });
const door = (id: string, x: number, y: number, v = false) => ({ id, k: 'door' as const, x, y, w: 80, ...(v ? { v: true as const } : {}) });

const level = (more: Partial<PlanLevel> = {}): PlanLevel => ({
  id: 'a', name: 'Квартира', ratio: 0.7, cal: [0, 0, 1000, 0, 10000], ceil: 2700, panels: [], pts: [], boxes: [],
  rooms: [room('k', 'Кухня', [10, 10, 360, 340]), room('b', 'Спальня', [372, 10, 760, 340]), room('h', 'Прихожая', [10, 352, 560, 480]), room('w', 'Ванная', [572, 352, 760, 560])],
  gaps: [door('1', 300, 346), door('2', 440, 346), door('3', 566, 420, true), door('4', 100, 480)],
  ...more
});
const plan: SitePlan = { levels: [level()] };
const lack = (lines = [] as ReturnType<typeof mkLine>[], q = plan) => fillPlan(q, 0, lines).miss;

describe('группы с плана', () => {
  it('в пустом проекте появляются группы для всех комнат, и после них ничего не пропущено', () => {
    const made = groupsFor(plan, [], lack(), [], false);
    expect(made.length).toBeGreaterThanOrEqual(4);
    expect(lack(made).filter(m => m.what === 'light' || m.what === 'socket')).toEqual([]);
    expect(calcAll(made, defaultCfg()).rows.every(x => x.r.status !== 'bad')).toBe(true);
  });

  it('длина у новых групп типовая, розетки ванной под мокрое помещение отдельной группой', () => {
    const made = groupsFor(plan, [], lack(), [], false);
    expect(made.every(l => l.lenTyp)).toBe(true);
    const bath = made.filter(l => l.type === 'socket' && l.zone === 'Ванная');
    expect(bath).toMatchObject([{ wet: true }]);
    expect(made.filter(l => l.type === 'socket' && l.zone !== 'Ванная').some(l => l.wet)).toBe(false);
  });

  it('создаёт только то, чего не хватает', () => {
    const light = mkLine('Свет', 'light', 10, [['Светильники', 200, 1]]);
    const made = groupsFor(plan, [light], lack([light]), [], false);
    expect(made.every(l => l.type === 'socket')).toBe(true);
    expect(groupsFor(plan, sample().lines, lack(sample().lines), [], false).map(l => l.name)).toEqual(['Розетки: Прихожая']);
    expect(groupsFor(plan, made, [], [], false)).toEqual([]);
  });

  it('если группы проекта разложены по комнатам, новые получают помещение своей комнаты', () => {
    const own = { ...mkLine('Розетки: Кухня', 'socket', 10, [['Чайник', 2200, 1]]), zone: 'Кухня' };
    const made = groupsFor(plan, [own], lack([own]), [], false);
    expect(made.filter(l => l.type === 'socket').map(l => l.zone).sort()).toEqual(['Ванная', 'Прихожая', 'Спальня']);
  });

  it('у прихожей без приборов в справочнике всё равно есть группа розеток с нагрузкой', () => {
    const q: SitePlan = { levels: [level({ rooms: [room('h', 'Прихожая', [10, 10, 560, 200])] })] };
    const made = groupsFor(q, [], [{ room: 'Прихожая', what: 'socket' }], [], false);
    expect(made).toMatchObject([{ type: 'socket' }]);
    expect(made[0].apps[0].w).toBeGreaterThan(0);
  });

  it('терраса дома идёт в уличные группы', () => {
    const q: SitePlan = { levels: [level({ rooms: [room('t', 'Терраса', [10, 10, 360, 340])] })] };
    expect(groupsFor(q, [], lack([], q), [], true).every(l => l.out && l.zone === 'Улица')).toBe(true);
  });
});

describe('техника на плане', () => {
  it('предлагает только технику, для которой есть комната и нет группы', () => {
    expect(gearFor(plan, []).map(g => [g.id, g.room])).toEqual([['hob', 'Кухня'], ['oven', 'Кухня'], ['dish', 'Кухня'], ['wash', 'Ванная'], ['heater', 'Ванная'], ['floor', 'Ванная'], ['ac', 'Спальня']]);
    expect(gearFor(plan, sample().lines).map(g => g.id)).not.toContain('hob');
    expect(gearFor({ levels: [level({ rooms: [room('b', 'Спальня', [10, 10, 360, 340])] })] }, []).map(g => g.id)).toEqual(['ac']);
  });

  it('выбранная техника получает свою силовую группу и точку в своей комнате', () => {
    const made = groupsFor(plan, [], [], ['hob', 'wash'], false);
    expect(made.map(l => [l.name, l.type, l.zone, !!l.wet])).toEqual([['Варочная панель', 'power', 'Кухня', false], ['Стиральная машина', 'power', 'Ванная', true]]);
    const pts = fillPlan(plan, 0, made).plan.levels[0].pts;
    expect(pts.map(p => p.t).sort()).toEqual(['Варочная панель', 'Стиральная машина']);
  });
});
