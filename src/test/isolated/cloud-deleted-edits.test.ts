import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo-ampli.firebaseapp.com');

import { unsaved } from '../../core/cloudsync';
import { Device, blankSample, inCloud, make, openNet } from '../devices';
import type { Net } from '../devices';

let net: Net;
beforeEach(() => { net = openNet(); });
afterEach(() => vi.unstubAllGlobals());

const pair = async () => {
  const a = new Device([make('a', 'Дом'), make('b', 'Дача')]);
  const b = new Device([blankSample()]);
  await a.sync();
  await b.sync();
  return [a, b];
};

describe('обмен проектами', () => {
  it('правка без связи, сделанная раньше удаления на другом устройстве, доходит до аккаунта', async () => {
    const [a, b] = await pair();
    a.rename('a', 'правка на объекте');
    b.rename('a', 'правка в офисе');
    await b.sync();
    b.act({ t: 'delProject', id: 'a' });
    await b.sync();
    await a.sync();
    await a.sync();
    expect(a.text()).toContain('правка на объекте');
    expect(a.view.phase).toBe('ok');
    expect(inCloud(net, 'u1').filter(x => !x.gone).map(x => x.data).join()).toContain('правка на объекте');
  });

  it('проект, возвращённый из копии после удаления, не считается сохранённым, пока его нет в аккаунте', async () => {
    const [a] = await pair();
    const copy = structuredClone(a.state.list[0]);
    a.act({ t: 'delProject', id: 'a' });
    await a.sync();
    a.act({ t: 'importProjects', projects: [copy] });
    await a.sync();
    expect(a.names()).toContain('Дом');
    const kept = inCloud(net, 'u1').some(x => x.id === 'a' && !x.gone);
    const named = unsaved(a.state.list, a.cloud?.base ?? {}).includes('Дом');
    expect(kept || named).toBe(true);
  });
});
