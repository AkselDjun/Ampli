import { beforeEach, expect, it, vi } from 'vitest';
import { authOf, connect, login, port, send } from '../signedin';
import { changeCode, publishLive } from '../../cloud/live';
import { signTo } from '../../cloud/reply';
import { CODE_TRIES } from '../../core/signcode';
import type { LivePage } from '../../core/cloudtypes';
import { fakeFirestore, fetchFrom } from '../firestore';

vi.mock('../../account/session', () => ({ auth: authOf }));

const CODE = '048213';

beforeEach(() => connect(fetchFrom(fakeFirestore())));

it('после пяти ошибок смету нельзя обновить с прежним кодом, а с новым согласование работает', async () => {
  login('anna');
  const made = await publishLive(undefined, 'смета', 'm', CODE);
  if (!made.ok) throw new Error(made.code);
  const sign = async (code: string) => {
    login('');
    const r = await send({ do: 'look', id: made.live.id });
    return signTo(port, made.live, 'ответ', r.ok ? (r.value as LivePage).at : 0, code);
  };
  for (let i = 0; i < CODE_TRIES; i++) await sign('111111');
  expect(await sign(CODE)).toBe('locked');
  login('anna');
  expect(await publishLive(made.live, 'смета с новой ценой', 'm2', CODE)).toEqual({ ok: false, code: 'locked' });
  expect(await sign(CODE)).toBe('locked');
  login('anna');
  expect(await changeCode(made.live, '730215')).toBe('');
  expect(await publishLive(made.live, 'смета с новой ценой', 'm2', '730215')).toMatchObject({ ok: true });
  expect(await sign(CODE)).toEqual({ left: CODE_TRIES - 1 });
  expect(await sign('730215')).toEqual(['ответ']);
});
