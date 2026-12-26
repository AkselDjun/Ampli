import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { parseRooms } from '../../core/roomtext';
import { assemble } from '../../core/rooms';
import { defaultCfg, mkLine } from '../../core/templates';

it('плита из сообщения заказчика получает УЗО типа A, как электроплита из справочника', () => {
  const lines = assemble(parseRooms('Кухня: плита 7 кВт, чайник').rooms);
  const stove = calcAll(lines, defaultCfg()).rows.find(x => x.l.apps.some(p => /плита/i.test(p.name)));
  expect(stove?.r.In).toBe(32);
  expect(calcAll([mkLine('Плита', 'power', 8, [['Электроплита', 7000, 1]])], defaultCfg()).rows[0].r.rcdA).toBe(true);
  expect(stove?.r.rcdA).toBe(true);
});
