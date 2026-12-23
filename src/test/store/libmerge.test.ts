import { describe, expect, it } from 'vitest';
import { emptyLib, libReducer, normLib } from '../../store/lib';
import type { Lib } from '../../store/lib';
import { cloudData, mergeImages, mergeLib, markImages } from '../../store/libmerge';
import { blank } from '../../core/templates';

const lib = (over: Partial<Lib>): Lib => normLib({ ...emptyLib(), ...over });
const tpl = (id: string, name: string) => ({ id, name, cfg: blank().cfg, lines: [] });

describe('слияние «Моих данных» с двух устройств', () => {
  it('берёт цену, изменённую там, и оставляет цену, изменённую здесь', () => {
    const base = lib({ prices: { A: 1, B: 2, C: 3 } });
    const mine = lib({ prices: { A: 10, B: 2, C: 3 } });
    const theirs = lib({ prices: { A: 1, B: 20 } });
    expect(mergeLib(base, mine, theirs).prices).toEqual({ A: 10, B: 20 });
  });

  it('при споре оставляет правку этого устройства, а при первом входе берёт значение аккаунта', () => {
    const base = lib({ prices: { A: 1 } });
    const mine = lib({ prices: { A: 2 }, brand: { ...emptyLib().brand, name: 'Здесь', phone: '1' } });
    const theirs = lib({ prices: { A: 3 }, brand: { ...emptyLib().brand, name: 'Там' } });
    expect(mergeLib(base, mine, theirs).prices.A).toBe(2);
    const first = mergeLib(null, mine, theirs);
    expect(first.prices.A).toBe(3);
    expect(first.brand.name).toBe('Там');
    expect(first.brand.phone).toBe('1');
  });

  it('складывает шаблоны, магазины и приборы обоих устройств и убирает удалённые', () => {
    const base = lib({ templates: [tpl('1', 'Старый')] });
    const mine = lib({ templates: [tpl('1', 'Старый'), tpl('2', 'Мой')], brand: { ...emptyLib().brand, tools: [{ id: 't1', name: 'MPI', serial: '', until: '' }] } });
    const theirs = lib({ templates: [tpl('3', 'Их')], brand: { ...emptyLib().brand, tools: [{ id: 't2', name: 'Sonel', serial: '', until: '' }] } });
    const out = mergeLib(base, mine, theirs);
    expect(out.templates.map(t => t.name)).toEqual(['Их', 'Мой']);
    expect(out.brand.tools.map(t => t.name)).toEqual(['Sonel', 'MPI']);
  });

  it('не трогает подпись, печать и историю использования', () => {
    const mine = { ...lib({ brand: { ...emptyLib().brand, stamp: 'data:image/png;base64,AA' } }), usage: { чайник: { n: 1, at: 1 } } };
    const out = mergeLib(null, mine, lib({ prices: { A: 1 } }));
    expect(out.brand.stamp).toBe('data:image/png;base64,AA');
    expect(out.usage).toEqual(mine.usage);
  });

  it('данные для аккаунта не содержат подписи, печати и истории использования', () => {
    const l = { ...lib({ brand: { ...emptyLib().brand, stamp: 'data:image/png;base64,AA' } }), usage: { чайник: { n: 1, at: 1 } } };
    const text = cloudData(l);
    expect(text).not.toContain('base64');
    expect(text).not.toContain('чайник');
    expect(cloudData(normLib(JSON.parse(text)))).toBe(text);
  });

  it('действие reducer сливает с текущими данными', () => {
    const now = lib({ prices: { A: 1, B: 5 } });
    const out = libReducer(now, { t: 'cloudLib', base: cloudData(lib({ prices: { A: 1 } })), theirs: cloudData(lib({ prices: { A: 9 } })) });
    expect(out.prices).toEqual({ A: 9, B: 5 });
    expect(out).not.toBe(now);
  });

  it('подпись и печать сливаются по отдельности', () => {
    const base = markImages({ sign: 'data:image/png;base64,S1', stamp: '' });
    expect(mergeImages(base, { sign: 'data:image/png;base64,S1', stamp: 'data:image/png;base64,P' }, { sign: 'data:image/png;base64,S2', stamp: '' })).toEqual({ sign: 'data:image/png;base64,S2', stamp: 'data:image/png;base64,P' });
    expect(mergeImages(null, { sign: 'data:image/png;base64,S1', stamp: '' }, { sign: '', stamp: 'data:image/png;base64,P' })).toEqual({ sign: 'data:image/png;base64,S1', stamp: 'data:image/png;base64,P' });
  });
});
