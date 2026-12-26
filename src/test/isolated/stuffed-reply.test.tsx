import { useReducer, useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import { CloudError } from '../../cloud/rest';
import { links, look, publish, sendReply, setGate } from '../../cloud/liverest';
import { fakeFirestore, fetchFrom } from '../firestore';
import type { Project } from '../../core/types';
import { newProject } from '../../core/project';
import { sample } from '../../core/templates';
import { packApproval } from '../../core/links';
import { newLive, sealLive, sealReplies } from '../../core/live';
import { packEstimate } from '../../core/share';
import { freshCloud } from '../../core/cloudtypes';
import { emptyLib, libReducer } from '../../store/lib';
import { LibContext } from '../../store/LibContext';
import { init, reducer } from '../../store/reducer';
import { saveCloud, setCloudHand } from '../../store/cloudstate';
import { setLiveLinks } from '../../store/livelinks';

const me = { uid: 'u1', token: 'u1' };

const serve = async (m: CloudAsk): Promise<CloudReply> => {
  try {
    switch (m.do) {
      case 'who': return { ok: true, value: { id: 'u1', email: 'a@b.by', name: '', phone: '' } };
      case 'gate': return { ok: true, value: await setGate(me, m.id, m.proof) };
      case 'links': return { ok: true, value: await links(me) };
      default: return { ok: false, code: 'failed' };
    }
  } catch (e) {
    return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
  }
};
vi.mock('../../cloud/port', () => ({ openPort: () => ({ ask: (m: CloudAsk) => serve(m), close: () => undefined }) }));
vi.mock('../../ui/account', async load => ({ ...(await load<typeof import('../../ui/account')>()), ACCOUNT_ON: true }));

import { estimateShareOf } from '../../ui/estimateShare';
import { LiveLink } from '../../ui/LiveLink';

const onReply = vi.fn();

function Master({ start }: { start: Project }) {
  const [state, dispatch] = useReducer(reducer, { list: [start], cur: start.id }, init);
  const [lib, libDispatch] = useReducer(libReducer, emptyLib());
  const [n, setN] = useState(0);
  const p = state.list[0];
  return (
    <LibContext.Provider value={{ lib, dispatch: libDispatch }}>
      <LiveLink key={n} p={p} dispatch={dispatch} onReply={onReply} />
      <button onClick={() => dispatch({ t: 'liveGot', id: p.id, n: 1 })}>прочитано</button>
      <button onClick={() => setN(n + 1)}>заново</button>
    </LibContext.Provider>
  );
}

const press = async (name: string) => {
  const button = await screen.findByRole('button', { name });
  await act(async () => { fireEvent.click(button); });
};

beforeEach(() => {
  onReply.mockReset();
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo.firebaseapp.com');
  vi.stubGlobal('fetch', fetchFrom(fakeFirestore()));
  saveCloud(freshCloud('u1'));
  setCloudHand(null);
  setLiveLinks(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('ответ, отправленный до включения кода', () => {
  it('второй ответ, вложенный в ту же запись, не показывается как подтверждённый кодом', async () => {
    const p: Project = { ...newProject({ ...sample(), sample: false }, 'Квартира Петровых'), stage: 1 };
    const live = { ...newLive(), at: 1, till: Date.now() + 86400_000, mark: 'm' };
    await publish(me, { id: live.id, data: await sealLive(live, 'estimate', packEstimate(estimateShareOf(p, emptyLib(), 1))), till: live.till, n: 0 });
    const said = (at: number) => packApproval({ ref: p.id, name: p.name, tier: 'base', drop: [], total: 100, at });
    await sendReply(live.id, await sealReplies(live, [said(1), said(2)]), 1);
    render(<Master start={{ ...p, live }} />);
    await press('Посмотреть ответ заказчика');
    expect(onReply.mock.lastCall?.[3]).toBe(false);
    await press('прочитано');
    await press('Включить код');
    await waitFor(async () => expect((await look(live.id))?.gate).toBe(1));
    await press('заново');
    await press('Посмотреть ответ заказчика');
    expect(onReply.mock.lastCall?.[2]).toBe(said(2));
    expect(onReply.mock.lastCall?.[3]).toBe(false);
  });
});
