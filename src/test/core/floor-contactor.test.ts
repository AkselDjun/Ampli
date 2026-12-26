import { expect, it } from 'vitest';
import { floorCalc, floorSpec } from '../../core/floor';
import type { FloorRoom } from '../../core/floor';

it('контактор тёплого пола в спецификации не меньше тока пола', () => {
  const room: FloorRoom = { id: 'r', name: 'Дом', use: 'room', sys: 'cable', area: 120, wpm: 150 };
  const x = floorCalc(room);
  expect(x.amps).toBeGreaterThan(63);
  expect(floorSpec([room]).some(i => i.name.startsWith('Контактор'))).toBe(true);
  expect(x.contactor).toBeGreaterThanOrEqual(x.amps);
});
