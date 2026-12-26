import { expect, it } from 'vitest';
import { matchQuery } from '../../core/projlist';
import { project } from '../integration/flats';

it('finds the project of Ковалёв by the name typed without ё', () => {
  const p = project({ name: 'Дом', address: 'Минск', client: 'Ковалёв А. С.', author: '' });
  expect(matchQuery(p, 'ковалёв')).toBe(true);
  expect(matchQuery(p, 'ковалев')).toBe(true);
});
