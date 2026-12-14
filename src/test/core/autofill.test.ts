import { describe, expect, it } from 'vitest';
import { autoName, isDedicated, newLineFrom } from '../../core/autofill';
import { mkLine } from '../../core/templates';
import type { Line } from '../../core/types';

const line = (over: Partial<Line> = {}): Line => ({ ...mkLine('Розетки', 'socket', 15, []), ...over });
const app = (name: string, w: number | string = 2000) => ({ id: 'a' + name, name, w, n: 1 });

describe('isDedicated', () => {
  it('knows appliances that need their own group', () => {
    for (const n of ['Водонагреватель 80 л', 'Бойлер', 'Стиральная машина', 'Посудомоечная машина', 'Сушильная машина', 'Духовой шкаф', 'Варочная панель', 'Индукционная плита', 'Электроплита', 'Кондиционер', 'Тёплый пол', 'Электрокотёл', 'Зарядка электромобиля', 'Wallbox'])
      expect(isDedicated(n), n).toBe(true);
  });
  it('leaves small and socket appliances alone', () => {
    for (const n of ['Чайник', 'Холодильник', 'Телевизор', 'Светильник', 'Обогреватель', 'Утюг', ''])
      expect(isDedicated(n), n).toBe(false);
  });
});

describe('autoName', () => {
  it('names a default group after its only big appliance and makes it power', () => {
    const l = autoName(line({ apps: [app('Водонагреватель 80 л')] }));
    expect(l.name).toBe('Водонагреватель 80 л');
    expect(l.type).toBe('power');
  });
  it('works for a default power group too', () => {
    const l = autoName(line({ name: 'Силовая', type: 'power', apps: [app('Варочная панель', 4500)] }));
    expect(l.name).toBe('Варочная панель');
  });
  it('keeps a name the electrician wrote', () => {
    const l0 = line({ name: 'Кухня рабочая', apps: [app('Посудомоечная машина')] });
    expect(autoName(l0)).toBe(l0);
  });
  it('keeps the group when it has several appliances', () => {
    const l0 = line({ apps: [app('Стиральная машина'), app('Утюг')] });
    expect(autoName(l0)).toBe(l0);
  });
  it('ignores empty rows when counting appliances', () => {
    const l = autoName(line({ apps: [app('Стиральная машина'), { id: 'e', name: '', w: '', n: 1 }] }));
    expect(l.name).toBe('Стиральная машина');
  });
  it('keeps small appliances in a socket group', () => {
    const l0 = line({ apps: [app('Чайник')] });
    expect(autoName(l0)).toBe(l0);
  });
  it('never touches lighting groups', () => {
    const l0 = line({ name: 'Освещение', type: 'light', apps: [app('Кондиционер')] });
    expect(autoName(l0)).toBe(l0);
  });
  it('cuts long names to the group name limit', () => {
    const l = autoName(line({ apps: [app('Водонагреватель ' + 'x'.repeat(200))] }));
    expect(l.name.length).toBeLessThanOrEqual(60);
  });
});

describe('newLineFrom', () => {
  it('starts with defaults when nothing is selected', () => {
    expect(newLineFrom([], null, 'socket', 15)).toEqual({ len: 15 });
  });
  it('starts with defaults when the selected group has no room', () => {
    const a = line({ len: 22 });
    expect(newLineFrom([a], a.id, 'socket', 15)).toEqual({ len: 15 });
  });
  it('takes the room of the selected group and the length of the last group of the same type there', () => {
    const a = line({ zone: 'Кухня', len: 9 });
    const b = line({ zone: 'кухня ', len: 11 });
    const c = line({ zone: 'Спальня', len: 30 });
    expect(newLineFrom([a, b, c], a.id, 'socket', 15)).toEqual({ zone: 'Кухня', len: 11 });
  });
  it('keeps the default length when the room has no group of that type', () => {
    const a = line({ zone: 'Кухня', len: 9 });
    expect(newLineFrom([a], a.id, 'light', 15)).toEqual({ zone: 'Кухня', len: 15 });
  });
  it('carries the wet and outdoor marks of the room', () => {
    const a = line({ zone: 'Ванная', len: 7, wet: true });
    const b = line({ zone: 'Двор', len: 25, out: true });
    expect(newLineFrom([a, b], a.id, 'light', 15)).toEqual({ zone: 'Ванная', len: 15, wet: true });
    expect(newLineFrom([a, b], b.id, 'socket', 15)).toEqual({ zone: 'Двор', len: 25, out: true });
  });
  it('skips zero lengths', () => {
    const a = line({ zone: 'Кухня', len: 0 });
    expect(newLineFrom([a], a.id, 'socket', 15)).toEqual({ zone: 'Кухня', len: 15 });
  });
});
