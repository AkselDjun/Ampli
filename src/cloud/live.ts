import type { LiveInfo } from '../core/cloudtypes';
import type { Live } from '../core/links';
import type { Project } from '../core/types';
import { LIVE_DAYS, LIVE_MAX, newLive, sealLive } from '../core/live';
import { cloudHand, readCloud } from '../store/cloudstate';
import { addClosing, dropClosing, readClosing, setLiveLinks } from '../store/livelinks';
import type { Person } from '../account/person';
import type { CloudAsk } from './protocol';
import type { CloudCode } from './rest';
import type { Port } from './port';
import { openPort } from './port';

export type LiveFail = CloudCode | 'big' | 'answered';
export type Published = { ok: true; live: Live } | { ok: false; code: LiveFail };

const DAY = 86_400_000;

class Refused extends Error {
  code: CloudCode;
  constructor(code: CloudCode) {
    super(code);
    this.code = code;
  }
}

const failOf = (e: unknown): CloudCode => (e instanceof Refused ? e.code : 'failed');

async function talk<T>(run: (ask: (m: CloudAsk) => Promise<unknown>) => Promise<T>): Promise<T> {
  const hand = cloudHand();
  const port = hand ? null : openPort();
  const send = (hand ?? port as Port).ask;
  try {
    return await run(async m => {
      const r = await send(m);
      if (!r.ok) throw new Refused(r.code);
      return r.value;
    });
  } finally {
    port?.close();
  }
}

const whoIs = async (ask: (m: CloudAsk) => Promise<unknown>): Promise<string> => {
  const known = readCloud()?.uid;
  if (known) return known;
  const me = await ask({ do: 'who' }) as Person | null;
  if (!me) throw new Refused('signed-out');
  return me.id;
};

export async function syncLinks(send: Port['ask'], uid: string): Promise<LiveInfo[] | null> {
  for (const c of readClosing()) {
    if (c.uid !== uid) continue;
    const r = await send({ do: 'close', uid, id: c.id });
    if (r.ok || r.code === 'denied') dropClosing(c.id);
  }
  const r = await send({ do: 'links', uid });
  if (!r.ok) return null;
  const list = r.value as LiveInfo[];
  setLiveLinks(list);
  return list;
}

export async function refreshLinks(): Promise<boolean> {
  try {
    return await talk(async ask => {
      const uid = await whoIs(ask);
      setLiveLinks(await ask({ do: 'links', uid }) as LiveInfo[]);
      return true;
    });
  } catch (e) {
    void e;
    return false;
  }
}

export async function publishLive(was: Live | undefined, text: string, mark: string, now = Date.now()): Promise<Published> {
  const address = was ? { id: was.id, key: was.key } : newLive();
  try {
    const data = await sealLive(address, 'estimate', text);
    if (data.length > LIVE_MAX) return { ok: false, code: 'big' };
    const till = now + LIVE_DAYS * DAY;
    return await talk(async ask => {
      const uid = await whoIs(ask);
      const done = await ask({ do: 'publish', uid, item: { id: address.id, data, till, n: was?.got ?? 0 } });
      setLiveLinks(await ask({ do: 'links', uid }) as LiveInfo[]);
      return done === 'ok' ? { ok: true, live: { ...address, at: now, till, mark } } : { ok: false, code: 'answered' };
    });
  } catch (e) {
    return { ok: false, code: failOf(e) };
  }
}

export async function closeLive(id: string): Promise<CloudCode | ''> {
  try {
    return await talk<''>(async ask => {
      const uid = await whoIs(ask);
      await ask({ do: 'close', uid, id });
      setLiveLinks(await ask({ do: 'links', uid }) as LiveInfo[]);
      return '';
    });
  } catch (e) {
    return failOf(e);
  }
}

export function closeWithProject(p: Project): void {
  const uid = readCloud()?.uid;
  if (!p.live || !uid) return;
  const { id } = p.live;
  addClosing({ uid, id });
  void closeLive(id).then(code => { if (!code) dropClosing(id); });
}
