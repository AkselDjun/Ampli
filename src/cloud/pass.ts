import type { PassLink } from '../core/links';
import { newLive, sealLive } from '../core/live';
import { PASS_MAX } from '../core/panelpass';
import { addClosing, dropClosing } from '../store/livelinks';
import type { CloudCode } from './rest';
import { failOf, talk, whoIs } from './talk';

export type PassFail = CloudCode | 'big' | 'closed';
export type PassKept = { ok: true; pass: PassLink } | { ok: false; code: PassFail };

export async function publishPass(was: PassLink | undefined, text: string, mark: string, now = Date.now()): Promise<PassKept> {
  const address = was ? { id: was.id, key: was.key } : newLive();
  try {
    const data = await sealLive(address, 'pass', text);
    if (data.length > PASS_MAX) return { ok: false, code: 'big' };
    return await talk(async ask => {
      const uid = await whoIs(ask);
      const done = await ask({ do: 'keepPass', uid, item: { id: address.id, data, first: !was } });
      return done === 'ok' ? { ok: true, pass: { ...address, at: now, mark } } : { ok: false, code: 'closed' };
    });
  } catch (e) {
    return { ok: false, code: failOf(e) };
  }
}

export async function closePass(id: string): Promise<CloudCode | ''> {
  try {
    return await talk<''>(async ask => {
      await ask({ do: 'closePass', uid: await whoIs(ask), id });
      return '';
    });
  } catch (e) {
    return failOf(e);
  }
}

export function closePassLater(uid: string, id: string): void {
  addClosing({ uid, id, pass: true });
  void closePass(id).then(code => { if (!code) dropClosing(id); });
}

export type HandedOver = PassKept & { left?: boolean };

export async function handOver(was: PassLink, text: string, mark: string, now = Date.now()): Promise<HandedOver> {
  const r = await publishPass(undefined, text, mark, now);
  if (!r.ok) return r;
  const code = await closePass(was.id);
  if (!code) return r;
  try {
    addClosing({ uid: await talk(whoIs), id: was.id, pass: true });
  } catch (e) {
    void e;
  }
  return { ...r, left: true };
}
