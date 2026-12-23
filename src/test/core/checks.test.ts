import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { adviceTopics, checksOf, netChecks, netState } from '../../core/checks';
import { groupNo } from '../../core/format';
import { allocAmps } from '../../core/powerfit';
import { defaultCfg, mkLine } from '../../core/templates';

describe('project checks in the core', () => {
  it('gives the network card only the problems of the input and the panel', () => {
    const lines = () => [mkLine('Плита', 'power', 10, [['Плита', 5000, 1]])];
    const fine = calcAll(lines(), { ...defaultCfg(), alloc: 12 });
    const over = calcAll(lines(), { ...defaultCfg(), alloc: 1, ko: 1 });
    expect(netState(fine)).toBe('ok');
    expect(netState(over)).toBe('bad');
    expect(netChecks(over).filter(x => x.power)).toHaveLength(1);
    expect(netChecks(over).every(x => !x.groups && (x.k === 'bad' || x.k === 'warn'))).toBe(true);
  });
  it('numbers groups as in the list', () => {
    expect(groupNo(0)).toBe('01');
    expect(groupNo(11)).toBe('12');
  });
  it('names short circuit problems with list numbers', () => {
    const a = calcAll([mkLine('Розетки', 'socket', 0, [['Чайник', 2000, 1]])], defaultCfg());
    const kz = checksOf(a).find(x => x.t.startsWith('Короткое замыкание не проверено'));
    expect(kz?.t).toContain('для 01:');
  });
  it('compares the incomer with the allocated power current from the power advisor', () => {
    const a = calcAll([mkLine('Плита', 'power', 10, [['Плита', 9000, 1]])], { ...defaultCfg(), alloc: 5 });
    const over = checksOf(a).find(x => x.t.includes('больше тока выделенной мощности'));
    if (over) expect(over.t).toContain(String(Math.round(allocAmps(a))) + ' А');
    expect(allocAmps(a)).toBeCloseTo(5000 / 230, 6);
  });
});

describe('advice grouped by topic', () => {
  it('names each topic once with its groups and keeps room advice on the RCD', () => {
    const ls = [
      { ...mkLine('Розетки', 'socket', 10, [['Обогреватель', 3500, 1]]), zone: 'Кухня' },
      { ...mkLine('Плита', 'power', 8, [['Индукционная варочная панель', 7000, 1]]), zone: 'Кухня' },
      { ...mkLine('Свет', 'light', 10, [['Люстра', 100, 1]]), zone: 'Кухня' }
    ];
    const a = calcAll(ls, defaultCfg());
    const t = adviceTopics(a);
    const load = t.find(x => x.topic === 'Загрузка автомата выше 90 %');
    expect(load?.groups.length).toBeGreaterThan(0);
    expect(new Set(t.map(x => x.topic)).size).toBe(t.length);
    for (const u of a.uzos.filter(x => x.tips.length)) expect(t.find(x => x.topic === 'Утечка на УЗО «' + u.zone + '»')).toBeTruthy();
  });
  it('gives nothing when no group has advice', () => {
    expect(adviceTopics(calcAll([mkLine('Свет', 'light', 5, [['Люстра', 60, 1]])], defaultCfg()))).toEqual([]);
  });
});
