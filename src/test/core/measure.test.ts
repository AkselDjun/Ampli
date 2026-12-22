import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { coldLoopOhm } from '../../core/measure';
import { protocolRows } from '../../core/protocol';
import { adviceTopics } from '../../core/checks';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line } from '../../core/types';

const line = (len: number, zs?: string, name = 'Розетки'): Line => ({ ...mkLine(name, 'socket', len, [['Чайник', 2000, 1]]), ...(zs === undefined ? {} : { meas: { zs } }) } as Line);
const run = (...lines: Line[]) => calcAll(lines, defaultCfg());
const tip = (a: ReturnType<typeof run>, i = 0): string => a.rows[i].r.measTip ?? '';

describe('петля холодной линии', () => {
  it('считается от петли сети и меди при 20 °C без множителя нагрева', () => {
    expect(coldLoopOhm(2.5, 18, 0.3)).toBeCloseTo(0.3 + 2 * 0.0175 * 18 / 2.5, 6);
  });
});

describe('замер петли на правдоподобие', () => {
  it('замер в норме, но намного выше расчётного, получает совет проверить контакты', () => {
    const a = run(line(18, '1,4'));
    expect(a.rows[0].r.status).toBe('ok');
    expect(protocolRows(a)[0].verdict).toBe('ok');
    expect(tip(a)).toMatch(/1,40 Ом.*около 0,55 Ом.*контакты/);
    expect(tip(a)).toMatch(/61 м/);
    expect(a.rows[0].r.tips).toContain(tip(a));
  });

  it.each(['0,55', '0,5', '0,7', '0,8'])('замер %s Ом рядом с расчётом совета не даёт', v => {
    expect(tip(run(line(18, v)))).toBe('');
  });

  it('без замера и с неверным замером совета нет', () => {
    expect(tip(run(line(18)))).toBe('');
    expect(tip(run(line(18, 'abc')))).toBe('');
  });

  it('петля в группе меньше петли сети невозможна', () => {
    expect(tip(run(line(18, '0,12')))).toMatch(/0,12 Ом меньше петли сети 0,30 Ом/);
  });

  it('типовая длина названа первой причиной расхождения', () => {
    expect(tip(run({ ...line(18, '1,4'), lenTyp: true }))).toMatch(/[Дд]лина.*типовая/);
  });

  it('если выше расчёта все измеренные группы, дело скорее в петле сети на вводе', () => {
    const a = run(line(18, '1,2'), line(10, '1,1'), line(5));
    expect(tip(a, 0)).toMatch(/во всех измеренных группах.*на вводе/i);
    expect(tip(a, 1)).toMatch(/на вводе/);
    expect(tip(a, 2)).toBe('');
  });

  it('одинаковый замер в трёх группах разной длины похож на переписанный', () => {
    const a = run(line(5, '0,5'), line(12, '0,5'), line(20, '0,5'));
    expect(tip(a, 0)).toMatch(/Одинаковая петля 0,50 Ом в группах 01, 02, 03/);
  });

  it('одинаковый замер в группах одной длины подозрений не вызывает', () => {
    const a = run(line(12, '0,5'), line(12, '0,5'), line(12, '0,5'));
    expect(a.rows.map(x => x.r.measTip ?? '')).toEqual(['', '', '']);
  });

  it('в «Что сделать» советы собраны своей темой', () => {
    expect(adviceTopics(run(line(18, '1,4'))).map(t => t.topic)).toContain('Замер петли расходится с расчётом');
  });
});
