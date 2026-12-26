interface Value { integerValue?: string; stringValue?: string; booleanValue?: boolean; timestampValue?: string; referenceValue?: string; arrayValue?: { values?: Value[] } }
interface Doc { name: string; fields: Record<string, Value>; updateTime: string }
interface Write { delete?: string; update?: { name: string; fields: Record<string, Value> }; updateMask?: { fieldPaths: string[] }; updateTransforms?: { fieldPath: string }[]; currentDocument?: { exists?: boolean; updateTime?: string } }
interface Query { from: unknown[]; where?: { fieldFilter: { op?: string; value: Value } }; startAt?: { values: Value[] }; limit: number }
interface Body { structuredQuery?: Query; writes?: Write[] }

export interface Answer { status: number; json: unknown }

export interface FakeFirestore {
  docs: Map<string, Doc>;
  fail: Answer | null;
  handle: (url: string, body: Body | null, uid?: string) => Answer;
}

const no = (status: number, code: string): Answer => ({ status, json: { error: { code: status, status: code } } });
const atOf = (d: Doc): string => d.fields.at.timestampValue ?? '';

const LINK = /^(.*\/links\/[^/]+)(?:\/gate(?:\/([^/]+))?)?$/;
const CODE_TRIES = 5;

const TEAM = /\/teams\/([^/]+)(?:\/(members|invites|objects)(?:\/(.+?)(?:\/marks(?:\/([^/]+))?)?)?)?$/;

export function fakeFirestore(): FakeFirestore {
  const docs = new Map<string, Doc>();
  const ROOT = 'projects/ampli-test/databases/(default)/documents';
  const homeOf = (name: string): string => name.slice(0, name.indexOf('/documents') + '/documents'.length) || ROOT;
  const inTeam = (name: string, uid: string | undefined): boolean => {
    const m = TEAM.exec(name);
    if (!m || name.includes('/users/')) return true;
    const [, lead, part, id] = m;
    const team = homeOf(name) + '/teams/' + lead;
    if (uid === lead || part === 'invites') return true;
    if (part === 'members' && id === uid) return true;
    if (!docs.has(team + '/members/' + uid)) return false;
    return !part || (part === 'objects' && (!id || !!docs.get(team + '/objects/' + id)?.fields.who.arrayValue?.values?.some(v => v.stringValue === uid)));
  };
  const ownsLink = (link: string, uid: string | undefined): boolean => !!uid && docs.get(link)?.fields.owner.stringValue === uid;
  const signable = (writes: Write[]): boolean => {
    const guests = writes.filter(w => LINK.test(w.update?.name ?? w.delete ?? ''));
    if (!guests.length) return true;
    const link = LINK.exec(guests[0].update?.name ?? guests[0].delete ?? '')?.[1] ?? '';
    const was = docs.get(link)?.fields;
    const next = guests.find(w => w.update?.name === link);
    const mask = next?.updateMask?.fieldPaths.join() ?? '';
    if (mask.startsWith('reply,n') && Number(next?.update?.fields.n.integerValue) !== (Number(was?.n?.integerValue) || 0) + 1) return false;
    if (!was?.gate) return guests.every(w => w.update?.name === link);
    if (mask === '') return guests.length === 1;
    const tries = Number(was.tries?.integerValue) || 0;
    if (mask === 'tries,turn') {
      const turn = link + '/gate/' + next?.update?.fields.turn?.stringValue;
      return tries < CODE_TRIES && Number(next?.update?.fields.tries.integerValue) === tries + 1 && !docs.has(turn) && guests.length === 2 && guests[1].update?.name === turn;
    }
    const tried = docs.get(link + '/gate/' + was.turn?.stringValue)?.fields;
    return mask === 'reply,n,tries,turn' && guests.length === 1 && !!tried && tried.reply.stringValue === next?.update?.fields.reply.stringValue && tried.proof.stringValue === docs.get(link + '/gate/code')?.fields.proof.stringValue;
  };
  let clock = Date.parse('2026-12-22T12:00:00Z');
  const db: FakeFirestore = {
    docs,
    fail: null,
    handle: (url, body, uid) => {
      if (db.fail) return db.fail;
      const { pathname } = new URL(url);
      const path = decodeURIComponent(pathname).replace('/v1/', '');
      if (path.endsWith(':runQuery') && body?.structuredQuery) {
        const q = body.structuredQuery;
        const home = path.replace(':runQuery', '') + '/' + (q.from[0] as { collectionId: string }).collectionId + '/';
        if (/\/(links|passports)\/$/.test(home)) {
          const owner = q.where?.fieldFilter.value.stringValue;
          const from = q.startAt?.values[0].referenceValue ?? '';
          return { status: 200, json: [...docs.values()].filter(d => d.name.startsWith(home) && !d.name.slice(home.length).includes('/') && d.fields.owner.stringValue === owner && d.name > from).sort((a, b) => a.name.localeCompare(b.name)).slice(0, q.limit).map(document => ({ document })) };
        }
        if (/\/(teams|members|invites|objects|marks)\/$/.test(home)) {
          if (!inTeam(home.slice(0, -1), uid)) return no(403, 'PERMISSION_DENIED');
          const has = q.where?.fieldFilter.value.stringValue;
          const rows = [...docs.values()].filter(d => d.name.startsWith(home) && !d.name.slice(home.length).includes('/') && (!has || d.fields.who.arrayValue?.values?.some(v => v.stringValue === has)));
          return { status: 200, json: rows.sort((a, b) => a.name.localeCompare(b.name)).map(document => ({ document })) };
        }
        const since = q.where?.fieldFilter.value.timestampValue ?? '';
        const [at, ref] = q.startAt?.values ?? [];
        const rows = [...docs.values()]
          .filter(d => d.name.startsWith(home) && (!since || Date.parse(atOf(d)) > Date.parse(since)))
          .sort((a, b) => atOf(a).localeCompare(atOf(b)) || a.name.localeCompare(b.name))
          .filter(d => !at || atOf(d) > (at.timestampValue ?? '') || (atOf(d) === at.timestampValue && d.name > (ref.referenceValue ?? '')))
          .slice(0, q.limit);
        return { status: 200, json: rows.length ? rows.map(document => ({ document })) : [{ readTime: '' }] };
      }
      if (path.endsWith(':commit') && body?.writes) {
        if (!uid && !signable(body.writes)) return no(403, 'PERMISSION_DENIED');
        for (const w of body.writes) {
          const name = w.delete ?? w.update?.name ?? '';
          const seat = /^(.*\/teams\/[^/]+)\/members\/[^/]+$/.exec(name);
          const code = w.update?.fields.code?.stringValue;
          if (seat && !name.includes('/users/') && code && docs.get(seat[1] + '/invites/' + code)?.fields.role.stringValue !== w.update?.fields.role.stringValue) return no(403, 'PERMISSION_DENIED');
          if (!inTeam(name, uid)) return no(403, 'PERMISSION_DENIED');
          const was = docs.get(name);
          const address = /^(.*)\/(?:links|passports)\/([^/]+)$/.exec(name);
          if (w.update && !was && address && docs.has(address[1] + '/closed/' + address[2])) return no(403, 'PERMISSION_DENIED');
          if (w.currentDocument?.exists === false && was) return no(409, 'ALREADY_EXISTS');
          if (w.currentDocument?.exists === true && !was) return no(404, 'NOT_FOUND');
          if (w.currentDocument?.updateTime && was?.updateTime !== w.currentDocument.updateTime) return no(400, 'FAILED_PRECONDITION');
        }
        for (const w of body.writes) {
          if (w.delete) {
            docs.delete(w.delete);
            continue;
          }
          if (!w.update) return no(400, 'INVALID_ARGUMENT');
          const was = docs.get(w.update.name);
          clock += 1000;
          const at = new Date(clock).toISOString();
          const kept = w.updateMask ? Object.fromEntries(Object.entries(was?.fields ?? {}).filter(([k]) => !w.updateMask?.fieldPaths.includes(k))) : {};
          docs.set(w.update.name, { name: w.update.name, updateTime: at, fields: { ...kept, ...w.update.fields, ...Object.fromEntries((w.updateTransforms ?? (LINK.test(w.update.name) ? [] : [{ fieldPath: 'at' }])).map(t => [t.fieldPath, { timestampValue: at }])) } });
        }
        return { status: 200, json: {} };
      }
      if (!inTeam(path.replace(/\/marks$/, ''), uid)) return no(403, 'PERMISSION_DENIED');
      const gate = LINK.exec(path);
      if (gate && path.includes('/gate') && (gate[2] || !ownsLink(gate[1], uid))) return no(403, 'PERMISSION_DENIED');
      if (/\/(projects|mydata|marks|gate)$/.test(path)) return { status: 200, json: { documents: [...docs.values()].filter(d => d.name.startsWith(path + '/')) } };
      const doc = docs.get(path);
      return doc ? { status: 200, json: doc } : no(404, 'NOT_FOUND');
    }
  };
  return db;
}

export const fetchFrom = (db: FakeFirestore) => (url: string, init?: { body?: string; headers?: Record<string, string> }): Promise<Response> => {
  const { status, json } = db.handle(url, init?.body ? JSON.parse(init.body) as Body : null, init?.headers?.authorization?.replace('Bearer ', ''));
  return Promise.resolve(new Response(JSON.stringify(json), { status }));
};
