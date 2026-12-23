import type { LiveInfo, LivePage, LivePush } from '../core/cloudtypes';
import { CloudError, ask, call, codeOf, faultOf, root } from './rest';
import type { Doc, Value, Who } from './rest';

const PAGE = 100;
const TRIES = 3;

const nameOf = (id: string): string => root() + '/links/' + id;

export const time = (v: Value | undefined): number | null => {
  const t = Date.parse(v?.timestampValue ?? '');
  return Number.isFinite(t) ? t : null;
};

const parse = (d: Doc): LivePage => {
  const f = d.fields ?? {};
  return {
    id: d.name.split('/').pop() ?? '',
    at: time(f.at) ?? 0,
    till: time(f.till) ?? 0,
    seen: time(f.seen),
    replied: time(f.replied),
    n: Number(f.n?.integerValue) || 0,
    reply: f.reply?.stringValue ?? '',
    data: f.data?.stringValue ?? ''
  };
};

const infoOf = ({ data, ...info }: LivePage): LiveInfo => {
  void data;
  return info;
};

export const get = async (who: Who | null, path: string): Promise<Doc | null> => {
  const { status, json } = await call(who, path);
  if (status === 200) return json as Doc;
  if (status === 403 || status === 404) return null;
  throw new CloudError(codeOf(status, faultOf(json)));
};

export const commit = async (who: Who | null, write: object): Promise<'ok' | 'stale'> => {
  const { status, json } = await call(who, root() + ':commit', { writes: [write] });
  if (status === 200) return 'ok';
  const fault = faultOf(json);
  if (status === 409 || fault.error?.status === 'FAILED_PRECONDITION') return 'stale';
  throw new CloudError(codeOf(status, fault));
};

export async function look(id: string): Promise<LivePage | null> {
  const d = await get(null, nameOf(id));
  return d && parse(d);
}

export const markSeen = (id: string): Promise<'ok' | 'stale'> => commit(null, {
  update: { name: nameOf(id), fields: {} },
  updateMask: { fieldPaths: [] },
  updateTransforms: [{ fieldPath: 'seen', setToServerValue: 'REQUEST_TIME' }],
  currentDocument: { exists: true }
});

export const sendReply = (id: string, data: string, n: number): Promise<'ok' | 'stale'> => commit(null, {
  update: { name: nameOf(id), fields: { reply: { stringValue: data }, n: { integerValue: String(n) } } },
  updateMask: { fieldPaths: ['reply', 'n'] },
  updateTransforms: [{ fieldPath: 'replied', setToServerValue: 'REQUEST_TIME' }],
  currentDocument: { exists: true }
});

export async function publish(who: Who, item: LivePush): Promise<'ok' | 'stale'> {
  for (let i = 0; i < TRIES; i++) {
    const now = await get(who, nameOf(item.id) + '?mask.fieldPaths=n&mask.fieldPaths=owner');
    if (now && (Number(now.fields?.n?.integerValue) || 0) > item.n) return 'stale';
    const done = await commit(who, {
      update: { name: nameOf(item.id), fields: { owner: { stringValue: who.uid }, data: { stringValue: item.data }, till: { timestampValue: new Date(item.till).toISOString() } } },
      updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
      currentDocument: now ? { updateTime: now.updateTime } : { exists: false }
    });
    if (done === 'ok') return 'ok';
  }
  throw new CloudError('busy');
}

export async function closeLink(who: Who, id: string): Promise<'ok'> {
  await ask(who, root() + ':commit', { writes: [{ delete: nameOf(id) }] });
  return 'ok';
}

const FIELDS = ['at', 'till', 'seen', 'replied', 'n', 'reply'];

export async function owned(who: Who, collectionId: string, fields: string[]): Promise<Doc[]> {
  const out: Doc[] = [];
  let after = '';
  for (;;) {
    const rows = await ask(who, root() + ':runQuery', {
      structuredQuery: {
        select: { fields: fields.map(fieldPath => ({ fieldPath })) },
        from: [{ collectionId }],
        where: { fieldFilter: { field: { fieldPath: 'owner' }, op: 'EQUAL', value: { stringValue: who.uid } } },
        orderBy: [{ field: { fieldPath: '__name__' } }],
        ...(after ? { startAt: { values: [{ referenceValue: after }], before: false } } : {}),
        limit: PAGE
      }
    }) as { document?: Doc }[];
    const got = rows.flatMap(r => (r.document ? [r.document] : []));
    out.push(...got);
    if (got.length < PAGE) return out;
    after = got[got.length - 1].name;
  }
}

export const links = async (who: Who): Promise<LiveInfo[]> => (await owned(who, 'links', FIELDS)).map(d => infoOf(parse(d)));

export async function wipeOwned(who: Who, collectionId: string): Promise<void> {
  const all = await owned(who, collectionId, ['at']);
  for (let i = 0; i < all.length; i += PAGE) await ask(who, root() + ':commit', { writes: all.slice(i, i + PAGE).map(d => ({ delete: d.name })) });
}
