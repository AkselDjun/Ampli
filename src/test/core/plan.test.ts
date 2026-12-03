import { describe, expect, it } from 'vitest';
import { PLAN_NOTE_MAX, SOCKET_SPLIT_W, planCounts, planDraft, readPlanText } from '../../core/plan';
import { calcAll } from '../../core/calc';
import { isWetRoom } from '../../core/wet';
import type { Line } from '../../core/types';

const flat = { name: 'Квартира', house: false, elec: true, supply: 1, alloc: 15 };
const appNames = (lines: Line[]): string[] => lines.flatMap(l => l.apps.map(a => a.name.replace(/^[^:]+: /, '')));
const lineWith = (lines: Line[], app: string): Line[] => lines.filter(l => l.apps.some(a => a.name.endsWith(app)));

describe('plan text hints', () => {
  it('reads room counts from short Russian descriptions', () => {
    expect(readPlanText('Трёшка, раздельный санузел, балкон').counts).toEqual({ room: 3, bath: 1, wc: 1, balcony: 1 });
    expect(readPlanText('двухкомнатная, совмещённый санузел').counts).toEqual({ room: 2, bath: 1, wc: 0 });
    expect(readPlanText('4-комнатная квартира, две лоджии').counts).toEqual({ room: 4, balcony: 2 });
    expect(readPlanText('Студия 30 м²').counts).toEqual({ room: 1, kitchen: 0 });
    expect(readPlanText('3 спальни и гостиная').counts).toEqual({ room: 4 });
    expect(readPlanText('').counts).toEqual({});
  });

  it('lists appliances it recognised with the room they go to', () => {
    const t = readPlanText('индукция и духовка, посудомойка; бойлер, тёплый пол в ванной, кондиционеры в спальнях');
    expect(t.found.map(f => f.id)).toEqual(['induction', 'oven', 'dish', 'heater', 'floor', 'ac']);
    expect(t.found.find(f => f.id === 'ac')?.where).toEqual(['bedrooms']);
    expect(t.found.find(f => f.id === 'floor')?.where).toEqual(['bath']);
  });
});

describe('plan counts', () => {
  it('keeps the counts the electrician changed and fills the rest from the text', () => {
    const base = planCounts(false);
    const c = planCounts(false, { counts: { room: 3, wc: 1 }, touched: { room: 2 } });
    expect(c.room).toBe(2);
    expect(c.wc).toBe(1);
    expect(c.kitchen).toBe(base.kitchen);
  });
});

describe('draft project from a floor plan', () => {
  it('builds rooms and groups for a typical three-room flat', () => {
    const d = planDraft({ ...flat, counts: { room: 3, kitchen: 1, bath: 1, wc: 1, hall: 1, balcony: 1 }, text: 'индукция, духовка, посудомойка, бойлер, тёплый пол в ванной, кондиционеры в спальнях, детская' });
    expect(d.rooms.map(r => r.name)).toEqual(['Гостиная', 'Спальня', 'Детская', 'Кухня', 'Ванная', 'Туалет', 'Коридор', 'Балкон']);
    const L = d.content.lines;
    expect(lineWith(L, 'Индукционная варочная панель')[0]).toMatchObject({ type: 'power', zone: 'Кухня' });
    expect(appNames(L)).not.toContain('Варочная панель');
    expect(lineWith(L, 'Водонагреватель')[0]).toMatchObject({ type: 'power', zone: 'Ванная', wet: true });
    expect(lineWith(L, 'Тёплый пол')[0]).toMatchObject({ zone: 'Ванная', wet: true });
    expect(lineWith(L, 'Кондиционер').map(l => [l.name, l.zone])).toEqual([['Кондиционер: Спальня', 'Комнаты']]);
    expect(new Set(L.map(l => l.zone))).toEqual(new Set(['Комнаты', 'Кухня', 'Ванная']));
    expect(d.found.length).toBe(6);
    const kitchen = L.filter(l => l.type === 'socket' && l.zone === 'Кухня');
    expect(kitchen.length).toBe(2);
    kitchen.forEach(l => expect(l.apps.reduce((s, a) => s + Number(a.w) * Number(a.n), 0)).toBeLessThanOrEqual(SOCKET_SPLIT_W));
  });

  it('never mixes wet rooms with dry ones in one group and marks every wet group', () => {
    const d = planDraft({ ...flat, counts: { room: 3, kitchen: 1, bath: 2, wc: 1, hall: 1, balcony: 1 }, text: 'стиральная, сушильная машина, бойлер' });
    d.content.lines.forEach(l => {
      if (l.type === 'light') return;
      expect(!!l.wet).toBe(isWetRoom(l.zone));
    });
    expect(d.content.lines.filter(l => l.wet).every(l => l.zone && isWetRoom(l.zone))).toBe(true);
  });

  it('leaves the stove out for a gas kitchen unless the text asks for it', () => {
    const gas = planDraft({ ...flat, elec: false, counts: planCounts(false), text: '' });
    expect(appNames(gas.content.lines)).not.toContain('Варочная панель');
    expect(appNames(gas.content.lines)).not.toContain('Духовой шкаф');
    const oven = planDraft({ ...flat, elec: false, counts: planCounts(false), text: 'электродуховка' });
    expect(appNames(oven.content.lines)).toContain('Духовой шкаф');
  });

  it('turns a flat without a kitchen into a studio with a kitchen-living room', () => {
    const d = planDraft({ ...flat, counts: { room: 1, kitchen: 0, bath: 1, wc: 0, hall: 1, balcony: 0 }, text: '' });
    expect(d.rooms[0]).toMatchObject({ name: 'Кухня-гостиная', kitchen: true });
    expect(lineWith(d.content.lines, 'Чайник')[0].zone).toBe('Кухня-гостиная');
  });

  it('takes rooms written as "Room: appliances" from the description', () => {
    const d = planDraft({ ...flat, counts: planCounts(false), text: 'Кухня: кофемашина 1450\nГардеробная: светильник 30' });
    expect(appNames(d.content.lines)).toEqual(expect.arrayContaining(['Кофемашина', 'Светильник']));
    expect(d.rooms.filter(r => r.name === 'Кухня')).toHaveLength(1);
    expect(d.rooms.some(r => r.name === 'Гардеробная')).toBe(true);
  });

  it('sets up a house: three phases, SIP input and outdoor groups', () => {
    const d = planDraft({ ...flat, house: true, supply: 3, alloc: 15, counts: planCounts(true), text: 'электрокотёл, зарядка для электромобиля' });
    expect(d.content.cfg).toMatchObject({ obj: 'house', supply: 3, alloc: 15 });
    const out = d.content.lines.filter(l => l.out);
    expect(out.length).toBeGreaterThan(0);
    expect(out.every(l => l.zone === 'Улица')).toBe(true);
    expect(lineWith(d.content.lines, 'Электрокотёл')).toHaveLength(1);
    expect(new Set(d.content.lines.map(l => l.phase)).size).toBeGreaterThan(1);
  });

  it('gives a draft the calculation accepts with a breaker for every group', () => {
    const d = planDraft({ ...flat, counts: { room: 2, kitchen: 1, bath: 1, wc: 1, hall: 1, balcony: 1 }, text: 'двушка, индукция, бойлер, стиралка, кондиционер в спальне' });
    const r = calcAll(d.content.lines, d.content.cfg);
    expect(r.rows).toHaveLength(d.content.lines.length);
    expect(r.rows.every(x => (x.r.In ?? 0) > 0)).toBe(true);
    expect(d.content.sample).toBe(false);
  });

  it('limits a long description', () => {
    expect(readPlanText('индукция '.repeat(PLAN_NOTE_MAX)).found).toHaveLength(1);
  });
});
