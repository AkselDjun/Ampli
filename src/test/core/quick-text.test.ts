import { describe, expect, it } from 'vitest';
import { parseApps } from '../../core/quick';
import { parseRooms } from '../../core/roomtext';

const short = (t: string) => parseApps(t).apps.map(a => [a.w, a.n]);

describe('список приборов текстом', () => {
  it('мощность берётся из числа с единицей, а не из первого числа в строке', () => {
    const got = ['Бойлер 80 л 2 кВт', 'Плита 3 конфорки 7 кВт', 'ТВ 55" 120 Вт'].map(t => parseApps(t).apps[0]?.w ?? 'не разобрано');
    const want = [2000, 7000, 120];
    got.forEach((w, i) => expect([want[i], 'не разобрано']).toContain(w));
  });

  it('число разрядами через пробел читается целиком', () => {
    expect(short('Чайник 2 200 Вт')).toEqual([[2200, 1]]);
  });

  it('количество не теряется: русская «х» и сто штук', () => {
    expect(short('лампы 60 x5')).toEqual([[60, 5]]);
    expect(short('лампы 60 х5')).toEqual([[60, 5]]);
    expect(short('Лампы 5х60 Вт')).toEqual([[60, 5]]);
    expect(short('Светильник 7 Вт 100 шт')).toEqual([[7, 100]]);
  });

  it('комната с номером в сообщении заказчика узнаётся', () => {
    const r = parseRooms('Спальня 1: лампа 40, телевизор 120\nСпальня 2: лампа 60');
    expect(r.rooms.map(x => x.name)).toEqual(['Спальня 1', 'Спальня 2']);
    expect(r.rooms.map(x => x.apps.map(a => a.w))).toEqual([[40, 120], [60]]);
  });
});
