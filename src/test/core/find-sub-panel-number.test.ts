import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { numbered } from '../../core/boards';
import { findGroups } from '../../core/passfind';
import { cfg, line } from '../integration/flats';

it('finds the breaker of a sub panel by the number printed in the passport', () => {
  const a = calcAll([
    line('s', 'Свет', 'light', 10, [['Люстра', 60, 1]], { zone: 'Дом' }),
    line('f', 'Питание бани', 'power', 25, [], { zone: 'Баня', feed: { ko: 1, away: true } }),
    line('b', 'Розетки', 'socket', 8, [['Чайник', 2000, 1]], { zone: 'Предбанник', board: 'f' })
  ], cfg({ obj: 'house' }));
  const printed = numbered(a).find(x => x.x.l.id === 'b')?.doc ?? '';
  expect(printed).toMatch(/ Г1$/);
  expect(findGroups(a, 'Г1').map(h => h.lid)).toContain('b');
  expect(findGroups(a, printed).map(h => h.lid)).toEqual(['b']);
});
