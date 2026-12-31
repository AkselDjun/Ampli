import { describe, expect, it } from 'vitest';
import { apart } from '../../core/format';
import { calcAll } from '../../core/calc';
import { checksOf } from '../../core/checks';
import { newProject } from '../../core/project';
import { normPart } from '../../core/partdata';
import type { Part } from '../../core/partdata';
import { checkInput } from '../../core/partcheck';

describe('превышение видно и тогда, когда числа совпадают после округления', () => {
  it('добавляет знаки, только пока числа выглядят одинаково', () => {
    expect(apart(6.4, 6)).toEqual(['6,4', '6,0']);
    expect(apart(6.02, 6)).toEqual(['6,02', '6,00']);
    expect(apart(6.004, 6)).toEqual(['6,004', '6,000']);
    expect(apart(100.3, 100, 0)).toEqual(['100,3', '100,0']);
  });

  it('проверка мощности не пишет «6,0 кВт больше 6,0 кВт»', () => {
    const p = newProject({ sample: false, cfg: { supply: 1, alloc: 6, ko: 1 } as never, lines: [{ id: 'a', name: 'Плита', type: 'power', phase: 'L1', len: 10, apps: [{ id: 'x', name: 'Плита', w: 6020, n: 1 }] }] }, 'Дом');
    const row = checksOf(calcAll(p.lines, p.cfg)).find(x => x.power);
    expect(row?.t).toContain('6,02 кВт больше выделенной 6,00 кВт');
  });

  it('частичные работы: мощность и ток ввода тоже различимы', () => {
    const p = normPart({ scen: 'power', net: { supply: 1, alloc: 6, ko: 1 }, lines: [{ id: 'a', name: 'Плита', type: 'power', act: 'new', len: 10, apps: [{ name: 'Плита', w: 6020, n: 1 }] }], devs: [{ id: 'i', kind: 'in', In: 25, sure: 'yes' }] }) as Part;
    expect(checkInput(p).find(r => r.id === 'alloc')).toMatchObject({ k: 'bad', text: '6,02 кВт из 6 кВт.' });
    expect(checkInput(p).find(r => r.id === 'in')?.text).not.toMatch(/меньше (\S+) А, вводной автомат \1 А/);
  });
});
