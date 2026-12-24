import { describe, expect, it } from 'vitest';
import { ROOM_CHOICES, kindOf, kindTitle, numberNames, saidTitle } from '../../core/roomkinds';

describe('room kinds', () => {
  it('recognises every room offered in the list by its own name', () => {
    ROOM_CHOICES.forEach(name => expect(kindTitle(kindOf(name))).toBe(name));
  });

  it('understands other names and short forms', () => {
    const cases: [string, string][] = [
      ['Спальня 2', 'bedroom'], ['спал.', 'bedroom'], ['Жилая комната', 'room'], ['Ванная комната', 'bath'], ['Детская комната', 'child'],
      ['С/у', 'toilet'], ['Сан. узел', 'toilet'], ['Совмещённый санузел', 'toilet'], ['Прихожая', 'hall'], ['Тамбур', 'hall'], ['Лоджия', 'balcony'],
      ['Кухня-столовая', 'kl'], ['Кухня / гостиная', 'kl'], ['Топочная', 'boiler'], ['Подсобное помещение', 'storage'], ['Душевая', 'bath'],
      ['Серверная', 'other'], ['Банкетная', 'other'], ['', 'other']
    ];
    cases.forEach(([name, kind]) => expect([name, kindOf(name)]).toEqual([name, kind]));
  });

  it('названия с плана остаются своего вида', () => {
    for (const [said, title] of [['прихожая', 'Прихожая'], ['прих.', 'Прихожая'], ['холл', 'Холл'], ['тамбур', 'Тамбур'], ['лоджия', 'Лоджия'], ['веранда', 'Веранда'], ['душевая', 'Душевая'], ['душ', 'Душевая'], ['зал', 'Зал'], ['коридор', 'Коридор'], ['с/у', 'Санузел']]) {
      expect(saidTitle(said, kindOf(said))).toBe(title);
      expect(kindOf(title)).toBe(kindOf(said));
    }
  });

  it('numbers repeated names', () => {
    expect(numberNames(['Спальня', 'спальня', 'Спальня 2', ' '])).toEqual(['Спальня', 'спальня 2', 'Спальня 3', 'Помещение']);
  });
});
