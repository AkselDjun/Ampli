import { describe, expect, it } from 'vitest';
import type { SpecItem } from '../../core/types';
import { byGroup, bestOffers, findOffers, indexOffers, lookUp, partGroup, shopQuery } from '../../core/shop';
import { fromBrand, packOf, parseAttrs, setBrand } from '../../core/partname';

const part = (name: string, unit = 'шт'): SpecItem => ({ name, qty: '', note: '', n: 1, unit });
const offer = (name: string, price = 10) => ({ name, price, src: 'п' });
const fits = (want: string, got: string) => bestOffers(part(want), [offer(got)]).length === 1;

describe('names as shops write them', () => {
  it.each([
    ['Выключатель автоматический КЭАЗ 1P C 16А 6кА OptiDin BM63-1C16-УХЛ3 / 260503', '1', 'C', 6],
    ['Выключатель автоматический EKF ВА 47-63 1P 16А (C) 6kA PROxima / mcb4763-6-1-16C-pro', '1', 'C', 6],
    ['Выключатель автоматический ABB S 201 1P (С) 16А 6кА / 2CDS251001R0164', '1', 'C', 6],
    ['Выключатель автоматический IEK ВА 47-29 2Р 16А (С) 4.5кА / MVA20-2-016-C', '2', 'C', 4.5],
    ['Выключатель автоматический IEK ВА 47-60M 2п 16А C 6кА / MVA31-2-016-C', '2', 'C', 6],
    ['Выключатель автоматический Chint NB1-63 1P 16A (В) 6кА (DB) / 179602', '1', 'B', 6],
    ['Автомат 1-полюсный 16А характеристика C 4,5кА', '1', 'C', 4.5]
  ])('reads %s', (name, poles, curve, icu) => {
    expect(parseAttrs(name)).toMatchObject({ kind: 'breaker', poles, curve, amp: 16, icu });
  });

  it('does not take the breaking capacity or the pole count for the rating', () => {
    expect(fits('Автомат 1P C6', 'Выключатель автоматический IEK 1п 16А C 6кА')).toBe(false);
    expect(parseAttrs('Автомат В 2P 25А')).toMatchObject({ poles: '2', amp: 25, curve: 'B' });
    expect(parseAttrs('Автомат 1P 16А кривая D').curve).toBe('D');
    expect(parseAttrs('Автомат 1P 16А с дугогасительной камерой').curve).toBe('');
  });

  it.each([
    'Устройство защитного отключения EKF PROxima ВД-100 2P 40А 30мА тип A / elcb-2-40-30-em-a-pro',
    'Дифференциальный автомат IEK ВД1-63 2P 40А 30мА / MDV10-2-040-030',
    'Устройство защитного отключения Атрион VD15E-2-40-30',
    'УЗО 2P 40/30'
  ])('sees a residual current device without overcurrent protection in %s', name => {
    expect(parseAttrs(name)).toMatchObject({ kind: 'rcd', amp: 40, ma: 30 });
  });

  it('never offers a residual current device in place of a breaker with leakage protection', () => {
    expect(fits('Дифавтомат 2P C40 30 мА', 'Дифференциальный автомат IEK ВД1-63 2P 40А 30мА')).toBe(false);
    expect(fits('Дифавтомат 1P+N C16 30 мА', 'АВДТ32 C16 30мА 1P+N IEK')).toBe(true);
  });

  it('keeps the leakage type, the selective mark, the poles and the breaking capacity', () => {
    expect(fits('УЗО 2P 40 А 30 мА тип F', 'УЗО 2P 40А 30мА тип A')).toBe(false);
    expect(fits('УЗО 2P 40 А 30 мА тип A', 'УЗО 2P 40А 30мА тип B')).toBe(true);
    expect(fits('УЗО 2P 40 А 100 мА', 'УЗО 2P 40А 100мА селективное')).toBe(false);
    expect(fits('УЗО 2P 40 А 100 мА тип A, S', 'УЗО 2P 40А 100мА тип A селективное')).toBe(true);
    expect(fits('Автомат 1P C16', 'Автомат 1P+N C16')).toBe(false);
    expect(fits('Автомат 1P C16, 6 кА', 'Автомат 1P C16 4,5кА')).toBe(false);
    expect(fits('Автомат 1P C16, 6 кА', 'Автомат 1P C16 10кА')).toBe(true);
    expect(fits('УЗИП тип 2 3P+N', 'УЗИП тип 2 1P+N')).toBe(false);
    expect(fits('УЗИП тип 2 1P+N', 'УЗИП тип 3 1P+N')).toBe(false);
  });

  it('knows boards by model, wire by color, contactors, SIP and data cable', () => {
    expect(fits('Щиток на 24 модуля', 'Щит распределительный встраиваемый ЩРВ-П-24 IP41')).toBe(true);
    expect(fits('Провод ПуГВ (ПВ3) 6 мм² синий', 'ПуГВ 1х6 синий')).toBe(true);
    expect(fits('Провод ПуГВ (ПВ3) 6 мм² синий', 'ПуГВ 1х6 коричневый')).toBe(false);
    expect(fits('Провод ПуГВ (ПВ3) 6 мм² синий', 'Провод ПВС 3х6 мм синий')).toBe(false);
    expect(fits('Контактор модульный 2P 25 А', 'Контактор модульный КМ25-20 25А 2НО')).toBe(true);
    expect(fits('Контактор модульный 2P 25 А', 'Контактор модульный КМ20-20 20А 2НО')).toBe(false);
    expect(fits('СИП-4 2×16 мм²', 'Провод СИП-4 2х16')).toBe(true);
    expect(fits('СИП-4 2×16 мм²', 'Зажим для СИП 2х16')).toBe(false);
    expect(fits('Кабель UTP cat.5e', 'Кабель U/UTP кат.5e 4 пары')).toBe(true);
  });
});

describe('names found by the searches of Onliner and 21vek', () => {
  it('matches them to the positions of the spec', () => {
    expect(fits('Дифавтомат 1P+N C16 30 мА', 'Дифференциальный автомат Атрион AD63 1P+N 16A 30mA (С)4.5kA тип АС')).toBe(true);
    expect(fits('Автомат 1P C16', 'Выключатель автоматический Eaton HL-C16/1 1P 16A C 4.5кA 1M / 194731')).toBe(true);
    expect(fits('Провод ПуГВ (ПВ3) 6 мм² жёлто-зелёный', 'Провод силовой Автопровод ПуГВ-1х6 (желто/зеленый)')).toBe(true);
    expect(fits('Труба гофрированная ПВХ 20 мм', 'Труба для кабеля Эра ПВХ d 20мм с зондом Б0042996 (50м, серый)')).toBe(true);
    expect(fits('ВВГнг(А)-LS 3×2,5', 'Кабель силовой Конкорд ВВГнг(А)-LS 3х2.5 ок (N,PE)-0.66 (10м)')).toBe(true);
    expect(fits('УЗИП тип 2 1P+N', 'Ограничитель перенапряжения ETP ОПС1-B 1P+N / 16711')).toBe(false);
    expect(packOf('Провод силовой Автопровод ПуГВ 1х6 (5м, синий)', 'м')).toBe(5);
  });
});

describe('manufacturers', () => {
  it('searches and matches only the manufacturer set for the group', () => {
    expect(setBrand(part('Автомат 1P C16, 6 кА, ABB'))).toBe('ABB');
    expect(setBrand(part('Автомат 1P C16, 4,5 кА'))).toBe('');
    expect(setBrand(part('УЗО 2P 40 А 30 мА тип A, S'))).toBe('');
    expect(shopQuery(part('Автомат 1P C16, 6 кА, ABB'), 'IEK')).toBe('Автоматический выключатель 1P C16 6 кА ABB');
    expect(fits('Автомат 1P C16, ABB', 'Автомат IEK 1P C16')).toBe(false);
    expect(fits('Автомат 1P C16, абб', 'Автомат ABB 1P C16')).toBe(true);
    expect(fromBrand('Автомат Себ 1P', 'Себ')).toBe(true);
  });
  it('puts the preferred manufacturer first and still shows the others', () => {
    const index = indexOffers([offer('Автомат EKF 1P C16', 5), offer('Автомат IEK 1P C16', 7)]);
    expect(findOffers(part('Автомат 1P C16'), index, 'IEK').map(o => o.price)).toEqual([7, 5]);
    expect(findOffers(part('Автомат 1P C16'), index).map(o => o.price)).toEqual([5, 7]);
  });
});

describe('packs', () => {
  it('reads the pack size from the name', () => {
    expect(packOf('Наконечник НШВИ 2,5-8 (100шт)', 'шт')).toBe(100);
    expect(packOf('Труба гофр. 20 мм (бухта 100 м)', 'м')).toBe(100);
    expect(packOf('Кабель ВВГнг(А)-LS 3х2,5 (100 м)', 'м')).toBe(100);
    expect(packOf('Провод ПуГВ 1х6 мм²', 'м')).toBe(1);
  });
  it('splits the pack price only when a single piece cannot cost that much', () => {
    const one = (price: number) => findOffers(part('Наконечник НШВИ 2,5 мм²'), indexOffers([offer('Наконечник НШВИ 2,5-8 (100шт)', price)]))[0];
    expect(one(12)).toMatchObject({ price: 0.12, pack: 100, whole: 12 });
    expect(one(0.13)).toMatchObject({ price: 0.13, pack: 1 });
  });
});

describe('manual search in price lists', () => {
  const index = indexOffers([offer('Автомат ВА47-29 1P 16А (C) IEK', 7), offer('Автомат ВА47-29 1P 25А (C) IEK', 8), offer('Колодка клеммная нулевая', 3), offer('Лампа 16 Вт', 2)]);
  it('puts the closest names first and forgives word endings', () => {
    expect(lookUp(part('Автомат 1P C16'), 'автоматы c16 iek', index)[0].name).toContain('16А');
    expect(lookUp(part('Шина N (нулевая)'), 'колодка нулевой', index).map(o => o.price)).toEqual([3]);
    expect(lookUp(part('Шина N (нулевая)'), '  ', index)).toEqual([]);
  });
});

describe('shopping list sections', () => {
  it('sorts parts by where they are used', () => {
    expect(partGroup('Автомат 1P C16')).toBe('Щиток и аппараты');
    expect(partGroup('Реле приоритета нагрузки')).toBe('Щиток и аппараты');
    expect(partGroup('Шина PE (заземления)')).toBe('Щиток и аппараты');
    expect(partGroup('Главная заземляющая шина (ГЗШ)')).toBe('Ввод в дом и заземление');
    expect(partGroup('Зажим анкерный для СИП')).toBe('Ввод в дом и заземление');
    expect(partGroup('ВВГнг(А)-LS 3×2,5')).toBe('Кабель и провод');
    expect(partGroup('Щиток слаботочный встраиваемый')).toBe('Слаботочка');
    expect(partGroup('Гофротрубка 16 мм для датчика пола')).toBe('Тёплый пол');
    expect(partGroup('Нагревательный мат 150 Вт/м² 3 м²')).toBe('Тёплый пол');
    expect(byGroup([{ item: part('Нечто') }]).map(g => g.group)).toEqual(['Прочее']);
  });
});
