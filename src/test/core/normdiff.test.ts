import { describe, expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';
import { newProject, normProject } from '../../core/project';
import { SCHEMA, migrate } from '../../core/migrate';
import { SN_CH2_AT } from '../../core/norms';
import { filterCounts, matchFilter } from '../../core/projlist';
import { normImpact } from '../../core/normdiff';
import { deliveredAt } from '../../core/stage';
import type { Project } from '../../core/types';

const DAY = 86400000;
const NOW = SN_CH2_AT + 15 * DAY;

const make = (extra: Partial<Project> = {}): Project => ({
  ...newProject({
    sample: false,
    cfg: defaultCfg(),
    lines: [
      mkLine('Кухня', 'socket', 12, [['Чайник', 2000, 1]]),
      mkLine('Бойлер', 'power', 8, [['Водонагреватель', 2000, 1]]),
      mkLine('Котёл', 'power', 8, [['Электрокотёл', 6000, 1]])
    ]
  }, 'Квартира'),
  created: SN_CH2_AT - 10 * DAY,
  ...extra
});

describe('влияние новой редакции норм на проекты', () => {
  it('называет только группы, для которых требование стало новым', () => {
    const [x, ...rest] = normImpact(make(), NOW);
    expect(rest).toEqual([]);
    expect(x.change.at).toBe(SN_CH2_AT);
    expect(x.change.point).toBe('п. 14.4');
    expect(x.groups.map(g => [g.no, g.name])).toEqual([['02', 'Бойлер']]);
    expect(x.groups[0].notes).toEqual(['Водонагреватель и приборы отопления подключают неразъёмно, без вилки и розетки (СН 4.04.01-2019 с изм. № 2, п. 14.4).']);
  });

  it('молчит до даты изменения и в проектах, созданных после неё', () => {
    expect(normImpact(make(), SN_CH2_AT - 1)).toEqual([]);
    expect(normImpact(make({ created: SN_CH2_AT }), NOW)).toEqual([]);
  });

  it('пропускает примеры, архив, сданные объекты и учтённые изменения', () => {
    expect(normImpact(make({ sample: true }), NOW)).toEqual([]);
    expect(normImpact(make({ archived: NOW }), NOW)).toEqual([]);
    expect(normImpact(make({ stage: 4 }), NOW)).toEqual([]);
    expect(normImpact(make({ normsOk: SN_CH2_AT }), NOW)).toEqual([]);
    expect(normImpact(make({ normsOk: SN_CH2_AT - 1 }), NOW)).toHaveLength(1);
  });

  it('молчит, когда нет ни одной затронутой группы', () => {
    const p = make();
    expect(normImpact({ ...p, lines: [p.lines[0], p.lines[2]] }, NOW)).toEqual([]);
  });

  it('даёт фильтр в списке проектов', () => {
    const list = [make(), make({ normsOk: SN_CH2_AT }), make({ archived: NOW })];
    expect(filterCounts(list, NOW).norms).toBe(1);
    expect(matchFilter(list[0], 'norms', NOW)).toBe(true);
    expect(filterCounts(list, SN_CH2_AT - 1).norms).toBe(0);
  });
});

describe('редакция норм у сданного объекта', () => {
  it('берётся на конец дня окончания работ по Минску', () => {
    const p = make({ stage: 4, acts: { start: '', end: '2026-12-06', warranty: 0 } });
    const at = deliveredAt(p, NOW);
    expect(at).toBe(Date.UTC(2026, 11, 6, 20, 59, 59));
    expect(calcAll(p.lines, p.cfg, { at }).rows[1].r.notes).toEqual([]);
    expect(calcAll(p.lines, p.cfg, { at: deliveredAt({ ...p, acts: { start: '', end: '2026-12-07', warranty: 0 } }, NOW) }).rows[1].r.notes).toHaveLength(1);
  });

  it('остаётся текущей у несданных, без даты и с датой в будущем', () => {
    expect(deliveredAt(make({ stage: 3, acts: { start: '', end: '2026-12-01', warranty: 0 } }), NOW)).toBeUndefined();
    expect(deliveredAt(make({ stage: 4 }), NOW)).toBeUndefined();
    expect(deliveredAt(make({ stage: 4, acts: { start: '', end: '2026-13-45', warranty: 0 } }), NOW)).toBeUndefined();
    expect(deliveredAt(make({ stage: 4, acts: { start: '', end: '2027-06-01', warranty: 0 } }), NOW)).toBeUndefined();
  });
});

describe('schema 11: учтённая редакция норм', () => {
  it('открывает проект схемы 10 без изменений и сохраняет отметку', () => {
    const p10 = { schema: 10, name: 'x', cfg: {}, lines: [] };
    expect(migrate(p10)).toEqual(p10);
    expect(SCHEMA).toBeGreaterThanOrEqual(11);
    expect(normProject({ ...p10, normsOk: SN_CH2_AT })?.normsOk).toBe(SN_CH2_AT);
    expect(normProject({ ...p10, normsOk: 'x' })).not.toHaveProperty('normsOk');
    expect(normProject({ ...p10, normsOk: -5 })).not.toHaveProperty('normsOk');
  });
});
