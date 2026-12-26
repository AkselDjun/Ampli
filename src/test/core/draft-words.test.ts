import { describe, expect, it } from 'vitest';
import { planDraft, planRooms, readPlanText } from '../../core/plan';

const floors = (text: string): string[] => {
  const d = planDraft({ name: 'Квартира', house: false, elec: true, supply: 1, alloc: 12, rooms: planRooms(false, readPlanText(text)), text });
  return d.found.filter(f => f.name.startsWith('Тёплый пол')).flatMap(f => f.rooms);
};

describe('слова заказчика про ванную', () => {
  it('«тёплый пол в ванной комнате» это тёплый пол только в ванной, а не ещё и во всех жилых комнатах', () => {
    expect(floors('трёшка, тёплый пол в ванной')).toEqual(['Ванная']);
    expect(floors('трёшка, тёплый пол в ванной комнате')).toEqual(['Ванная']);
  });
});
