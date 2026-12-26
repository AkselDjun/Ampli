import type { CloudDoc, MineDoc, PushItem } from '../core/cloudtypes';
import { SCHEMA } from '../core/migrate';
import { wipeOwned } from './liverest';

export type CloudCode = 'offline' | 'signed-out' | 'unverified' | 'denied' | 'missing' | 'busy' | 'failed';

export class CloudError extends Error {
  code: CloudCode;
  constructor(code: CloudCode) {
    super(code);
    this.code = code;
  }
}

export interface Who {
  uid: string;
  token: string;
  renew?: () => Promise<string>;
}

export const alive = async (who: Who): Promise<Who> => (who.renew ? { ...who, token: await who.renew() } : who);

export interface Pulled {
  docs: CloudDoc[];
  at: string;
}

export interface Value { referenceValue?: string;  integerValue?: string; stringValue?: string; booleanValue?: boolean; timestampValue?: string }
export interface Doc { name: string; fields?: Record<string, Value>; updateTime?: string }

const PAGE = 100;
const REQUEST_MS = 45_000;
const API = 'https://firestore.googleapis.com/v1/';

export const projectOf = (domain: string): string => domain.split('.')[0];

export const root = (): string => 'projects/' + projectOf(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) + '/databases/(default)/documents';
const home = (uid: string): string => root() + '/users/' + encodeURIComponent(uid);
type Shelf = 'projects' | 'mydata';
const nameOf = (uid: string, id: string, at: Shelf): string => home(uid) + '/' + at + '/' + encodeURIComponent(id);

export interface Fault { error?: { status?: string; details?: { reason?: string }[] } }

export const faultOf = (body: unknown): Fault => (Array.isArray(body) ? body[0] : body) as Fault;

export const codeOf = (status: number, body: Fault): CloudCode => {
  if (body.error?.details?.some(d => d.reason === 'SERVICE_DISABLED')) return 'missing';
  if (status === 401) return 'signed-out';
  if (status === 403) return 'denied';
  if (status === 404) return 'missing';
  if (status === 429 || status >= 500) return 'busy';
  return 'failed';
};

export const call = async (who: Who | null, path: string, body?: object): Promise<{ status: number; json: unknown }> => {
  let r: Response;
  try {
    r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { ...(who ? { authorization: 'Bearer ' + who.token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(REQUEST_MS) });
  } catch (e) {
    void e;
    throw new CloudError('offline');
  }
  return { status: r.status, json: await r.json().catch(() => ({})) };
};

export const ask = async (who: Who | null, path: string, body?: object): Promise<unknown> => {
  const { status, json } = await call(who, path, body);
  if (status !== 200) throw new CloudError(codeOf(status, faultOf(json)));
  return json;
};

const idOf = (name: string): string => {
  try {
    return decodeURIComponent(name.split('/').pop() ?? '');
  } catch (e) {
    void e;
    return '';
  }
};

const parse = (d: Doc): CloudDoc | null => {
  const f = d.fields ?? {};
  const id = idOf(d.name);
  const updated = Number(f.updated?.integerValue);
  if (!id || !Number.isFinite(updated)) return null;
  return { id, updated, gone: f.gone?.booleanValue === true, data: f.data?.stringValue ?? '' };
};

export async function pull(who: Who, since: string): Promise<Pulled> {
  const docs: CloudDoc[] = [];
  let at = since;
  let after: Value[] | null = null;
  for (;;) {
    const rows = await ask(who, home(who.uid) + ':runQuery', {
      structuredQuery: {
        from: [{ collectionId: 'projects' }],
        ...(since ? { where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN', value: { timestampValue: since } } } } : {}),
        orderBy: [{ field: { fieldPath: 'at' } }, { field: { fieldPath: '__name__' } }],
        ...(after ? { startAt: { values: after, before: false } } : {}),
        limit: PAGE
      }
    }) as { document?: Doc }[];
    const got = rows.flatMap(r => (r.document ? [r.document] : []));
    docs.push(...got.map(parse).filter(d => d !== null));
    const last = got[got.length - 1];
    if (last?.fields?.at?.timestampValue) at = last.fields.at.timestampValue;
    if (got.length < PAGE || !last) return { docs, at };
    after = [{ timestampValue: at }, { referenceValue: last.name }];
  }
}

export async function push(who: Who, item: PushItem, at: Shelf = 'projects'): Promise<'ok' | 'stale'> {
  const name = nameOf(who.uid, item.id, at);
  const seen = await call(who, home(who.uid) + '/' + at + '/' + encodeURIComponent(encodeURIComponent(item.id)) + '?mask.fieldPaths=updated');
  if (seen.status !== 200 && seen.status !== 404) throw new CloudError(codeOf(seen.status, faultOf(seen.json)));
  const now = seen.status === 200 ? seen.json as Doc : null;
  const updated = now ? Number(now.fields?.updated?.integerValue) : null;
  if (updated === item.updated) {
    if (at !== 'projects') return 'ok';
    const full = await ask(who, home(who.uid) + '/' + at + '/' + encodeURIComponent(encodeURIComponent(item.id)) + '?mask.fieldPaths=data') as Doc;
    return (full.fields?.data?.stringValue ?? '') === item.data ? 'ok' : 'stale';
  }
  if (now && updated !== item.base) return 'stale';
  const { status, json } = await call(now ? who : await alive(who), root() + ':commit', {
    writes: [{
      update: { name, fields: { updated: { integerValue: String(item.updated) }, gone: { booleanValue: item.gone }, data: { stringValue: item.data }, schema: { integerValue: String(SCHEMA) } } },
      updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
      currentDocument: now ? { updateTime: now.updateTime } : { exists: false }
    }]
  });
  if (status === 200) return 'ok';
  const fault = faultOf(json);
  if (status === 409 || fault.error?.status === 'FAILED_PRECONDITION') return 'stale';
  throw new CloudError(codeOf(status, fault));
}

export async function mine(who: Who): Promise<MineDoc[]> {
  const { documents = [] } = await ask(who, home(who.uid) + '/mydata?pageSize=' + PAGE) as { documents?: Doc[] };
  return documents.flatMap(d => {
    const doc = parse(d);
    return doc ? [{ ...doc, schema: Number(d.fields?.schema?.integerValue) || 0 }] : [];
  });
}

async function wipeAll(who: Who, at: Shelf): Promise<void> {
  for (;;) {
    const { documents = [] } = await ask(who, home(who.uid) + '/' + at + '?pageSize=' + PAGE + '&mask.fieldPaths=updated') as { documents?: Doc[] };
    if (!documents.length) return;
    await ask(who, root() + ':commit', { writes: documents.map(d => ({ delete: d.name })) });
  }
}

export async function wipe(who: Who): Promise<void> {
  await (await import('./teamrest')).wipeTeams(who);
  await wipeAll(who, 'projects');
  await wipeAll(who, 'mydata');
  await wipeOwned(who, 'links');
  await wipeOwned(who, 'passports');
}
