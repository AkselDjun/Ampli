import { cloudHand, readCloud } from '../store/cloudstate';
import type { Person } from '../account/person';
import type { CloudAsk } from './protocol';
import type { CloudCode } from './rest';
import type { Port } from './port';
import { openPort } from './port';

export type Ask = (m: CloudAsk) => Promise<unknown>;

class Refused extends Error {
  code: CloudCode;
  constructor(code: CloudCode) {
    super(code);
    this.code = code;
  }
}

export const failOf = (e: unknown): CloudCode => (e instanceof Refused ? e.code : 'failed');

export async function talk<T>(run: (ask: Ask) => Promise<T>): Promise<T> {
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

export const whoIs = async (ask: Ask): Promise<string> => {
  const known = readCloud()?.uid;
  if (known) return known;
  const me = await ask({ do: 'who' }) as Person | null;
  if (!me) throw new Refused('signed-out');
  return me.id;
};
