import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { EV_ONE_PHASE_MAX_W } from '../../core/ev';
import { isOver, powerFit } from '../../core/powerfit';
import { newProject } from '../../core/project';
import { defaultCfg, mkLine } from '../../core/templates';
import { cur, init, reducer } from '../../store/reducer';

describe('«Уложиться в выделенную мощность»', () => {
  it('после «Указать N кВт» с пометкой «укладывается» превышения нет', () => {
    const lines = [mkLine('Плита', 'power', 8, [['Электроплита', 7000, 1]]), mkLine('Бойлер', 'power', 8, [['Водонагреватель', 2000, 1]]), mkLine('Розетки', 'socket', 8, [['Чайник', 2200, 1]])];
    const p = newProject({ sample: false, cfg: { ...defaultCfg(), ko: 1, alloc: 7 }, lines }, 'Квартира');
    const o = powerFit(p).options.find(x => x.kind === 'alloc')!;
    expect(o.fits).toBe(true);
    const q = cur(reducer(init({ list: [p], cur: p.id }), { t: 'cfg', field: 'alloc', value: o.alloc! }));
    const a = calcAll(q.lines, q.cfg, q);
    expect(isOver(a), 'расчётная ' + a.P / 1000 + ' кВт, выделенная ' + a.c.alloc + ' кВт').toBe(false);
  });

  it('на однофазной группе не советует зарядку мощнее 7,4 кВт', () => {
    const lines = [mkLine('Зарядка', 'power', 10, [['Зарядка электромобиля', 11000, 1]]), mkLine('Плита', 'power', 8, [['Электроплита', 7000, 1]])];
    const p = newProject({ sample: false, cfg: { ...defaultCfg(), ko: 1, alloc: 15 }, lines }, 'Дом');
    const o = powerFit(p).options.find(x => x.kind === 'ev')!;
    expect(o.ev!.w).toBeLessThanOrEqual(EV_ONE_PHASE_MAX_W);
  });
});
