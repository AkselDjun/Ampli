import { beforeEach, expect, it, vi } from 'vitest';
import { authOf, connect, login, port, send } from '../signedin';
import { publishLive } from '../../cloud/live';
import type { Port } from '../../cloud/port';
import { signTo } from '../../cloud/reply';
import type { LivePage } from '../../core/cloudtypes';
import { fakeFirestore, fetchFrom } from '../firestore';

vi.mock('../../account/session', () => ({ auth: authOf }));

const CODE = '048213';

beforeEach(() => connect(fetchFrom(fakeFirestore())));

const together = async (second: string) => {
  login('anna');
  const made = await publishLive(undefined, 'смета', 'm', CODE);
  if (!made.ok) throw new Error(made.code);
  login('');
  const look = await send({ do: 'look', id: made.live.id });
  const at = look.ok ? (look.value as LivePage).at : 0;
  let other: unknown;
  const slow: Port = {
    ...port,
    ask: async m => {
      const r = await port.ask(m);
      if (m.do === 'try' && !other) other = await signTo(port, made.live, 'ответ жены', at, second);
      return r;
    }
  };
  return { first: await signTo(slow, made.live, 'ответ мужа', at, CODE), other };
};

it('верный код не назван неверным, если в ту же секунду по ссылке согласовал второй человек', async () => {
  const { first, other } = await together(CODE);
  expect(other).toEqual(['ответ жены']);
  expect(first).not.toHaveProperty('left');
});

it('верный код не назван неверным, если в ту же секунду второй человек ошибся в коде', async () => {
  const { first, other } = await together('111111');
  expect(other).toHaveProperty('left');
  expect(first).not.toHaveProperty('left');
});
