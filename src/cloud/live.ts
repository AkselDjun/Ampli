import type { LiveInfo } from '../core/cloudtypes';
import type { Live } from '../core/links';
import type { Project } from '../core/types';
import { LIVE_DAYS, LIVE_MAX, newLive, sealLive } from '../core/live';
import { readCloud } from '../store/cloudstate';
import { addClosing, dropClosing, readClosing, setLiveLinks } from '../store/livelinks';
import type { CloudCode } from './rest';
import type { Port } from './port';
import { closePassLater } from './pass';
import { failOf, talk, whoIs } from './talk';

export type LiveFail = CloudCode | 'big' | 'answered';
export type Published = { ok: true; live: Live } | { ok: false; code: LiveFail };

const DAY = 86_400_000;

export async function syncLinks(send: Port['ask'], uid: string): Promise<LiveInfo[] | null> {
  for (const c of readClosing()) {
    if (c.uid !== uid) continue;
    const r = await send(c.pass ? { do: 'closePass', uid, id: c.id } : { do: 'close', uid, id: c.id });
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
  if (!uid) return;
  if (p.pass) closePassLater(uid, p.pass.id);
  if (!p.live) return;
  const { id } = p.live;
  addClosing({ uid, id });
  void closeLive(id).then(code => { if (!code) dropClosing(id); });
}
