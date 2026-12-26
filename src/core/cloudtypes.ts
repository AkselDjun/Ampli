export interface CloudState {
  uid: string;
  since: string;
  base: Record<string, number>;
  sent: Record<string, number>;
  sum?: Record<string, string>;
  del: string[];
  away: Away[];
}

export interface Away {
  uid: string;
  ids: string[];
}

export interface CloudDoc {
  id: string;
  updated: number;
  gone: boolean;
  data: string;
}

export interface MineDoc extends CloudDoc {
  schema: number;
}

export interface PushItem extends CloudDoc {
  base: number | null;
}

export interface LiveInfo {
  id: string;
  at: number;
  till: number;
  seen: number | null;
  replied: number | null;
  n: number;
  reply: string;
  gate: number | null;
  tries: number;
}

export interface LivePage extends LiveInfo {
  data: string;
  stamp: string;
}

export interface LivePush {
  id: string;
  data: string;
  till: number;
  n: number;
  proof?: string;
}

export interface LiveTry {
  id: string;
  n: number;
  turn: string;
  proof: string;
  reply: string;
  stamp: string;
}

export interface PassDoc {
  id: string;
  at: number;
  data: string;
}

export interface PassPush {
  id: string;
  data: string;
  first: boolean;
}

export const freshCloud = (uid: string): CloudState => ({ uid, since: '', base: {}, sent: {}, del: [], away: [] });

const numbers = (o: unknown): Record<string, number> => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter((e): e is [string, number] => typeof e[1] === 'number'));

const texts = (o: unknown): Record<string, string> => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter((e): e is [string, string] => typeof e[1] === 'string'));

const strings = (o: unknown): string[] => (Array.isArray(o) ? o.filter((id): id is string => typeof id === 'string') : []);

const normAway = (o: unknown): Away | null => {
  const x = (o && typeof o === 'object' ? o : {}) as Partial<Record<keyof Away, unknown>>;
  return typeof x.uid === 'string' && x.uid ? { uid: x.uid, ids: strings(x.ids) } : null;
};

export function normCloud(o: unknown): CloudState | null {
  if (!o || typeof o !== 'object') return null;
  const x = o as Partial<Record<keyof CloudState, unknown>>;
  if (typeof x.uid !== 'string' || !x.uid) return null;
  return {
    uid: x.uid,
    since: typeof x.since === 'string' ? x.since : '',
    base: numbers(x.base),
    sent: numbers(x.sent),
    ...(x.sum ? { sum: texts(x.sum) } : {}),
    del: strings(x.del),
    away: Array.isArray(x.away) ? x.away.map(normAway).filter(a => a !== null) : []
  };
}
