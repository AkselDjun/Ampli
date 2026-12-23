import { describe, expect, it } from 'vitest';
import type { SpecItem } from '../../core/types';
import { buyPlans, pickFrom, shopLists } from '../../core/bestprice';
import type { Offer } from '../../core/shop';
import { findOffers, indexOffers } from '../../core/shop';
import { readShopPrices } from '../../core/shopprices';

const part = (name: string, n: number | null = 1, unit = 'шт', note = ''): SpecItem => ({ name, qty: n === null ? 'по месту' : n + ' ' + unit, note, n, unit });
const offer = (src: string, name: string, price: number): Offer => ({ src, name, price });
const rows = (items: SpecItem[], offers: Offer[]) => items.map(item => ({ item, found: findOffers(item, indexOffers(offers)) }));
const names = (item: SpecItem, offers: Offer[]) => findOffers(item, indexOffers(offers)).map(o => o.name);

describe('goods that must not replace the part of the spec', () => {
  it.each([
    ['ВВГнг(А)-LS 3×2,5', 'Кабель силовой Белтелекабель АВВГ-П 3х2.5 (ож)-0.66 (50м)'],
    ['ВВГнг(А)-LS 3×2,5', 'ВВГнг-п 3х2,5'],
    ['ВВГнг(А)-LS 3×10', 'Кабель силовой Белтелекабель АВБбШв 3х10 ож-1 (50м)'],
    ['Провод ПуГВ (ПВ3) 10 мм² синий', 'Провод силовой Автопровод ПуВ 1х10 (10м, синий)'],
    ['Провод ПуГВ (ПВ3) 6 мм² коричневый', 'Провод силовой Автопровод ПуГВ 1х6 (15м, зеленый)'],
    ['Шина N (нулевая)', 'Изолятор угловой для нулевой шины СИНИЙ DEKRON DEK0803-0001'],
    ['Шина PE (заземления)', '32250DEK Изолятор для установки нулевой шины на дин-р (желт), PE'],
    ['Главная заземляющая шина (ГЗШ)', 'Шина PE "земля" на DIN-изоляторе ЖЕЛТЫЙ 6х9-6 DEKRON'],
    ['Перемычка разделения PEN на шинах PE и N', 'Шина PE "земля" на DIN-изоляторе ЖЕЛТЫЙ 6х9-6 DEKRON'],
    ['Контактор модульный 4P 16 А', 'Контактор КС КМ-22511 25А 1НЗ 380В'],
    ['Контактор модульный 2P 16 А', 'Контактор модульный ABB ESB25-02N-06, 25A, 2NC, 230VAC/DC, 2M'],
    ['Коробка распределительная для бетона и кирпича', 'Коробка распределительная о/п 75х75х20мм БЕЛАЯ (100шт)'],
    ['Дифавтомат 4P C20 30 мА тип A', 'Дифференциальный автомат IEK АВДТ 32 20А (С) 30мА 6кА тип A']
  ])('%s is not %s', (want, got) => {
    expect(names(part(want, 10, 'м'), [offer('a', got, 10)])).toEqual([]);
  });

  it('takes the cable written with a star and the brand Автопровод', () => {
    expect(names(part('ВВГнг(А)-LS 3×1,5', 10, 'м'), [offer('a', 'Кабель ВВГп нг-LS 3*1.5 Гост', 3)])).toHaveLength(1);
    expect(names(part('ВВГнг(А)-LS 3×1,5', 10, 'м'), [offer('a', 'Кабель силовой Автопровод ВВГ-Пнг(А) -LS 3х1.5-0.66 (30м, черный)', 95)])).toHaveLength(1);
    expect(names(part('Дифавтомат 4P C16 30 мА'), [offer('a', 'АВДТ34 C16 30мА IEK', 80)])).toHaveLength(1);
  });

  it('wants a bus with enough holes', () => {
    const bus = part('Шина N (нулевая)', 1, 'шт', 'ввод 12 отв.');
    expect(names(bus, [offer('a', 'Шина N "ноль" 6х9-8 DEKRON', 1), offer('a', 'Шина N "ноль" 6х9-14 DEKRON', 3), offer('a', 'Шина N нулевая', 2)])).toEqual(['Шина N "ноль" 6х9-14 DEKRON', 'Шина N нулевая']);
  });
});

describe('best price', () => {
  it('compares what has to be paid, with whole packs', () => {
    const tips = part('Наконечник НШВИ 2,5 мм²', 40);
    const found = findOffers(tips, indexOffers([offer('a', 'Наконечник НШВИ 2,5-8 (500шт)', 15), offer('b', 'Наконечник НШВИ 2,5-8 (100шт)', 5)]));
    expect(found[0]).toMatchObject({ src: 'b', price: 0.05, pack: 100 });
  });

  it('does not take an unlikely price or short pieces for a long line', () => {
    const cable = part('ВВГнг(А)-LS 3×2,5', 113, 'м');
    const found = findOffers(cable, indexOffers([offer('a', 'ВВГнг(А)-LS 3х2,5', 0.4), offer('b', 'ВВГнг(А)-LS 3х2,5 (5м)', 20), offer('c', 'ВВГнг(А)-LS 3х2,5', 5)]));
    expect(found.map(o => [o.src, o.doubt])).toEqual([['c', undefined], ['b', 'coil'], ['a', 'price']]);
    expect(pickFrom(found, ['a'])).toBeUndefined();
  });

  it('finds the best one and two shops and says how much more they cost', () => {
    const items = [part('Автомат 1P C16', 10), part('Автомат 1P C10', 1), part('Автомат 1P B10', 1)];
    const plans = buyPlans(rows(items, [
      offer('x', 'Автомат 1P C16', 5), offer('y', 'Автомат 1P C10', 5), offer('z', 'Автомат 1P B10', 5),
      offer('y', 'Автомат 1P C16', 6), offer('y', 'Автомат 1P B10', 7), offer('x', 'Автомат 1P C10', 6)
    ]));
    expect(plans.map(p => [p.id, [...p.shops].sort().join(), p.total, p.over, p.n])).toEqual([['best', 'x,y,z', 60, 0, 3], ['two', 'x,z', 61, 1, 3], ['one', 'y', 72, 12, 3]]);
  });

  it('counts the difference only on the positions the shop has', () => {
    const plans = buyPlans(rows([part('Автомат 1P C16', 10), part('Автомат 1P C10', 1)], [offer('x', 'Автомат 1P C16', 5), offer('y', 'Автомат 1P C10', 5)]));
    expect(plans.map(p => [p.id, p.n, p.over])).toEqual([['best', 2, 0], ['one', 1, 0]]);
    expect(buyPlans(rows([part('Автомат 1P C16')], []))).toEqual([]);
  });

  it('makes a list for every shop with links and packs', () => {
    const item = part('Наконечник НШВИ 2,5 мм²', 140);
    const chosen = { ...offer('Ш', 'НШВИ 2,5 (100шт)', 0.05), pack: 100, whole: 5, url: 'https://wsd.by/a' };
    expect(shopLists([{ item, chosen }, { item, chosen: null }])).toBe('Ш\n- НШВИ 2,5 (100шт): 140 шт, 2 уп. по 100 шт, 5,00 BYN\n  https://wsd.by/a');
  });
});

describe('collected prices', () => {
  const now = Date.parse('2026-12-23T10:00:00Z');
  const day = (at: string, goods: unknown = [['Автомат', 5, '/a']], id = 'wsd') => ({ shops: [{ id, at, goods, base: 'https://evil.example' }] });
  it('reads known shops and builds the link from the known address', () => {
    expect(readShopPrices(day('2026-12-23'), now)).toEqual([{ id: 'wsd', name: 'wsd.by', at: '2026-12-23', offers: [{ name: 'Автомат', price: 5, src: 'wsd.by', url: 'https://wsd.by/a' }] }]);
    expect(readShopPrices(day('2026-12-23', undefined, '21vek'), now)[0].offers[0].url).toBe('https://www.21vek.by/a');
  });
  it('drops old days, unknown shops and broken rows', () => {
    expect(readShopPrices(day('2026-12-01'), now)).toEqual([]);
    expect(readShopPrices(day('2026-12-23', undefined, 'x'), now)).toEqual([]);
    expect(readShopPrices(day('2026-12-23', [['A', -1, '/a'], ['A', 1, '//b'], ['A', 1, 'javascript:x'], ['', 1, '/a'], 5]), now)).toEqual([]);
    [null, 5, {}, { shops: 1 }, { shops: [null] }].forEach(v => expect(readShopPrices(v, now)).toEqual([]));
  });
});
