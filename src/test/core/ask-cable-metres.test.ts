import { expect, it } from 'vitest';
import { calcAll } from '../../core/calc';
import { askItems } from '../../core/priceask';
import { newProject } from '../../core/project';
import { buildSpec } from '../../core/spec';
import { contentFor } from '../../core/templates';
import { sample } from '../demo';

it('в заявке магазину остаются метры кабеля группы, когда ввод такого же сечения', () => {
  const p = newProject({ ...sample(), sample: false }, 'Квартира');
  p.lines[0] = { ...p.lines[0], name: 'Мастерская', type: 'power', len: 50, apps: [{ id: 'a', name: 'Электрокотёл', w: 7000, n: 1 }] };
  const spec = buildSpec(calcAll(p.lines, p.cfg, p)).filter(i => i.name === 'ВВГнг(А)-LS 3×10');
  expect(spec.map(i => [i.qty, i.n])).toEqual([['по месту', null], ['55 м', 55]]);
  const sent = askItems(spec);
  expect(sent.map(i => i.qty).join(' + ')).toContain('55');
});

it('в заявке по готовому шаблону «1 комната» без электроплиты есть метры кабеля розеток', () => {
  const p = newProject(contentFor('k1', false), 'Квартира');
  const spec = buildSpec(calcAll(p.lines, p.cfg, p)).filter(i => i.name === 'ВВГнг(А)-LS 3×2,5');
  const metres = spec.reduce((sum, i) => sum + (i.n ?? 0), 0);
  expect(metres).toBeGreaterThan(0);
  expect(askItems(spec).reduce((sum, i) => sum + (i.n ?? 0), 0)).toBe(metres);
});
