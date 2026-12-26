import { describe, expect, it } from 'vitest';
import { planDraft, planRooms, readPlanText } from '../../core/plan';

const units = (text: string, what: string): number => {
  const d = planDraft({ name: 'Квартира', house: false, elec: true, supply: 1, alloc: 12, rooms: planRooms(false, readPlanText(text)), text });
  return d.content.lines.flatMap(l => l.apps).filter(a => a.name.includes(what)).reduce((s, a) => s + Number(a.n), 0);
};

describe('число приборов из описания', () => {
  it('«три кондиционера в спальнях и гостиной» это три кондиционера, а не девять', () => {
    expect(units('трёшка, кондиционеры в спальнях', 'Кондиционер')).toBe(2);
    expect(units('трёшка, 3 кондиционера в спальнях и гостиной', 'Кондиционер')).toBe(3);
    expect(units('трёшка, 2 кондиционера в спальнях', 'Кондиционер')).toBe(2);
    expect(units('двушка, 2 тёплых пола в ванной и на кухне', 'Тёплый пол')).toBe(2);
  });
});
