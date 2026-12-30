import { expect, it } from 'vitest';
import { DEDICATED_RX } from '../../core/autofill';
import { BOILER_RX } from '../../core/house';
import { isHeat } from '../../core/norms';

it.each(['Светильник в котельной', 'Свет: котельная', 'Розетка котельной'])('does not take %s for a boiler', name => {
  expect([isHeat(name), BOILER_RX.test(name), DEDICATED_RX.test(name)]).toEqual([false, false, false]);
});

it.each(['Электрокотёл', 'Котел отопления'])('still knows %s', name => {
  expect([isHeat(name), BOILER_RX.test(name), DEDICATED_RX.test(name)]).toEqual([true, true, true]);
});
