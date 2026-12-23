import type { PassDoc } from '../core/cloudtypes';

export const PASS_CACHE_KEY = 'ampli-passes';

const KEEP = 3;
const ROOM = 600_000;

const isDoc = (x: Partial<Record<keyof PassDoc, unknown>> | null): x is PassDoc => typeof x?.id === 'string' && typeof x.at === 'number' && typeof x.data === 'string';

function read(): PassDoc[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(PASS_CACHE_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(isDoc) : [];
  } catch (e) {
    void e;
    return [];
  }
}

function write(list: PassDoc[]): void {
  try {
    if (list.length) localStorage.setItem(PASS_CACHE_KEY, JSON.stringify(list));
    else localStorage.removeItem(PASS_CACHE_KEY);
  } catch (e) {
    void e;
  }
}

export const keptPass = (id: string): PassDoc | null => read().find(d => d.id === id) ?? null;

export const dropPass = (id: string): void => write(read().filter(d => d.id !== id));

export function rememberPass(doc: PassDoc): void {
  const list: PassDoc[] = [];
  let left = ROOM;
  for (const d of [doc, ...read().filter(x => x.id !== doc.id)]) {
    if (list.length === KEEP || d.data.length > left) break;
    list.push(d);
    left -= d.data.length;
  }
  write(list);
}
