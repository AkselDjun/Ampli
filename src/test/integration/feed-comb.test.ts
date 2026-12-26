import { describe, expect, it } from 'vitest';
import { assembly } from '../../core/assembly';
import { calcAll } from '../../core/calc';
import { combRuns } from '../../core/panelrel';
import type { Project } from '../../core/types';
import { cfg, line, project } from './projects';

const calc = (p: Project) => calcAll(p.lines, p.cfg, p);

describe('гребёнки дифавтоматов и питание подщитка', () => {
  it('питание подщитка не стоит на общей гребёнке с дифавтоматами: у него нет полюса N', () => {
    const p = project({
      cfg: cfg({ prot: 'rcbo' }),
      lines: [
        line('a', 'Розетки', 'socket', 10, [['Чайник', 2000, 1]]),
        line('b', 'Кондиционер', 'power', 10, [['Кондиционер', 1000, 1]]),
        line('bath', 'Баня', 'power', 20, [], { feed: { prot: 'rcbo', ko: 1 } }),
        line('c', 'Свет бани', 'light', 10, [['Люстра', 100, 1]], { board: 'bath' })
      ]
    });
    const a = calc(p);
    const feed = a.devs.find(d => d.lid === 'bath');
    expect([feed?.kind, feed?.mod]).toEqual(['mcb', 1]);
    const combs = assembly(a).rails.flatMap(r => r.combs);
    expect(combs.filter(c => c.poles === '2P').flatMap(c => c.devs)).toEqual(['Г1', 'Г2']);
    expect(combRuns(a.devs, a.devs.map((_, i) => i)).every(run => new Set(run.map(i => a.devs[i].kind)).size === 1)).toBe(true);
  });

  it('питание подщитка между двумя дифавтоматами не сдвигает их зажимы на общей гребёнке: фаза не попадает на зажим N', () => {
    const p = project({
      cfg: cfg({ prot: 'rcbo' }),
      lines: [
        line('a', 'Розетки', 'socket', 10, [['Чайник', 2000, 1]]),
        line('bath', 'Баня', 'power', 20, [], { feed: { prot: 'rcbo', ko: 1 } }),
        line('b', 'Кондиционер', 'power', 10, [['Кондиционер', 1000, 1]]),
        line('c', 'Свет бани', 'light', 10, [['Люстра', 100, 1]], { board: 'bath' })
      ]
    });
    const a = calc(p);
    const of = (no: string) => a.devs.find(d => d.lid === a.rows[Number(no.slice(1)) - 1].l.id);
    const wrong = assembly(a).rails.flatMap(r => r.combs).filter(c => c.poles === '2P').flatMap(c => {
      let tooth = 0;
      return c.devs.filter(no => {
        const start = tooth;
        tooth += of(no)?.mod ?? 0;
        return start % 2 === 1;
      });
    });
    expect(wrong).toEqual([]);
  });
});
