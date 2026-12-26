import { describe, expect, it } from 'vitest';
import { combRuns, deadSet, feeds, outage, related, upstream } from '../../core/panelrel';
import type { Device, Row } from '../../core/types';

const dev = (kind: Device['kind'], extra: Partial<Device> = {}): Device => ({ kind, mod: 1, label: '', sub: '', title: '', ...extra });

const devs: Device[] = [
  dev('in', { mod: 2 }),
  dev('vr', { mod: 2 }),
  dev('spd', { mod: 2 }),
  dev('uzo', { mod: 2, zone: 'Кухня' }),
  dev('mcb', { lid: 'a', zone: 'Кухня' }),
  dev('mcb', { lid: 'b', zone: 'Кухня' }),
  dev('uzo', { mod: 2, zone: 'Ванная' }),
  dev('mcb', { lid: 'c', zone: 'Ванная' }),
  dev('rcd', { mod: 2, lid: 'd', zone: 'Комнаты' }),
  dev('mcb', { lid: 'e' })
];

const row = (id: string, zone?: string): Row => ({ l: { id, name: 'Г ' + id, zone } as unknown as Row['l'], r: {} as Row['r'] });
const rows = [row('a', 'Кухня'), row('b', 'Кухня'), row('c', 'Ванная'), row('d', 'Комнаты'), row('e')];
const lids = rows.map(x => x.l.id);

describe('связи аппаратов щитка', () => {
  it('вводной питает все аппараты', () => {
    expect(feeds(devs, 0, lids)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('УЗО питает только свои автоматы', () => {
    expect(feeds(devs, 3, lids)).toEqual([4, 5]);
    expect(feeds(devs, 6, lids)).toEqual([7]);
  });

  it('реле напряжения отключает нагрузку, но не УЗИП', () => {
    expect(feeds(devs, 1, lids)).toEqual([3, 4, 5, 6, 7, 8, 9]);
  });

  it('автомат группы и дифавтомат ничего не питают', () => {
    expect(feeds(devs, 4, lids)).toEqual([]);
    expect(feeds(devs, 8, lids)).toEqual([]);
  });

  it('автомат под УЗО знает вводной, реле и своё УЗО', () => {
    expect(upstream(devs, 5, lids)).toEqual([0, 1, 3]);
    expect(upstream(devs, 9, lids)).toEqual([0, 1]);
  });

  it('связанные аппараты включают сам аппарат, питающие и питаемые', () => {
    expect([...related(devs, 3, lids)].sort((x, y) => x - y)).toEqual([0, 1, 3, 4, 5]);
  });

  it('контактор реле приоритета отключает свою группу', () => {
    const d2 = [dev('in'), dev('prio', { label: 'РПН', sub: 'приоритет' }), dev('prio', { sub: 'Г2' }), dev('mcb', { lid: 'a' }), dev('mcb', { lid: 'b' })];
    expect(feeds(d2, 2, ['a', 'b'])).toEqual([4]);
    expect(feeds(d2, 1, ['a', 'b'])).toEqual([]);
    expect(upstream(d2, 4, ['a', 'b'])).toEqual([0, 2]);
  });

  it('отключённое УЗО обесточивает свои группы и помещение', () => {
    const dead = deadSet(devs, new Set([3]), lids);
    expect([...dead].sort((x, y) => x - y)).toEqual([3, 4, 5]);
    expect(outage(devs, dead, rows)).toEqual({ groups: [0, 1], zones: ['Кухня'] });
  });

  it('отключённый вводной обесточивает всё, группы без помещения отдельно', () => {
    const o = outage(devs, deadSet(devs, new Set([0]), lids), rows);
    expect(o.groups).toEqual([0, 1, 2, 3, 4]);
    expect(o.zones).toEqual(['Кухня', 'Ванная', 'Комнаты', 'Без помещения']);
  });

  it('ничего не отключено', () => {
    expect(outage(devs, deadSet(devs, new Set(), lids), rows)).toEqual({ groups: [], zones: [] });
  });
});

describe('гребёнки на щитке', () => {
  it('гребёнка ставится на два и больше подряд стоящих автомата одного питания, но не на дифавтомат с автоматом', () => {
    expect(combRuns(devs, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])).toEqual([[4, 5]]);
    expect(combRuns([...devs, dev('mcb', { lid: 'f' })], [8, 9, 10])).toEqual([[9, 10]]);
  });

  it('один автомат под УЗО гребёнку не получает, ряд разрывает гребёнку', () => {
    expect(combRuns(devs, [6, 7])).toEqual([]);
    expect(combRuns(devs, [4])).toEqual([]);
    expect(combRuns(devs, [5, 6, 7, 8, 9])).toEqual([]);
  });
});
