import { describe, expect, it } from 'vitest';
import { applyDefs, defsSummary, normDefs } from '../../core/projdefs';
import { defaultCfg } from '../../core/templates';

describe('project defaults from My data', () => {
  it('keeps only known values', () => {
    expect(normDefs(null)).toEqual({});
    expect(normDefs({ prot: 'rcbo', method: 'open', grpCable: 'nym', inCable: 'frls', margin: 1.25 })).toEqual({ prot: 'rcbo', method: 'open', grpCable: 'nym', inCable: 'frls', margin: 1.25 });
    expect(normDefs({ prot: 'x', method: 'air', grpCable: 'pvs', inCable: 7, margin: 9 })).toEqual({ margin: 1.5 });
    expect(normDefs({ margin: 0.5 })).toEqual({ margin: 1 });
    expect(normDefs({ margin: 'abc' })).toEqual({});
  });

  it('applies chosen values over the template settings and leaves the rest', () => {
    const c = defaultCfg();
    expect(applyDefs(c, {})).toEqual(c);
    const out = applyDefs(c, { prot: 'rcbo', method: 'open', grpCable: 'nym', margin: 1.25 });
    expect(out).toMatchObject({ prot: 'rcbo', method: 'open', grpCable: 'nym', margin: 1.25, supply: c.supply, alloc: c.alloc });
    expect(c.prot).toBe('rcd');
  });

  it('describes the chosen defaults in one line', () => {
    expect(defsSummary({})).toBe('как в шаблонах');
    expect(defsSummary({ prot: 'rcbo', grpCable: 'nym', method: 'open', margin: 1.25 })).toBe('дифавтоматы, NYM, открытая, запас 1,25');
  });
});
