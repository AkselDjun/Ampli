import { describe, expect, it } from 'vitest';
import { assumptions } from '../../core/assumptions';
import { cfgN } from '../../core/calc';
import { KO_FLAT, KO_HOUSE } from '../../core/norms';
import { planDraft, planRooms, readPlanText } from '../../core/plan';
import { normProject } from '../../core/project';
import { contentFor, defaultCfg, startContent } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';
import type { Cfg } from '../../core/types';
import { sample } from '../demo';

const plan = (house: boolean) => planDraft({ name: '', house, elec: true, supply: house ? 3 : 1, alloc: 15, rooms: planRooms(house, readPlanText('')), text: '' }).content;
const ko = (c: Cfg) => assumptions(cfgN(c)).find(x => x.name.startsWith('Коэффициент одновременности'));

describe('Ко по умолчанию', () => {
  it('один для квартиры при любом способе старта', () => {
    expect(KO_FLAT).toBe(0.4);
    for (const c of [sample(), plan(false), startContent({ house: false, tpl: 'blank', elec: true }), ...(['studio', 'k1', 'k2', 'k3', 'blank'] as const).map(k => contentFor(k, true))]) expect(c.cfg.ko).toBe(KO_FLAT);
  });

  it('один для дома при любом способе старта', () => {
    expect(KO_HOUSE).toBe(0.5);
    for (const c of [plan(true), startContent({ house: true, tpl: 'blank', elec: true }), contentFor('house', true)]) expect(c.cfg.ko).toBe(KO_HOUSE);
  });

  it('значение по умолчанию не подписано как заданное электриком', () => {
    expect(ko({ ...defaultCfg(), ko: 0.4 })).toMatchObject({ basis: 'practice', source: 'Принято по умолчанию для квартиры по практике, в нормах РБ не задано. Меняется в «Параметрах сети»' });
    expect(ko({ ...defaultCfg(), obj: 'house', ko: 0.5 })?.source).toContain('для дома');
    expect(ko({ ...defaultCfg(), ko: 0.6 })).toMatchObject({ basis: 'user', source: 'Задан в этом проекте. По умолчанию для квартиры 0,4' });
  });

  it('сохранённый проект не меняет своё Ко, в том числе старый без этого поля', () => {
    const p = normProject({ name: 'Старый', lines: [], cfg: { supply: 1, ko: 0.75, prot: 'rcd' } });
    expect(p?.cfg.ko).toBe(0.75);
    expect(normProject({ name: 'Старый', lines: [], cfg: { supply: 1, prot: 'rcd' } })?.cfg.ko).toBe(0.75);
  });

  it('смена объекта меняет только значение по умолчанию', () => {
    const at = (v: number) => {
      const p = { ...normProject({ name: 'Т', lines: [], cfg: { ...defaultCfg(), ko: v } })! };
      return cur(reducer(init({ list: [p], cur: p.id }), { t: 'cfg', field: 'obj', value: 'house' })).cfg.ko;
    };
    expect(at(0.4)).toBe(0.5);
    expect(at(0.6)).toBe(0.6);
  });
});
