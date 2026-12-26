import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { refPrice } from '../../core/refprices';
import { buildSpec } from '../../core/spec';
import { newWeakPt } from '../../core/weak';
import type { Project } from '../../core/types';
import { cfg, line, project } from '../integration/flats';

const noPrice = (p: Project): string[] => buildSpec(calcAll(p.lines, p.cfg, p)).filter(i => i.qty).map(i => i.name).filter(n => refPrice(n) === null);
const socket = line('a', 'Розетки', 'socket', 12, [['Чайник', 2000, 1]], { zone: 'Кухня' });

it('has a guide price for the overhead cable of a single phase house 60 m away from the pole', () => {
  const p = project({ cfg: cfg({ obj: 'house', supply: 1, sip: 60, ko: 1 }), lines: [socket, line('b', 'Плита', 'power', 9, [['Электроплита', 7000, 1]], { zone: 'Кухня' })] });
  const names = buildSpec(calcAll(p.lines, p.cfg, p)).map(i => i.name);
  expect(names.filter(n => /^СИП-4 2×(35|50) мм²$/.test(n))).toHaveLength(1);
  expect(noPrice(p)).toEqual([]);
});

it('has a guide price for the TV splitter and the network switch of a low current layout', () => {
  const pts = [{ ...newWeakPt('lan', 'Гостиная'), n: 4, len: 12 }, { ...newWeakPt('tv', 'Спальня'), n: 3, len: 14 }];
  const names = [4, 12].flatMap(n => noPrice(project({ lines: [socket], weak: { ont: true, pts: pts.map(x => (x.kind === 'lan' ? { ...x, n } : x)) } })));
  expect([...new Set(names)]).toEqual([]);
});
