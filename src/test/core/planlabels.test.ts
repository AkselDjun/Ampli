import { describe, expect, it } from 'vitest';
import { readPlanLabels, readPlanScans } from '../../core/planlabels';
import { planDraft, planCounts } from '../../core/plan';

const SCAN = `Кухня

Гостиная

Спальня

10,2 м?

а

18,4 м?

13,1 м:

Спальня

12,0 м?

Детская

Коридор

12 м

8,6 мг

Ванная

Су

1.4`;

describe('room labels read from a floor plan photo', () => {
  it('counts rooms by their labels in noisy recognised text', () => {
    const r = readPlanLabels(SCAN);
    expect(r.counts).toEqual({ room: 4, kitchen: 1, bath: 1, wc: 1, hall: 1 });
    expect(r.names).toEqual(['Гостиная', 'Спальня', 'Спальня', 'Детская']);
    expect(r.labels.map(l => l.name)).toEqual(['Гостиная', 'Спальня', 'Детская', 'Кухня', 'Ванная', 'Туалет', 'Коридор']);
    expect(r.labels.find(l => l.name === 'Спальня')?.n).toBe(2);
  });

  it('treats a single toilet label without a bathroom as a combined bathroom', () => {
    const r = readPlanLabels('Жилая 17,4\nКухня 8,1\nС/у 3,9\nПрихожая 5,2\nЛоджия 3,0');
    expect(r.counts).toEqual({ room: 1, kitchen: 1, bath: 1, wc: 0, hall: 1, balcony: 1 });
    expect(r.names).toEqual([]);
  });

  it('reads separate and combined bathrooms by their usual names', () => {
    expect(readPlanLabels('Ванная\nТуалет\nКухня\nЖилая комната').counts).toMatchObject({ bath: 1, wc: 1 });
    expect(readPlanLabels('Санузел 4,2\nСанузел 2,1\nКухня').counts).toMatchObject({ bath: 1, wc: 1 });
    expect(readPlanLabels('Совмещённый санузел\nКухня\nКомната').counts).toMatchObject({ bath: 1, wc: 0 });
    expect(readPlanLabels('Ванная\nУборная\nКухня\nЖилая').counts).toMatchObject({ bath: 1, wc: 1 });
  });

  it('turns a kitchen-living room into a living room without a separate kitchen', () => {
    const r = readPlanLabels('Кухня-гостиная 24,5\nСпальня 12\nСанузел 4');
    expect(r.counts).toMatchObject({ room: 2, kitchen: 0 });
    expect(r.names).toEqual(['Кухня-гостиная', 'Спальня']);
  });

  it('copes with Latin look-alike letters and capitals from recognition', () => {
    const r = readPlanLabels('KYXHЯ\nCПAЛЬHЯ\nKOPИДOP\nBAHHAЯ');
    expect(r.counts).toEqual({ room: 1, kitchen: 1, bath: 1, wc: 0, hall: 1 });
  });

  it('ignores storage rooms, numbers and stray letters', () => {
    const r = readPlanLabels('Гардеробная 3,1\nКладовая\n12,4\nм²\nа\nКухня\nКомната');
    expect(r.counts).toEqual({ room: 1, kitchen: 1 });
  });

  it('gives nothing when there are no room labels', () => {
    const r = readPlanLabels('12,4 м²\n8,1\nМасштаб 1:100');
    expect(r.counts).toEqual({});
    expect(r.labels).toEqual([]);
    expect(readPlanLabels('').labels).toEqual([]);
  });

  it('keeps counts within the limits of the room steppers', () => {
    const r = readPlanLabels(Array.from({ length: 12 }, () => 'Спальня').join('\n'));
    expect(r.counts.room).toBe(8);
  });
});

describe('draft from a recognised floor plan', () => {
  it('names living rooms as they are labelled on the photo', () => {
    const r = readPlanLabels(SCAN);
    const d = planDraft({ name: 'Кв', house: false, elec: true, supply: 1, alloc: 15, counts: planCounts(false, { counts: r.counts }), text: '', names: r.names });
    const names = d.rooms.map(x => x.name);
    expect(names).toEqual(expect.arrayContaining(['Гостиная', 'Спальня', 'Спальня 2', 'Детская', 'Кухня', 'Ванная', 'Туалет', 'Коридор']));
    expect(names).not.toContain('Спальня 3');
  });

  it('fills the rest with usual names when the electrician adds rooms', () => {
    const d = planDraft({ name: 'Кв', house: false, elec: true, supply: 1, alloc: 15, counts: planCounts(false, { counts: { room: 3 } }), text: '', names: ['Детская'] });
    const living = d.rooms.map(x => x.name).filter(n => /Детская|Гостиная|Спальня|Комната/.test(n));
    expect(living).toEqual(['Детская', 'Гостиная', 'Спальня']);
  });

  it('drops photo names beyond the number of living rooms', () => {
    const d = planDraft({ name: 'Кв', house: false, elec: true, supply: 1, alloc: 15, counts: planCounts(false, { counts: { room: 1 } }), text: '', names: ['Гостиная', 'Спальня'] });
    expect(d.rooms.map(x => x.name)).not.toContain('Спальня');
  });
});

describe('several readings of one photo', () => {
  it('keeps the most rooms each reading found', () => {
    const a = 'Кухня\nГостиная\nСпальня\nСпальня\nДетская\nКоридор';
    const b = 'Кухня\nГостиная Спальня\nДетская Коридор\nВанная С/у';
    const r = readPlanScans([a, b]);
    expect(r.counts).toEqual({ room: 4, kitchen: 1, bath: 1, wc: 1, hall: 1 });
    expect(r.names).toEqual(['Гостиная', 'Спальня', 'Спальня', 'Детская']);
    expect(r.labels.map(l => l.name + (l.n > 1 ? ' × ' + l.n : ''))).toEqual(['Гостиная', 'Спальня × 2', 'Детская', 'Кухня', 'Ванная', 'Туалет', 'Коридор']);
  });

  it('gives nothing when no reading found labels', () => {
    expect(readPlanScans(['12,4', '']).labels).toEqual([]);
    expect(readPlanScans([]).counts).toEqual({});
  });
});
