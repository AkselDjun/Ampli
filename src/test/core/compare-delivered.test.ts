import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { variantCalc } from '../../core/compare';
import { deliveredAt } from '../../core/stage';
import { cfg, line, project } from '../integration/flats';

it('compares a delivered object with a variant by the same edition of the norms', () => {
  const p = project({
    cfg: cfg({ prot: 'rcd', alloc: 25 }),
    stage: 4,
    acts: { start: '2026-11-02', end: '2026-11-20', warranty: 12 },
    lines: [
      line('a', 'Свет', 'light', 9, [['Люстра', 60, 1]], { zone: 'Комната' }),
      line('b', 'Бойлер', 'power', 9, [['Водонагреватель', 2000, 1]], { zone: 'Кухня' }),
      line('c', 'Розетки', 'socket', 9, [['Газонокосилка', 1500, 1]], { zone: 'Двор', out: true })
    ]
  });
  const now = calcAll(p.lines, p.cfg, { at: deliveredAt(p) });
  const alt = variantCalc(p, ['a'], []);
  const facts = (id: string) => [now, alt].map(c => c.rows.find(x => x.l.id === id)).map(x => ({ notes: x?.r.notes, ma: x?.r.ma }));
  for (const id of ['b', 'c']) {
    const [was, is] = facts(id);
    expect(is).toEqual(was);
  }
  expect(alt.rows.map(x => x.r.ma)).toEqual([30, 30]);
});
