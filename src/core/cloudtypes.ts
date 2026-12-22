export interface CloudState {
  uid: string;
  since: string;
  base: Record<string, number>;
  sent: Record<string, number>;
  del: string[];
}

export interface CloudDoc {
  id: string;
  updated: number;
  gone: boolean;
  data: string;
}

export interface PushItem extends CloudDoc {
  base: number | null;
}

export const freshCloud = (uid: string): CloudState => ({ uid, since: '', base: {}, sent: {}, del: [] });

const numbers = (o: unknown): Record<string, number> => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter((e): e is [string, number] => typeof e[1] === 'number'));

export function normCloud(o: unknown): CloudState | null {
  if (!o || typeof o !== 'object') return null;
  const x = o as Partial<Record<keyof CloudState, unknown>>;
  if (typeof x.uid !== 'string' || !x.uid) return null;
  return {
    uid: x.uid,
    since: typeof x.since === 'string' ? x.since : '',
    base: numbers(x.base),
    sent: numbers(x.sent),
    del: Array.isArray(x.del) ? x.del.filter((id): id is string => typeof id === 'string') : []
  };
}
