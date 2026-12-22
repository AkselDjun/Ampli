import { describe, expect, it } from 'vitest';
import { PLAN_NOTE_MAX, SOCKET_SPLIT_W, planDraft, planRooms, readPlanText } from '../../core/plan';
import { calcAll } from '../../core/calc';
import { isWetRoom } from '../../core/wet';
import type { Line } from '../../core/types';

const flat = { name: 'Квартира', house: false, elec: true, supply: 1, alloc: 15 };
const base = (house = false, text = '') => planRooms(house, readPlanText(text));
const list = (...names: string[]) => names.map(name => ({ name }));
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

describe('list of rooms for the draft', () => {
  const names = (house: boolean, text: string) => planRooms(house, readPlanText(text)).map(r => r.name);

  it('starts with the usual rooms and follows the description', () => {
    expect(names(false, '')).toEqual(['Комната', 'Кухня', 'Ванная', 'Коридор']);
    expect(names(true, '')).toEqual(['Гостиная', 'Спальня', 'Спальня 2', 'Кухня', 'Ванная', 'Туалет', 'Коридор']);
    expect(names(false, 'трёшка с детской, раздельный санузел, балкон')).toEqual(['Гостиная', 'Спальня', 'Детская', 'Кухня', 'Ванная', 'Туалет', 'Коридор', 'Балкон']);
    expect(names(false, 'студия')).toEqual(['Кухня-гостиная', 'Ванная', 'Коридор']);
  });

  it('adds rooms outside the usual set and skips the ones the client does not want', () => {
    expect(names(true, 'гараж, котельная, постирочная и гардеробная')).toEqual(expect.arrayContaining(['Гараж', 'Котельная', 'Постирочная', 'Гардеробная']));
    expect(names(false, 'двушка без балкона, кухня-столовая')).toEqual(['Кухня-гостиная', 'Спальня', 'Ванная', 'Коридор']);
  });

  it('keeps every room from the plan and marks the ones it had to add', () => {
    const r = planRooms(false, readPlanText('трёшка'), [
      { name: 'Спальня', kind: 'bedroom', area: 12 }, { name: 'Спальня', kind: 'bedroom', area: 10 },
      { name: 'Кухня', kind: 'kitchen' }, { name: 'Кладовая', kind: 'storage', area: 1.4, guess: true }, { name: 'Коридор', kind: 'hall' }
    ]);
    expect(r).toEqual([
      { name: 'Спальня', area: 12, from: 'photo' }, { name: 'Спальня 2', area: 10, from: 'photo' }, { name: 'Кухня', from: 'photo' },
      { name: 'Кладовая', area: 1.4, from: 'area' }, { name: 'Коридор', from: 'photo' }, { name: 'Ванная', from: 'added' }
    ]);
  });
});

describe('draft project from a floor plan', () => {
  it('builds rooms and groups for a typical three-room flat', () => {
    const d = planDraft({ ...flat, rooms: list('Гостиная', 'Спальня', 'Детская', 'Кухня', 'Ванная', 'Туалет', 'Коридор', 'Балкон'), text: 'индукция, духовка, посудомойка, бойлер, тёплый пол в ванной, кондиционеры в спальнях, детская' });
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
    const d = planDraft({ ...flat, rooms: list('Гостиная', 'Спальня', 'Спальня', 'Кухня', 'Ванная', 'Ванная', 'Туалет', 'Коридор', 'Балкон'), text: 'стиральная, сушильная машина, бойлер' });
    d.content.lines.forEach(l => {
      if (l.type === 'light') return;
      expect(!!l.wet).toBe(isWetRoom(l.zone));
    });
    expect(d.content.lines.filter(l => l.wet).every(l => l.zone && isWetRoom(l.zone))).toBe(true);
  });

  it('leaves the stove out for a gas kitchen unless the text asks for it', () => {
    const gas = planDraft({ ...flat, elec: false, rooms: base(), text: '' });
    expect(appNames(gas.content.lines)).not.toContain('Варочная панель');
    expect(appNames(gas.content.lines)).not.toContain('Духовой шкаф');
    const oven = planDraft({ ...flat, elec: false, rooms: base(), text: 'электродуховка' });
    expect(appNames(oven.content.lines)).toContain('Духовой шкаф');
  });

  it('turns a flat without a kitchen into a studio with a kitchen-living room', () => {
    const d = planDraft({ ...flat, rooms: base(false, 'студия'), text: 'студия' });
    expect(d.rooms[0]).toMatchObject({ name: 'Кухня-гостиная', kitchen: true });
    expect(lineWith(d.content.lines, 'Чайник')[0].zone).toBe('Кухня-гостиная');
  });

  it('takes rooms written as "Room: appliances" from the description', () => {
    const d = planDraft({ ...flat, rooms: base(), text: 'Кухня: кофемашина 1450\nГардеробная: светильник 30' });
    expect(appNames(d.content.lines)).toEqual(expect.arrayContaining(['Кофемашина', 'Светильник']));
    expect(d.rooms.filter(r => r.name === 'Кухня')).toHaveLength(1);
    expect(d.rooms.some(r => r.name === 'Гардеробная')).toBe(true);
  });

  it('sets up a house: three phases, SIP input and outdoor groups', () => {
    const d = planDraft({ ...flat, house: true, supply: 3, alloc: 15, rooms: base(true), text: 'электрокотёл, зарядка для электромобиля' });
    expect(d.content.cfg).toMatchObject({ obj: 'house', supply: 3, alloc: 15 });
    const out = d.content.lines.filter(l => l.out);
    expect(out.length).toBeGreaterThan(0);
    expect(out.every(l => l.zone === 'Улица')).toBe(true);
    expect(lineWith(d.content.lines, 'Электрокотёл')).toHaveLength(1);
    expect(new Set(d.content.lines.map(l => l.phase)).size).toBeGreaterThan(1);
  });

  it('gives a house garage and boiler room their own groups and puts the terrace outdoors', () => {
    const d = planDraft({ ...flat, house: true, supply: 3, rooms: list('Гостиная', 'Кухня', 'Санузел', 'Постирочная', 'Котельная', 'Гараж', 'Терраса', 'Серверная'), text: 'электрокотёл, бойлер, сушильная машина, зарядка для электромобиля' });
    const L = d.content.lines;
    const zoneOf = (app: string) => lineWith(L, app)[0].zone;
    expect(zoneOf('Электрокотёл')).toBe('Котельная');
    expect(zoneOf('Водонагреватель')).toBe('Котельная');
    expect(zoneOf('Зарядка электромобиля')).toBe('Гараж');
    expect(lineWith(L, 'Стиральная машина')[0]).toMatchObject({ zone: 'Постирочная', wet: true });
    expect(lineWith(L, 'Сушильная машина')[0]).toMatchObject({ zone: 'Постирочная', wet: true });
    expect(L.filter(l => l.out).every(l => l.zone === 'Улица')).toBe(true);
    expect(L.some(l => l.out && l.name.includes('Терраса'))).toBe(true);
    expect(L.some(l => l.name.includes('Серверная'))).toBe(true);
    expect(calcAll(L, d.content.cfg).rows.every(x => (x.r.In ?? 0) > 0)).toBe(true);
  });

  it('numbers rooms with the same name so their groups do not merge', () => {
    const d = planDraft({ ...flat, rooms: list('Ванная', 'Ванная', '', 'Кухня'), text: '' });
    expect(d.rooms.map(r => r.name)).toEqual(['Ванная', 'Ванная 2', 'Помещение', 'Кухня']);
  });

  it('gives a draft the calculation accepts with a breaker for every group', () => {
    const d = planDraft({ ...flat, rooms: list('Гостиная', 'Спальня', 'Кухня', 'Ванная', 'Туалет', 'Коридор', 'Балкон'), text: 'двушка, индукция, бойлер, стиралка, кондиционер в спальне' });
    const r = calcAll(d.content.lines, d.content.cfg);
    expect(r.rows).toHaveLength(d.content.lines.length);
    expect(r.rows.every(x => (x.r.In ?? 0) > 0)).toBe(true);
    expect(d.content.sample).toBe(false);
  });

  it('limits a long description', () => {
    expect(readPlanText('индукция '.repeat(PLAN_NOTE_MAX)).found).toHaveLength(1);
  });
});
