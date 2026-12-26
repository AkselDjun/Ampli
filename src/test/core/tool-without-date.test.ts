import { expect, it } from 'vitest';
import { newProjectDefaults, normProfile } from '../../core/profile';

it('puts the first tool with a valid check into a new protocol, not the one without a date', () => {
  const p = normProfile({ name: 'Новик Дмитрий', tools: [{ id: 'a', name: 'Старый тестер', serial: '1', until: '' }, { id: 'b', name: 'Sonel MPI-540', serial: '418237', until: '2027-06-01' }] });
  expect(p.tools).toHaveLength(2);
  expect(newProjectDefaults(p, '2026-12-25').proto.device).toContain('Sonel MPI-540');
});
