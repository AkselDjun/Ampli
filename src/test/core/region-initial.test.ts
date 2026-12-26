import { expect, it } from 'vitest';
import { refLabor, marketRegion } from '../../core/refprices';

it.each([
  ['г. Лида, ул. П. Бровки, 5', 'town'],
  ['г. Борисов, ул. Д. Сердича, 12', 'town'],
  ['ул. П. Бровки, 5', 'minsk']
])('reads the place of "%s" without taking an initial for a village', (address, region) => {
  const got = marketRegion({ ref: true }, address);
  expect(got).toBe(region);
  expect(refLabor(got).socket).toBe(refLabor(region as 'town' | 'minsk').socket);
});
