import { describe, expect, it } from 'vitest';
import { cur, init, reducer } from '../../store/reducer';
import type { Action, State } from '../../store/reducer';
import { sampleProject } from '../../core/project';
import { calcAll } from '../../core/calc';
import { buildSpec } from '../../core/spec';
import { SIGN } from '../integration/full';

const mk = (): State => {
  const p = { ...sampleProject(), sample: false };
  return init({ cur: p.id, list: [p] });
};
const run = (s: State, ...as: Action[]): State => as.reduce(reducer, s);

describe('client approval actions', () => {
  it('marks positions as optional and back', () => {
    const s = run(mk(), { t: 'opt', name: 'Розетка', on: true }, { t: 'opt', name: 'w:panel', on: true }, { t: 'opt', name: 'Розетка', on: false });
    expect(cur(s).opt).toEqual(['w:panel']);
  });

  it('applies the approved tier, moves the stage and keeps the snapshot', () => {
    const s = run(mk(), { t: 'deal', deal: { tier: 'safe', drop: ['w:panel'], total: 1234.5, at: 1_800_000_000_000 } });
    const p = cur(s);
    expect(p.deal).toEqual({ tier: 'safe', drop: ['w:panel'], total: 1234.5, at: 1_800_000_000_000, added: ['vr', 'spd'] });
    expect(p.cfg.vr).toBe('on');
    expect(p.cfg.spd).toBe('on');
    expect(p.stage).toBe(1);
    expect(p.sent?.at).toBe(1_800_000_000_000);
    const again = run(s, { t: 'deal', deal: { tier: 'base', drop: [], total: 1, at: 1_900_000_000_000 } });
    expect(cur(again).sent?.at).toBe(1_800_000_000_000);
    expect(cur(run(s, { t: 'dealClear' })).deal).toBeUndefined();
  });

  it('ignores a broken approval', () => {
    const s = mk();
    expect(run(s, { t: 'deal', deal: { tier: 'gold', drop: [], total: 1, at: 1 } as never })).toBe(s);
  });
});

describe('signatures', () => {
  it('stores and removes a signature and refuses anything but a PNG', () => {
    const s = run(mk(), { t: 'sign', role: 'client', img: SIGN });
    expect(cur(s).signs?.client).toBe(SIGN);
    expect(cur(run(s, { t: 'sign', role: 'master', img: 'javascript:alert(1)' })).signs?.master).toBeUndefined();
    expect(cur(run(s, { t: 'sign', role: 'client', img: null })).signs).toBeUndefined();
  });
});

describe('survey observations', () => {
  it('adds, edits and deletes an observation together with its photos', () => {
    let s = run(mk(), { t: 'obsAdd', text: 'Скрутка', lvl: 'fix', where: 'Кухня' });
    const id = cur(s).old?.obs?.[0].id as string;
    s = run(s,
      { t: 'obsSet', id, field: 'lvl', value: 'now' },
      { t: 'obsSet', id, field: 'lvl', value: 'boom' },
      { t: 'obsSet', id, field: 'text', value: 'Скрутка меди с алюминием ' },
      { t: 'photoAdd', photo: { id: 'ph1', tag: 'old', line: id, note: '', at: 1 } }
    );
    expect(cur(s).old?.obs?.[0]).toMatchObject({ text: 'Скрутка меди с алюминием ', lvl: 'now', where: 'Кухня' });
    s = run(s, { t: 'obsDel', id });
    expect(cur(s).old?.obs ?? []).toEqual([]);
    expect(cur(s).photos?.some(ph => ph.id === 'ph1')).toBe(false);
  });

  it('keeps an observation while its text is being retyped', () => {
    let s = run(mk(), { t: 'obsAdd', text: 'Скрутка', lvl: 'fix' });
    const id = cur(s).old?.obs?.[0].id as string;
    s = run(s, { t: 'obsSet', id, field: 'text', value: '' });
    expect(cur(s).old?.obs?.length).toBe(1);
  });
});

describe('kept equipment', () => {
  it('leaves kept devices and cables out of the spec', () => {
    const s = mk();
    const l = cur(s).lines.find(x => x.type === 'socket')!;
    const before = buildSpec(calcAll(cur(s).lines, cur(s).cfg, cur(s)));
    const t = run(s, { t: 'lineHave', id: l.id, key: 'dev', on: true }, { t: 'lineHave', id: l.id, key: 'cab', on: true }, { t: 'cfg', field: 'haveBox', value: 'on' }, { t: 'cfg', field: 'haveIn', value: 'on' });
    const p = cur(t);
    expect(p.lines.find(x => x.id === l.id)?.have).toEqual(['dev', 'cab']);
    const after = buildSpec(calcAll(p.lines, p.cfg, p));
    expect(after.some(i => i.name.startsWith('Щиток на'))).toBe(false);
    expect(after.some(i => i.name.startsWith('Вводной автомат'))).toBe(false);
    expect(after.length).toBeLessThan(before.length);
    expect(cur(run(t, { t: 'lineHave', id: l.id, key: 'dev', on: false })).lines.find(x => x.id === l.id)?.have).toEqual(['cab']);
  });
});

describe('periodic check', () => {
  it('keeps the recheck years within limits', () => {
    expect(cur(run(mk(), { t: 'acts', field: 'recheck', value: '3' })).acts?.recheck).toBe(3);
    expect(cur(run(mk(), { t: 'acts', field: 'recheck', value: '99' })).acts?.recheck).toBe(10);
    expect(cur(run(mk(), { t: 'acts', field: 'recheck', value: '' })).acts?.recheck).toBeUndefined();
  });
});
