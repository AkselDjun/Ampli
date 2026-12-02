import { describe, expect, it } from 'vitest';
import { isWetRoom } from '../../core/wet';

describe('isWetRoom', () => {
  it.each([
    'Ванная', 'ванная комната', 'Ванна', 'САНУЗЕЛ', 'Санузел гостевой', 'С/у', 'с/у 2', 'Душ', 'Душевая',
    'Баня', 'Сауна', 'Парилка', 'Бассейн', 'Постирочная', 'Прачечная', 'Совмещённый санузел'
  ])('treats «%s» as a wet room', name => {
    expect(isWetRoom(name)).toBe(true);
  });

  it.each(['Кухня', 'Спальня', 'Гостиная', 'Коридор', 'Кабинет', 'Банкетный зал', 'Сушилка-кладовая', '', '   '])('does not treat «%s» as a wet room', name => {
    expect(isWetRoom(name)).toBe(false);
  });

  it('handles a missing room', () => {
    expect(isWetRoom(undefined)).toBe(false);
  });
});
