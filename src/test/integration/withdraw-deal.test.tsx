import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { calcAll } from '../../core/calc';
import { cabinetOf } from '../../core/cabinet';
import { changeList } from '../../core/changes';
import { dealProtection } from '../../core/deal';
import type { Deal } from '../../core/deal';
import { normProject } from '../../core/project';
import type { Cfg, Project } from '../../core/types';
import { emptyLib } from '../../store/lib';
import { LibContext } from '../../store/LibContext';
import { cur, init, reducer } from '../../store/reducer';
import type { State } from '../../store/reducer';
import { EstimateTab } from '../../ui/report/EstimateTab';
import { sampleProject } from '../demo';

const OFF: Partial<Cfg> = { vr: 'off', spd: 'off', afdd: 'off' };
const mk = (cfg: Partial<Cfg> = {}): State => {
  const s = sampleProject();
  const p = normProject({ ...s, id: 'p', sample: false, cfg: { ...s.cfg, ...OFF, ...cfg } }, true) as Project;
  return init({ cur: 'p', list: [p] });
};
const deal = (tier: Deal['tier'], at = 1_800_000_000_000): Deal => ({ tier, drop: [], total: 100, at });
const agree = (s: State, tier: Deal['tier']): State => reducer(s, { t: 'deal', deal: deal(tier) });
const seen: State[] = [];
const last = (): Project => cur(seen[seen.length - 1]);
function Tab({ start }: { start: State }) {
  const [s, dispatch] = useReducer(reducer, start);
  useEffect(() => { seen.push(s); }, [s]);
  const p = cur(s);
  return <LibContext.Provider value={{ lib: emptyLib(), dispatch: () => undefined }}><EstimateTab p={p} a={calcAll(p.lines, p.cfg, p)} dispatch={dispatch} onShop={() => undefined} onCompare={() => undefined} onAdd={() => undefined} /></LibContext.Provider>;
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

afterEach(cleanup);

describe('protection added by the agreed variant', () => {
  it('remembers only what the variant turned on', () => {
    expect(cur(agree(mk(), 'max')).deal?.added).toEqual(['vr', 'spd', 'afdd']);
    expect(cur(agree(mk({ spd: 'on' }), 'safe')).deal?.added).toEqual(['vr']);
    expect(cur(agree(mk(), 'base')).deal?.added).toEqual([]);
    expect(cur(agree(mk({ afdd: 'all' }), 'max')).deal?.added).toEqual(['vr', 'spd']);
  });

  it('keeps the list when the client agrees again', () => {
    expect(cur(agree(agree(mk(), 'safe'), 'max')).deal?.added).toEqual(['vr', 'spd', 'afdd']);
    expect(cur(agree(agree(mk(), 'safe'), 'base')).deal?.added).toEqual(['vr', 'spd']);
  });

  it('removes only the added protection and leaves no change after the estimate', () => {
    const s = reducer(agree(mk({ spd: 'on' }), 'max'), { t: 'dealClear', drop: true });
    const p = cur(s);
    expect(p.deal).toBeUndefined();
    expect(p.cfg).toMatchObject({ vr: 'off', spd: 'on', afdd: 'off' });
    const a = calcAll(p.lines, p.cfg, p);
    expect(changeList(p.sent, a.rows, { c: a.c, work: p.work })).toEqual([]);
  });

  it('keeps the protection when asked to', () => {
    const p = cur(reducer(agree(mk(), 'max'), { t: 'dealClear' }));
    expect(p.deal).toBeUndefined();
    expect(p.cfg).toMatchObject({ vr: 'on', spd: 'on', afdd: 'sock' });
  });

  it('skips what the master has already changed by hand', () => {
    const a = cur(agree(mk(), 'max'));
    expect(dealProtection({ ...a, cfg: { ...a.cfg, vr: 'off', afdd: 'all' } })).toEqual({ list: ['spd'], sure: true });
  });

  it('is not sure about agreements recorded before', () => {
    const p = { ...cur(mk({ vr: 'on', spd: 'on' })), deal: deal('safe') };
    expect(dealProtection(p)).toEqual({ list: ['vr', 'spd'], sure: false });
    expect(dealProtection({ ...p, deal: undefined })).toEqual({ list: [], sure: true });
  });

  it('survives storage and does not go to the client', () => {
    const p = cur(agree(mk(), 'safe'));
    expect((normProject(JSON.parse(JSON.stringify(p)), true) as Project).deal).toEqual(p.deal);
    expect((normProject({ ...p, deal: { ...p.deal, added: ['vr', 'x', 'vr'] } }, true) as Project).deal?.added).toEqual(['vr']);
    expect(cabinetOf(p, '', []).deal).toEqual(deal('safe'));
  });
});

describe('question on withdrawing', () => {
  it('asks and removes the protection', () => {
    render(<Tab start={agree(mk(), 'max')} />);
    press('Снять согласование');
    const d = screen.getByRole('dialog', { name: 'Снять согласование?' });
    expect(d.textContent).toContain('Вариант «Максимум» добавил в проект защиту: реле напряжения, УЗИП, УЗДП на розетках.');
    expect(last().deal).toBeDefined();
    fireEvent.click(within(d).getByRole('button', { name: 'Убрать защиту' }));
    expect(last().deal).toBeUndefined();
    expect(last().cfg).toMatchObject({ vr: 'off', spd: 'off', afdd: 'off' });
  });

  it('keeps the protection by the main button', () => {
    render(<Tab start={agree(mk(), 'safe')} />);
    press('Снять согласование');
    press('Оставить защиту');
    expect(last().deal).toBeUndefined();
    expect(last().cfg).toMatchObject({ vr: 'on', spd: 'on' });
  });

  it('does not ask when the variant added nothing', () => {
    render(<Tab start={agree(mk(), 'base')} />);
    press('Снять согласование');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(last().deal).toBeUndefined();
  });
});
