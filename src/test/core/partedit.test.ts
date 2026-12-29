import { describe, expect, test } from 'vitest';
import { calcAll } from '../../core/calc';
import { normPart } from '../../core/partdata';
import type { Part, PartLine } from '../../core/partdata';
import {
  SCENARIOS, addBreaker, addLine, addPoint, addRoom, bindDev, confirmPoints, delDev, delLine, delPoint, draftPoints, expandPart, massPlan, partTitle, patchDev, patchLine,
  patchPoint, roomNames, roomPoints, roomLines, setActs, startPart, stepPoints
} from '../../core/partedit';

const kitchen = (): Part => startPart({ scen: 'room', room: 'Кухня' });
const line = (p: Part, name: string): PartLine => p.lines.find(l => l.name === name) as PartLine;

describe('начало частичных работ', () => {
  test('у каждого сценария есть название и пояснение', () => {
    expect(SCENARIOS.map(s => s.id)).toEqual(['room', 'add', 'power', 'panel', 'move', 'fault', 'finish']);
    for (const s of SCENARIOS) {
      expect(s.title).not.toBe('');
      expect(s.hint).not.toBe('');
    }
  });

  test('любое начало переживает сохранение без изменений', () => {
    for (const s of SCENARIOS) {
      const p = startPart({ scen: s.id, room: 'Кухня', load: 'Варочная панель' });
      expect(normPart(JSON.parse(JSON.stringify(p)))).toEqual(p);
    }
  });

  test('замена кухни начинается с черновика старых линий и точек, но не выдаёт его за осмотр', () => {
    const p = kitchen();
    expect(roomNames(p)).toEqual(['Кухня']);
    expect(p.lines.map(l => [l.name, l.act, l.sure])).toEqual([['Розетки', 'keep', 'no'], ['Свет', 'keep', 'no']]);
    expect(p.lines.every(l => Object.keys(l.cable).length === 0)).toBe(true);
    expect(draftPoints(p, 'Кухня').length).toBe(p.points.length);
    expect(p.devs).toEqual([expect.objectContaining({ kind: 'in', sure: 'no' })]);
    expect(p.devs[0].In).toBeUndefined();
  });

  test('мощный прибор сразу получает новую линию', () => {
    const p = startPart({ scen: 'power', room: 'Кухня', load: 'Варочная панель' });
    expect(p.lines).toHaveLength(1);
    expect(p.lines[0]).toMatchObject({ name: 'Варочная панель', type: 'power', act: 'new', zone: 'Кухня', apps: [{ name: 'Варочная панель', n: 1 }] });
    expect(p.points).toEqual([expect.objectContaining({ k: 'o', act: 'new', line: p.lines[0].id })]);
  });

  test('ванная отмечена мокрой', () => {
    expect(startPart({ scen: 'room', room: 'Ванная' }).lines.every(l => l.wet)).toBe(true);
    expect(kitchen().lines.some(l => l.wet)).toBe(false);
  });

  test('замена щитка сразу отмечает корпус под замену', () => {
    expect(startPart({ scen: 'panel' }).panel.swap).toBe(true);
  });

  test('название объекта собирается из адреса или из работ', () => {
    expect(partTitle({ scen: 'room', room: 'Кухня', address: ' Лесная, 12 ' })).toBe('Лесная, 12');
    expect(partTitle({ scen: 'room', room: 'Кухня', address: '' })).toBe('Кухня');
    expect(partTitle({ scen: 'power', room: 'Кухня', load: 'Водонагреватель', address: '' })).toBe('Водонагреватель');
    expect(partTitle({ scen: 'panel', address: '' })).toBe('Замена щитка');
  });
});

describe('массовые действия', () => {
  test('«Заменить всё» меняет только старое в этой комнате', () => {
    const base = addLine(addRoom(kitchen(), 'Спальня'), { name: 'Розетки спальни', type: 'socket', zone: 'Спальня', act: 'keep' });
    const own = addLine(base, { name: 'Духовой шкаф', type: 'power', zone: 'Кухня', act: 'new' });
    const m = massPlan(own, 'Кухня', 'swap');
    expect(m.next.lines.map(l => [l.name, l.act])).toEqual([['Розетки', 'swap'], ['Свет', 'swap'], ['Розетки спальни', 'keep'], ['Духовой шкаф', 'new']]);
    expect(m.next.points.every(q => q.act === 'swap')).toBe(true);
    expect(m.changes).toContain('Линии: 2');
    expect(m.warns).toEqual([]);
    expect(own.lines[0].act).toBe('keep');
  });

  test('общую с другой комнатой линию не снимает молча', () => {
    const p0 = addRoom(kitchen(), 'Спальня');
    const p = addPoint(p0, { zone: 'Спальня', k: 's', line: line(p0, 'Розетки').id });
    const m = massPlan(p, 'Кухня', 'off');
    expect(line(m.next, 'Розетки').act).toBe('keep');
    expect(line(m.next, 'Свет').act).toBe('off');
    expect(m.next.points.filter(q => q.zone === 'Кухня').every(q => q.act === 'off')).toBe(true);
    expect(m.next.points.find(q => q.zone === 'Спальня')?.act).toBe('keep');
    expect(m.warns).toEqual(['Линия «Розетки» питает и другие комнаты: Спальня. Её оставили.']);
  });

  test('«Остальное оставить» возвращает старое за пределами комнаты, а новое не трогает', () => {
    let p = addLine(addRoom(kitchen(), 'Спальня'), { name: 'Свет спальни', type: 'light', zone: 'Спальня', act: 'swap' });
    p = addLine(p, { name: 'Кондиционер', type: 'power', zone: 'Спальня', act: 'new' });
    p = massPlan(p, 'Кухня', 'swap').next;
    const m = massPlan(p, 'Кухня', 'rest');
    expect(m.next.lines.map(l => l.act)).toEqual(['swap', 'swap', 'keep', 'new']);
  });

  test('если менять нечего, план пустой', () => {
    expect(massPlan(massPlan(kitchen(), 'Кухня', 'swap').next, 'Кухня', 'swap').changes).toEqual([]);
  });

  test('снятый старый автомат линии возвращается, когда линию оставили', () => {
    const p0 = addBreaker(kitchen(), 16);
    const d = p0.devs[p0.devs.length - 1];
    const p = bindDev(p0, d.id, line(p0, 'Розетки').id);
    const off = massPlan(p, 'Кухня', 'off').next;
    expect(setActs(off, { lines: [line(p, 'Розетки').id] }, 'keep').lines[0].act).toBe('keep');
    expect(off.devs.find(x => x.id === d.id)?.act).toBe('keep');
  });
});

describe('правки', () => {
  test('удаление линии чистит аппараты, УЗО и точки', () => {
    let p = addBreaker(kitchen(), 16);
    const id = line(p, 'Розетки').id;
    p = bindDev(p, p.devs[1].id, id);
    p = { ...p, devs: [...p.devs, { id: 'u', kind: 'rcd', act: 'keep', sure: 'yes', In: 40, ma: 30, mod: 2, lines: [id, line(p, 'Свет').id] }] };
    const q = delLine(p, id);
    expect(q.lines).toHaveLength(1);
    expect(q.points.some(x => x.line === id)).toBe(false);
    expect(q.devs.find(d => d.kind === 'mcb')?.line).toBeUndefined();
    expect(q.devs.find(d => d.id === 'u')?.lines).toEqual([line(p, 'Свет').id]);
  });

  test('автомат с неизвестным номиналом остаётся неизвестным, вписанный становится осмотренным', () => {
    const p = addBreaker(kitchen(), undefined);
    const d = p.devs[1];
    expect([d.kind, d.In, d.sure]).toEqual(['mcb', undefined, 'no']);
    expect(patchDev(p, d.id, { In: 25 }).devs[1]).toMatchObject({ In: 25, sure: 'yes' });
    expect(patchDev(p, d.id, { In: 25, sure: 'maybe' }).devs[1].sure).toBe('maybe');
  });

  test('линия принадлежит одному автомату', () => {
    let p = addBreaker(addBreaker(kitchen(), 16), 25);
    const id = line(p, 'Розетки').id;
    p = bindDev(bindDev(p, p.devs[1].id, id), p.devs[2].id, id);
    expect(p.devs.map(d => d.line)).toEqual([undefined, undefined, id]);
    expect(delDev(p, p.devs[2].id).devs).toHaveLength(2);
  });

  test('вписанный кабель поднимает «не знаю» до «осмотрел», а сброс фактов оставляет выбор', () => {
    const p = kitchen();
    const id = line(p, 'Розетки').id;
    expect(patchLine(p, id, { cable: { metal: 'al', sec: 2.5 } }).lines[0].sure).toBe('yes');
    expect(patchLine(p, id, { cable: { metal: 'al' }, sure: 'maybe' }).lines[0].sure).toBe('maybe');
    expect(patchLine(p, id, { cable: { ins: 200 } }).lines[0].sure).toBe('no');
  });

  test('смена металла убирает сечение, которого у него нет', () => {
    const p = patchLine(kitchen(), kitchen().lines[0].id, {});
    const id = p.lines[0].id;
    const cu = patchLine(p, id, { cable: { metal: 'cu', sec: 1.5 } });
    expect(patchLine(cu, id, { cable: { metal: 'al', sec: 1.5 } }).lines[0].cable).toEqual({ metal: 'al' });
  });

  test('подтверждение точек касается только черновика комнаты', () => {
    const p = confirmPoints(kitchen(), 'Кухня');
    expect(draftPoints(p, 'Кухня')).toEqual([]);
    expect(p.points.every(q => q.sure === 'yes')).toBe(true);
  });

  test('счётчик точек добавляет и убирает по одной', () => {
    const p = confirmPoints(kitchen(), 'Кухня');
    const n = (x: Part): number => roomPoints(x, 'Кухня').filter(q => q.k === 's').reduce((s, q) => s + q.n, 0);
    const more = stepPoints(p, 'Кухня', 's', 'keep', 1);
    expect(n(more)).toBe(n(p) + 1);
    let less = more;
    for (let i = 0; i < 20; i++) less = stepPoints(less, 'Кухня', 's', 'keep', -1);
    expect(n(less)).toBe(0);
    expect(less.points.some(q => q.k === 'l')).toBe(true);
  });

  test('первая новая точка без старой линии ждёт выбора линии', () => {
    const p = stepPoints(startPart({ scen: 'panel' }), 'Спальня', 's', 'new', 1);
    expect(p.points[0]).toMatchObject({ zone: 'Спальня', act: 'new', n: 1 });
    expect(p.points[0].line).toBeUndefined();
    expect(roomNames(p)).toContain('Спальня');
  });

  test('точку можно поправить и удалить', () => {
    const p = addPoint(kitchen(), { zone: 'Кухня', k: 'o', act: 'new', name: 'Вытяжка' });
    const q = p.points[p.points.length - 1];
    expect(patchPoint(p, q.id, { act: 'move', m: 2 }).points.find(x => x.id === q.id)).toMatchObject({ act: 'move', m: 2 });
    expect(delPoint(p, q.id).points).toHaveLength(p.points.length - 1);
    expect(roomLines(p, 'Кухня')).toHaveLength(2);
  });
});

describe('расширение до полного проекта', () => {
  test('снятое не переносится, старое помечено «Уже стоит», новое подбирается', () => {
    let p = addBreaker(kitchen(), 16);
    const id = line(p, 'Розетки').id;
    p = bindDev(p, p.devs[1].id, id);
    p = patchLine(p, id, { cable: { metal: 'al', sec: 2.5, pe: 'no', len: 12 } });
    p = setActs(p, { lines: [line(p, 'Свет').id] }, 'off');
    p = patchLine(addLine(p, { name: 'Варочная панель', type: 'power', zone: 'Кухня', act: 'new' }), 'x', {});
    const nl = line(p, 'Варочная панель');
    p = patchLine(p, nl.id, { len: 9, apps: [{ name: 'Варочная панель', w: 7200, n: 1 }] });
    const c = expandPart(p);
    expect(c.lines.map(l => l.name)).toEqual(['Розетки', 'Варочная панель']);
    expect(c.lines[0].have).toEqual(['dev', 'cab']);
    expect(c.lines[0].dev?.In).toBe(16);
    expect(c.lines[0].notes?.[0].t).toContain('алюминий 2,5 мм²');
    expect(c.lines[0].notes?.[0].t).toContain('без PE');
    expect(c.lines[1].have).toBeUndefined();
    const a = calcAll(c.lines, c.cfg);
    expect(a.rows[1].r.In).toBeGreaterThanOrEqual(32);
  });
});
