import type { PassDoc, PassPush } from '../core/cloudtypes';
import { alive, root } from './rest';
import type { Who } from './rest';
import { commit, drop, get, time } from './liverest';

const nameOf = (id: string): string => root() + '/passports/' + id;

export async function lookPass(id: string): Promise<PassDoc | null> {
  const f = (await get(null, nameOf(id)))?.fields;
  return f ? { id, at: time(f.at) ?? 0, data: f.data?.stringValue ?? '' } : null;
}

export async function keepPass(who: Who, item: PassPush): Promise<'ok' | 'stale'> {
  const now = await get(who, nameOf(item.id) + '?mask.fieldPaths=at');
  if (!now && !item.first) return 'stale';
  return commit(now ? who : await alive(who), {
    update: { name: nameOf(item.id), fields: { owner: { stringValue: who.uid }, data: { stringValue: item.data } } },
    updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
    currentDocument: { exists: !!now }
  });
}

export async function closePass(who: Who, id: string): Promise<'ok'> {
  await drop(who, [nameOf(id)]);
  return 'ok';
}
