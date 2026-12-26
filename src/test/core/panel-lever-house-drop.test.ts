import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { defaultCfg, mkLine } from '../../core/templates';

it('автомат на щитке показывает тот же статус, что и группа, когда потеря от опоры выше предела', () => {
  const l = { ...mkLine('Духовой шкаф', 'power', 30, [['Духовой шкаф', 6900, 1]]), zone: 'Кухня' };
  const a = calcAll([l], { ...defaultCfg(), ko: 1, obj: 'house', sip: 20 });
  expect(a.rows[0].r.notes.join(' ')).toContain('От опоры до конца линии');
  expect(a.rows[0].r.status).toBe('warn');
  expect(a.devs.find(d => d.lid === l.id)?.st).toBe('warn');
});
