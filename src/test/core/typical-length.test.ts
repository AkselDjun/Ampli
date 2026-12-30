import { describe, expect, it } from 'vitest';
import { assumptions } from '../../core/assumptions';
import { calcAll, cfgN } from '../../core/calc';
import { planDraft, planRooms, readPlanText } from '../../core/plan';
import { newProject, normProject } from '../../core/project';
import { makeRoom, ROOM_PRESETS } from '../../core/rooms';
import { contentFor } from '../../core/templates';
import { todoList, typicalLens } from '../../core/todo';
import { cur, init, reducer } from '../../store/reducer';
import type { State } from '../../store/reducer';
import type { Content } from '../../core/types';
import { sample } from '../demo';

const start = (c: Content): State => {
  const p = newProject(c, 'Т');
  return init({ list: [p], cur: p.id });
};
const empty = (): Content => ({ sample: false, cfg: contentFor('k1', true).cfg, lines: [] });

describe('типовая длина', () => {
  it('отмечена у групп из шаблона, планировки, комнат и новой группы', () => {
    expect(contentFor('k2', true).lines.every(l => l.lenTyp)).toBe(true);
    expect(planDraft({ name: '', house: false, elec: true, supply: 1, alloc: 15, rooms: planRooms(false, readPlanText('')), text: '' }).content.lines.every(l => l.lenTyp)).toBe(true);
    const s = reducer(reducer(start(empty()), { t: 'roomAdd', room: makeRoom(ROOM_PRESETS[0]) }), { t: 'assemble' });
    expect(cur(s).lines.length).toBeGreaterThan(0);
    expect(cur(s).lines.every(l => l.lenTyp)).toBe(true);
    expect(cur(reducer(start(empty()), { t: 'addLine', type: 'socket' })).lines[0].lenTyp).toBe(true);
    expect(sample().lines.some(l => l.lenTyp)).toBe(false);
  });

  it('снимается, когда длину ввели или подтвердили', () => {
    const s = start(contentFor('k1', true));
    const [a, b] = cur(s).lines;
    const typed = cur(reducer(s, { t: 'lineField', id: a.id, field: 'len', value: '12' })).lines[0];
    expect(typed.len).toBe('12');
    expect('lenTyp' in typed).toBe(false);
    const ok = cur(reducer(s, { t: 'lineLenOk', id: b.id })).lines[1];
    expect(ok.len).toBe(b.len);
    expect('lenTyp' in ok).toBe(false);
    expect(cur(reducer(s, { t: 'lineField', id: a.id, field: 'name', value: 'Свет' })).lines[0].lenTyp).toBe(true);
  });

  it('переживает сохранение', () => {
    const p = newProject(contentFor('k1', true), 'Т');
    expect(normProject(JSON.parse(JSON.stringify(p)))?.lines.every(l => l.lenTyp)).toBe(true);
  });

  it('даёт совет со счётчиком групп и строку в основаниях, но не меняет расчёт', () => {
    const t = contentFor('k1', true);
    const a = calcAll(t.lines, t.cfg);
    const n = t.lines.length;
    expect(typicalLens(a)).toHaveLength(n);
    expect(todoList(a).find(x => x.title === 'Уточните длину: ' + n + ' групп')).toMatchObject({ k: 'tip', groups: t.lines.map(l => l.id) });
    const plain = calcAll(t.lines.map(({ lenTyp: _t, ...l }) => { void _t; return l; }), t.cfg);
    expect([plain.P, plain.Itot, plain.inIn]).toEqual([a.P, a.Itot, a.inIn]);
    expect(todoList(plain).some(x => x.title.startsWith('Уточните длину'))).toBe(false);
    expect(assumptions(cfgN(t.cfg), { typ: n }).find(x => x.name === 'Типовая длина линий')).toMatchObject({ value: n + ' групп', basis: 'practice' });
    expect(assumptions(cfgN(t.cfg)).some(x => x.name === 'Типовая длина линий')).toBe(false);
  });
});
