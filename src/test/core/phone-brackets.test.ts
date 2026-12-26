import { expect, it } from 'vitest';
import { phoneErr } from '../../core/limits';
import { normProfile, profileSteps } from '../../core/profile';

it('takes the phone written as 8 (029) out of the old contacts line', () => {
  const phone = '8 (029) 123-45-67';
  expect(phoneErr(phone)).toBeNull();
  const p = normProfile({ company: 'ИП Новик Д. В.', signer: 'Новик Дмитрий', contacts: phone + ', novik.by' });
  expect(p.phone).toBe(phone);
  expect(p.msg).toBe('novik.by');
  expect(profileSteps(p).find(s => s.id === 'contacts')?.done).toBe(true);
});
