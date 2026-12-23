import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo-ampli.firebaseapp.com');

import { arrangeLib, syncLib } from '../../cloud/libsync';
import type { LibIo } from '../../cloud/libsync';
import { CloudError, mine, push, wipe } from '../../cloud/rest';
import type { CloudAsk, CloudReply } from '../../cloud/protocol';
import { SCHEMA } from '../../core/migrate';
import { emptyLib, libReducer, normLib } from '../../store/lib';
import type { Lib, LibAction } from '../../store/lib';
import type { LibCloud } from '../../store/libcloud';
import { fakeFirestore, fetchFrom } from '../firestore';
import type { FakeFirestore } from '../firestore';

const PIC = 'data:image/png;base64,iVBORw0KGgo=';
let db: FakeFirestore;
let time = 100;

interface Device extends LibIo { lib: Lib; state: LibCloud | null; agreed: boolean; act: (a: LibAction) => void; shelf: Map<string, { lib: Lib; state: LibCloud }>; run: (uid?: string) => Promise<string> }

const device = (over: Partial<Lib> = {}, agreed = true): Device => {
  const d = { lib: normLib({ ...emptyLib(), ...over }), state: null, agreed, shelf: new Map() } as unknown as Device;
  d.act = a => { d.lib = libReducer(d.lib, a); };
  d.read = () => d.state;
  d.save = s => { d.state = s; };
  d.current = () => d.lib;
  d.put = async a => { d.act(a); };
  d.allowed = () => d.agreed;
  d.agree = () => { d.agreed = true; };
  d.getShelf = async uid => d.shelf.get(uid) ?? null;
  d.putShelf = async (uid, v) => { d.shelf.set(uid, v); };
  d.now = () => ++time;
  d.run = async (uid = 'u1') => {
    const ask = async (m: CloudAsk): Promise<CloudReply> => {
      try {
        const who = { uid, token: uid };
        if (m.do === 'mine') return { ok: true, value: await mine(who) };
        if (m.do === 'keep') return { ok: true, value: await push(who, m.item, 'mydata') };
        return { ok: false, code: 'failed' };
      } catch (e) {
        return { ok: false, code: e instanceof CloudError ? e.code : 'failed' };
      }
    };
    await arrangeLib(uid, d);
    return syncLib(ask, uid, d);
  };
  return d;
};

beforeEach(() => {
  db = fakeFirestore();
  vi.stubGlobal('fetch', vi.fn(fetchFrom(db)));
});
afterEach(() => vi.unstubAllGlobals());

describe('«Мои данные» в аккаунте', () => {
  it('открываются на втором устройстве и правятся с обеих сторон', async () => {
    const a = device({ prices: { A: 1 } });
    expect(await a.run()).toBe('ok');
    const b = device();
    expect(await b.run()).toBe('ok');
    expect(b.lib.prices).toEqual({ A: 1 });
    b.act({ t: 'price', name: 'B', value: '2' });
    a.act({ t: 'price', name: 'C', value: '3' });
    await b.run();
    await a.run();
    await b.run();
    expect(a.lib.prices).toEqual({ A: 1, B: 2, C: 3 });
    expect(b.lib.prices).toEqual(a.lib.prices);
  });

  it('ничего не отправляют без согласия, но второе устройство узнаёт согласие по аккаунту', async () => {
    const a = device({ prices: { A: 1 } }, false);
    expect(await a.run()).toBe('ask');
    expect(db.docs.size).toBe(0);
    a.agreed = true;
    await a.run();
    const b = device({}, false);
    expect(await b.run()).toBe('ok');
    expect(b.agreed).toBe(true);
    expect(b.lib.prices).toEqual({ A: 1 });
  });

  it('пустые данные не создают запись, а повторный запуск без правок ничего не пишет', async () => {
    const a = device();
    expect(await a.run()).toBe('ok');
    expect(db.docs.size).toBe(0);
    a.act({ t: 'price', name: 'A', value: '1' });
    await a.run();
    const was = [...db.docs.values()].map(d => d.updateTime);
    await a.run();
    expect([...db.docs.values()].map(d => d.updateTime)).toEqual(was);
  });

  it('подпись и печать уходят только по отдельной отметке, а после снятия удаляются из аккаунта', async () => {
    const a = device({ brand: { ...emptyLib().brand, name: 'Иванов', stamp: PIC } });
    await a.run();
    const all = () => JSON.stringify([...db.docs.values()]);
    expect(all()).toContain('Иванов');
    expect(all()).not.toContain('iVBOR');
    a.state = { ...a.state as LibCloud, want: true };
    await a.run();
    expect(all()).toContain('iVBOR');
    const b = device();
    await b.run();
    expect(b.lib.brand.stamp).toBe(PIC);
    expect(b.state?.img).toBe(true);
    b.state = { ...b.state as LibCloud, want: false };
    await b.run();
    expect(all()).not.toContain('iVBOR');
    expect(b.lib.brand.stamp).toBe(PIC);
    await a.run();
    expect(a.state?.img).toBe(false);
    expect(a.lib.brand.stamp).toBe(PIC);
    expect(all()).not.toContain('iVBOR');
  });

  it('данные разных аккаунтов на одном устройстве не смешиваются', async () => {
    const d = device({ prices: { A: 1 } });
    await d.run('u1');
    d.act({ t: 'price', name: 'B', value: '2' });
    expect(await d.run('u2')).toBe('ok');
    expect(d.lib.prices).toEqual({});
    expect([...db.docs.keys()].some(k => k.includes('/u2/'))).toBe(false);
    await d.run('u1');
    expect(d.lib.prices).toEqual({ A: 1, B: 2 });
  });

  it('слишком большие данные остаются на устройстве', async () => {
    const prices = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => ['Кабель ' + i + 'я'.repeat(120), 1]));
    const d = device({ prices });
    expect(await d.run()).toBe('big');
    expect(db.docs.size).toBe(0);
  });

  it('запись из более новой версии не открывается и не затирается', async () => {
    const a = device({ prices: { A: 1 } });
    await a.run();
    const doc = [...db.docs.values()][0];
    doc.fields.schema.integerValue = String(SCHEMA + 1);
    a.act({ t: 'price', name: 'B', value: '2' });
    expect(await a.run()).toBe('newer');
    expect(doc.fields.data.stringValue).not.toContain('"B"');
  });

  it('отказ сервера не теряет данные', async () => {
    const d = device({ prices: { A: 1 } });
    db.fail = { status: 403, json: {} };
    expect(await d.run()).toBe('error');
    db.fail = null;
    expect(await d.run()).toBe('ok');
    expect(db.docs.size).toBe(1);
  });

  it('удаление аккаунта удаляет и «Мои данные»', async () => {
    const d = device({ prices: { A: 1 } });
    await d.run();
    await wipe({ uid: 'u1', token: 'u1' });
    expect(db.docs.size).toBe(0);
  });
});
