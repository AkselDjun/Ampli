import { describe, expect, it } from 'vitest';
import { assumptions } from '../../core/assumptions';
import { calcLine, cfgN } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import type { Line } from '../../core/types';
import { whyRows } from '../../core/why';

const c = cfgN(defaultCfg());
const plain = (s: string): string => s.replace(/[\u00a0\u202f]/g, ' ');
const why = (l: Line, title: string): string => plain(whyRows(l, calcLine(l, c), c).find(r => r.title === title)?.note ?? '');

describe('пояснения к автомату и УЗО', () => {
  it('для кривой D показывает множитель 20', () => {
    const l = { ...mkLine('Станок', 'power', 10, [['Станок', 2200, 1]]), dev: { curve: 'D', In: 16 } } as Line;
    expect(calcLine(l, c).ikNeed).toBe(320);
    expect(why(l, 'Короткое замыкание')).toContain('320 А (20 × D16)');
    expect(why(l, 'Автомат')).toContain('Кривая D');
  });

  it('описывает ту кривую, которую задал электрик', () => {
    const l = { ...mkLine('Розетки', 'socket', 10, [['Чайник', 2200, 1]]), dev: { curve: 'B' } } as Line;
    expect(why(l, 'Автомат')).toContain('Кривая B');
    expect(why(l, 'Автомат')).not.toContain('Кривая C');
  });

  it('УЗО водонагревателя и электроплиты называет требованием СН 4.04.01-2019, п. 16.3.4', () => {
    for (const [name, w] of [['Водонагреватель', 2000], ['Электроплита', 7000]] as const) {
      const l = mkLine(name, 'power', 8, [[name, w, 1]]);
      expect(calcLine(l, c).ma).toBe(30);
      expect(why(l, 'Автомат')).toContain('п. 16.3.4');
      expect(why(l, 'Автомат')).not.toContain('по практике');
    }
    expect(why(mkLine('Кондиционер', 'power', 8, [['Кондиционер', 2000, 1]]), 'Автомат')).toContain('по практике');
    expect(why(mkLine('Котёл', 'power', 8, [['Газовый водонагреватель', 100, 1]]), 'Автомат')).toContain('по практике');
    expect(JSON.stringify(assumptions(c))).toContain('п. 16.3.4');
  });
});
