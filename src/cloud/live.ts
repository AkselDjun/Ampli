import type { LiveInfo } from '../core/cloudtypes';
import type { Live, LiveAddress } from '../core/links';
import type { Project } from '../core/types';
import type { LiveKind } from '../core/live';
import { LIVE_DAYS, LIVE_MAX, newLive, sealLive } from '../core/live';
import { codeProof } from '../core/signcode';
import { readCloud } from '../store/cloudstate';
import { addClosing, dropClosing, readClosing, setLiveLinks } from '../store/livelinks';
import type { CloudCode } from './rest';
import type { Port } from './port';
import { closePassLater } from './pass';
import type { Ask } from './talk';
import { failOf, talk, whoIs } from './talk';

export type LiveFail = CloudCode | 'big' | 'answered' | 'locked';
export type Refused = { ok: false; code: LiveFail };
export type Published = { ok: true; live: Live } | Refused;
type Sent = { ok: true; at: LiveAddress & { at: number; till: number } } | Refused;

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

const renew = (ask: Ask, uid: string): Promise<void> => ask({ do: 'links', uid }).then(list => setLiveLinks(list as LiveInfo[]), () => undefined);

export async function sendLink(was: (LiveAddress & { got?: number }) | undefined, kind: LiveKind, days: number, text: string, now: number, code?: string): Promise<Sent> {
  const address = was ? { id: was.id, key: was.key } : newLive();
  try {
    const data = await sealLive(address, kind, text);
    if (data.length > LIVE_MAX) return { ok: false, code: 'big' };
    const till = now + days * DAY;
    const proof = code && await codeProof(address, code);
    return await talk(async (ask): Promise<Sent> => {
      const uid = await whoIs(ask);
      const done = await ask({ do: 'publish', uid, item: { id: address.id, data, till, n: was?.got ?? 0, ...(proof ? { proof } : {}) } });
      await renew(ask, uid);
      return done === 'ok' ? { ok: true, at: { ...address, at: now, till } } : { ok: false, code: done === 'locked' ? 'locked' : 'answered' };
    });
  } catch (e) {
    return { ok: false, code: failOf(e) };
  }
}

export async function publishLive(was: Live | undefined, text: string, mark: string, code: string, now = Date.now()): Promise<Published> {
  const r = await sendLink(was, 'estimate', LIVE_DAYS, text, now, code);
  return r.ok ? { ok: true, live: { ...r.at, mark } } : r;
}

async function onLink(run: (ask: Ask, uid: string) => Promise<unknown>): Promise<CloudCode | ''> {
  try {
    return await talk<''>(async ask => {
      const uid = await whoIs(ask);
      await run(ask, uid);
      await renew(ask, uid);
      return '';
    });
  } catch (e) {
    return failOf(e);
  }
}

export const closeLive = (id: string): Promise<CloudCode | ''> => onLink((ask, uid) => ask({ do: 'close', uid, id }));

export async function changeCode(l: LiveAddress, code: string): Promise<CloudCode | ''> {
  const proof = await codeProof(l, code);
  return onLink((ask, uid) => ask({ do: 'gate', uid, id: l.id, proof }));
}

export async function closeLater(uid: string, ids: string[]): Promise<void> {
  ids.forEach(id => addClosing({ uid, id }));
  for (const id of ids) if (!await closeLive(id)) dropClosing(id);
}

export const linksOf = (p: Project): string[] => [...(p.live ? [p.live.id] : []), ...(p.asks ?? []).map(x => x.id)];

export function closeWithProject(p: Project): void {
  const uid = readCloud()?.uid;
  if (!uid) return;
  if (p.pass) closePassLater(uid, p.pass.id);
  void closeLater(uid, linksOf(p));
}
