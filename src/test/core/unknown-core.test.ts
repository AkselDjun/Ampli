import { describe, expect, it } from 'vitest';
import { normPart } from '../../core/partdata';
import type { Part, PartCable } from '../../core/partdata';
import { checkLine, fitIn } from '../../core/partcheck';

const part = (cable: PartCable, In: number, three = true): Part => normPart({ scen: 'room', net: { supply: 3 }, lines: [{ id: 'l', type: 'power', three, sure: 'yes', cable }], devs: [{ id: 'd', kind: 'mcb', In, sure: 'yes', line: 'l' }] }) as Part;
const amp = (cable: PartCable, In: number, three = true) => {
  const p = part(cable, In, three);
  return checkLine(p, p.lines[0]).rows.find(r => r.id === 'amp');
};

describe('трёхфазный кабель, у которого неизвестен материал или сечение жилы', () => {
  it('10 и 16 мм² без материала: ток меди не принимается за известный', () => {
    expect(amp({ sec: 10 }, 40)).toMatchObject({ k: 'check', need: 'материал жилы', text: 'Медь держит 50 А, алюминий меньше, его тока в таблице Ampli нет.' });
    expect(amp({ sec: 16 }, 63)).toMatchObject({ k: 'check', need: 'материал жилы' });
  });

  it('автомат больше тока меди остаётся нарушением', () => {
    expect(amp({ sec: 10 }, 63)).toMatchObject({ k: 'bad' });
  });

  it('автомат, который держит даже алюминий 6 мм², подходит, и подбор не выше него', () => {
    expect(amp({ sec: 10 }, 25)).toMatchObject({ k: 'ok' });
    expect(fitIn(part({ sec: 10 }, 40).lines[0])).toBe(25);
  });

  it('алюминий без сечения просит сечение, а не объявляет нарушение', () => {
    expect(amp({ metal: 'al' }, 40)).toMatchObject({ k: 'check', need: 'сечение жилы', text: 'Без сечения не видно, выдержит ли алюминий автомат 40 А.' });
    expect(amp({ metal: 'al' }, 10)).toMatchObject({ k: 'ok' });
  });

  it('известная жила и однофазные линии проверяются как раньше', () => {
    expect(amp({ metal: 'cu', sec: 10 }, 40)).toMatchObject({ k: 'ok' });
    expect(amp({ metal: 'al', sec: 6 }, 32)).toMatchObject({ k: 'bad' });
    expect(amp({ metal: 'al', sec: 10 }, 40)).toMatchObject({ k: 'check', need: 'допустимый ток кабеля' });
    expect(amp({ sec: 10 }, 40, false)).toMatchObject({ k: 'ok' });
    expect(amp({}, 80)).toMatchObject({ k: 'bad' });
  });
});
