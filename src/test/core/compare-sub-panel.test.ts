import { expect, it } from 'vitest';
import { allRows } from '../../core/boards';
import { calcAll } from '../../core/calc';
import { compareRows, variantCalc } from '../../core/compare';
import { cfg, line, project } from '../integration/flats';

it('сравнение считает замечания групп подщитка, которые в нём можно убрать', () => {
  const p = project({
    cfg: cfg({ prot: 'rcbo' }),
    lines: [
      line('a', 'Розетки', 'socket', 18, [['Чайник', 2000, 1]], { zone: 'Кухня' }),
      line('f', 'Баня', 'power', 20, [], { zone: 'Улица', feed: { name: 'Баня', ko: 1, prot: 'rcbo' } as never }),
      line('d', 'Печь', 'power', 200, [['Электрокаменка', 6000, 1]], { zone: 'Комната', board: 'f' })
    ]
  });
  const now = calcAll(p.lines, p.cfg, p);
  const bad = allRows(now).filter(x => !x.r.empty && x.r.status !== 'ok').map(x => x.l.name);
  expect(bad).toEqual(['Печь']);
  const row = compareRows(now, variantCalc(p, ['d'], [])).find(r => r.label === 'Групп с замечаниями');
  expect([row?.now, row?.alt]).toEqual(['1', '0']);
});
