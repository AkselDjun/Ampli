import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { PART_KO, PART_MAX, newPart, normPart } from '../../core/partdata';

describe('данные частичных работ', () => {
  it('новый проект пустой и ничего не выдаёт за известное', () => {
    expect(newPart('power')).toEqual({ scen: 'power', rooms: [], lines: [], devs: [], points: [], panel: { sure: 'no' }, net: { supply: 1, ko: PART_KO, sure: 'no', method: 'wall', walls: 'brick' } });
  });

  it('без сценария данных нет', () => {
    for (const v of [undefined, null, 1, 'x', [], {}, { scen: 'other' }]) expect(normPart(v)).toBeUndefined();
  });

  it('невозможные значения отбрасываются, а не округляются до похожих', () => {
    const p = normPart({ scen: 'room', lines: [{ id: 'a', type: 'constructor', act: 'move', sure: '?', cable: { metal: 'al', sec: 1.5, pe: 'x', len: -4, zs: 0 }, apps: [{ name: 'Печь', w: 9e9, n: 0 }] }], devs: [{ id: 'd', kind: 'mcb', In: 17, ma: 31, line: 'нет' }] });
    expect(p?.lines[0]).toEqual({ id: 'a', type: 'socket', act: 'keep', sure: 'no', cable: { metal: 'al' }, name: '', zone: '', apps: [{ name: 'Печь', w: 0, n: 1 }] });
    expect(p?.devs[0]).toEqual({ id: 'd', kind: 'mcb', act: 'keep', sure: 'no', mod: 1 });
  });

  it('у линии один автомат, повторы номеров и ссылки в никуда убираются', () => {
    const p = normPart({ scen: 'panel', lines: [{ id: 'a' }, { id: 'a' }, { id: 'b' }], devs: [{ id: '1', kind: 'mcb', line: 'a' }, { id: '2', kind: 'rcbo', line: 'a' }, { id: '3', kind: 'rcd', lines: ['a', 'a', 'z'] }], points: [{ id: 'q', line: 'z' }] });
    expect(p?.lines.map(l => l.id)).toEqual(['a', 'b']);
    expect(p?.devs.map(d => d.line)).toEqual(['a', undefined, undefined]);
    expect(p?.devs[2].lines).toEqual(['a']);
    expect(p?.points[0].line).toBeUndefined();
  });

  it('число линий и длина текста ограничены', () => {
    const p = normPart({ scen: 'room', lines: Array.from({ length: 200 }, (_, i) => ({ id: 'l' + i, name: 'я'.repeat(500) })) });
    expect(p?.lines).toHaveLength(PART_MAX.lines);
    expect(p?.lines[0].name).toHaveLength(PART_MAX.name);
  });

  it('повторная очистка ничего не меняет', () => {
    fc.assert(fc.property(fc.record({ scen: fc.constantFrom('room', 'panel', 'fault'), lines: fc.array(fc.dictionary(fc.constantFrom('id', 'type', 'act', 'cable', 'apps', 'len', 'name'), fc.anything())), devs: fc.array(fc.dictionary(fc.constantFrom('id', 'kind', 'In', 'line', 'lines', 'to'), fc.anything())), panel: fc.anything(), net: fc.anything(), done: fc.anything() }), v => {
      const once = normPart(JSON.parse(JSON.stringify(v) ?? 'null'));
      const twice = normPart(once);
      expect({ ...twice, lines: twice?.lines.length, devs: twice?.devs.length }).toEqual({ ...once, lines: once?.lines.length, devs: once?.devs.length });
    }), { numRuns: 200 });
  });
});
