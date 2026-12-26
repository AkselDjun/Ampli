import type { LiveInfo, LivePage, LivePush, LiveTry } from '../core/cloudtypes';
import { CODE_TRIES } from '../core/signcode';
import { CloudError, alive, ask, call, codeOf, faultOf, root } from './rest';
import type { Doc, Value, Who } from './rest';

const PAGE = 100;
const TRIES = 3;
const CLOSE_AT_ONCE = 5;

const nameOf = (id: string): string => root() + '/links/' + id;
const gateOf = (id: string): string => nameOf(id) + '/gate';
const codeWrite = (id: string, proof: string): object => ({ update: { name: gateOf(id) + '/code', fields: { proof: { stringValue: proof } } } });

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
    gate: f.gate ? Number(f.gate.integerValue) || 0 : null,
    tries: Number(f.tries?.integerValue) || 0,
    data: f.data?.stringValue ?? '',
    stamp: d.updateTime ?? ''
  };
};

const infoOf = ({ data, stamp, ...info }: LivePage): LiveInfo => {
  void data;
  void stamp;
  return info;
};

export const get = async (who: Who | null, path: string): Promise<Doc | null> => {
  const { status, json } = await call(who, path);
  if (status === 200) return json as Doc;
  if (status === 403 || status === 404) return null;
  throw new CloudError(codeOf(status, faultOf(json)));
};

export const commit = async (who: Who | null, ...writes: object[]): Promise<'ok' | 'stale'> => {
  const { status, json } = await call(who, root() + ':commit', { writes });
  if (status === 200) return 'ok';
  const fault = faultOf(json);
  if (status === 409 || fault.error?.status === 'FAILED_PRECONDITION') return 'stale';
  throw new CloudError(codeOf(status, fault));
};

const forever = (id: string): object => ({ update: { name: root() + '/closed/' + id, fields: {} }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } });

export async function drop(who: Who, names: string[], parts: string[] = []): Promise<void> {
  const gone = [...parts, ...names].map(name => ({ delete: name }));
  const { status } = await call(who, root() + ':commit', { writes: [...gone, ...names.map(name => forever(name.split('/').pop() ?? ''))] });
  if (status !== 200) await ask(who, root() + ':commit', { writes: gone });
}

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

export const tryCode = ({ id, n, turn, proof, reply, stamp }: LiveTry): Promise<'ok' | 'stale'> => commit(null, {
  update: { name: nameOf(id), fields: { tries: { integerValue: String(n) }, turn: { stringValue: turn } } },
  updateMask: { fieldPaths: ['tries', 'turn'] },
  currentDocument: { updateTime: stamp }
}, {
  update: { name: gateOf(id) + '/' + turn, fields: { proof: { stringValue: proof }, reply: { stringValue: reply } } }
});

export const sendReply = (id: string, data: string, n: number, signed = false): Promise<'ok' | 'stale'> => commit(null, {
  update: { name: nameOf(id), fields: { reply: { stringValue: data }, n: { integerValue: String(n) }, ...(signed ? { tries: { integerValue: '0' } } : {}) } },
  updateMask: { fieldPaths: ['reply', 'n', ...(signed ? ['tries', 'turn'] : [])] },
  updateTransforms: [{ fieldPath: 'replied', setToServerValue: 'REQUEST_TIME' }],
  currentDocument: { exists: true }
});

export async function publish(who: Who, item: LivePush): Promise<'ok' | 'stale' | 'locked'> {
  for (let i = 0; i < TRIES; i++) {
    const now = await get(who, nameOf(item.id) + '?mask.fieldPaths=n&mask.fieldPaths=owner&mask.fieldPaths=tries');
    if (now && (Number(now.fields?.n?.integerValue) || 0) > item.n) return 'stale';
    if (item.proof && (Number(now?.fields?.tries?.integerValue) || 0) >= CODE_TRIES) return 'locked';
    const done = await commit(now ? who : await alive(who), {
      update: { name: nameOf(item.id), fields: { owner: { stringValue: who.uid }, data: { stringValue: item.data }, till: { timestampValue: new Date(item.till).toISOString() }, ...(item.proof ? { gate: { integerValue: '0' } } : {}) } },
      updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
      currentDocument: now ? { updateTime: now.updateTime } : { exists: false }
    }, ...(item.proof ? [codeWrite(item.id, item.proof)] : []));
    if (done === 'ok') return 'ok';
  }
  throw new CloudError('busy');
}

export async function setGate(who: Who, id: string, proof: string): Promise<'ok'> {
  for (let i = 0; i < TRIES; i++) {
    const now = await get(who, nameOf(id) + '?mask.fieldPaths=n&mask.fieldPaths=gate');
    if (!now) throw new CloudError('missing');
    const done = await commit(who, {
      update: { name: nameOf(id), fields: { gate: { integerValue: (now.fields?.gate ?? now.fields?.n)?.integerValue ?? '0' } } },
      updateMask: { fieldPaths: ['gate', 'tries', 'turn'] },
      currentDocument: { updateTime: now.updateTime }
    }, codeWrite(id, proof));
    if (done === 'ok') return 'ok';
  }
  throw new CloudError('busy');
}

export async function closeLink(who: Who, id: string): Promise<'ok'> {
  for (;;) {
    const { status, json } = await call(who, gateOf(id) + '?pageSize=' + PAGE + '&mask.fieldPaths=n');
    if (status !== 200 && status !== 403) throw new CloudError(codeOf(status, faultOf(json)));
    const parts = ((json as { documents?: Doc[] }).documents ?? []).map(d => d.name);
    if (parts.length < PAGE) {
      await drop(who, [nameOf(id)], parts);
      return 'ok';
    }
    await ask(who, root() + ':commit', { writes: parts.map(name => ({ delete: name })) });
  }
}

const FIELDS = ['at', 'till', 'seen', 'replied', 'n', 'reply', 'gate', 'tries'];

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
  const docs = await owned(who, collectionId, ['at', 'gate']);
  for (const d of docs) if (d.fields?.gate) await closeLink(who, d.name.split('/').pop() ?? '');
  const all = docs.filter(d => !d.fields?.gate);
  for (let i = 0; i < all.length; i += CLOSE_AT_ONCE) await drop(who, all.slice(i, i + CLOSE_AT_ONCE).map(d => d.name));
}
