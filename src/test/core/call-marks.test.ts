import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { callSetLine, callSetSym, callVerdict, markLabel } from '../../core/callout';
import { defaultCfg, mkLine } from '../../core/templates';

const line = mkLine('Розетки: кухня', 'socket', 12, [['Чайник', 2000, 1]]);
const a = calcAll([line], defaultCfg());

it('смена обращения с «Выбивает УЗО» на «Выбивает автомат» оставляет отметку: слова те же', () => {
  const c = callSetSym(callSetLine(callSetSym(undefined, 'rcd'), line.id, 'm', 'trip'), 'mcb');
  expect(markLabel(c.sym, c.lines?.[line.id]?.m)).toBe('Отключает без приборов');
});

it('отметка «Нет питания» не превращается в «Отключает без приборов» при смене обращения', () => {
  const off = callSetLine(callSetSym(undefined, 'off'), line.id, 'm', 'trip');
  expect(markLabel(off.sym, off.lines?.[line.id]?.m)).toBe('Нет питания');
  const c = callSetSym(off, 'rcd');
  expect(markLabel(c.sym, c.lines?.[line.id]?.m)).not.toBe('Отключает без приборов');
  expect(callVerdict(c, a).findings.map(f => f.text)).toEqual([]);
});
