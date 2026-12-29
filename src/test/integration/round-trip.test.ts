import { tierPrices } from '../../core/tiers';
import { describe, expect, it } from 'vitest';
import type { Project } from '../../core/types';
import { billExtras } from '../../core/changes';
import { normProject } from '../../core/project';
import { packEstimate, packProject, unpackEstimate, unpackProject } from '../../core/share';
import { APP_VERSION, NORMS_EDITION } from '../../core/version';
import { backupArchive, restorePhotos, validateBackup } from '../../store/backup';
import { delPhoto, getPhoto, putPhoto } from '../../store/photos';
import { loadBoot, readProjects, saveBoot, writeProjects } from '../../store/storage';
import { PHOTO_BYTES, fullProject, withoutIds } from './full';
import { LABOR, MARKUP, PRICES, documents } from './docs';

const fileText = (p: Project): string => JSON.stringify({ app: 'ampli', version: 1, appVersion: APP_VERSION, norms: NORMS_EDITION, ...p }, null, 2);
const numbered = (p: Project): Project => JSON.parse(p.lines.reduce((s, l, i) => s.replace(new RegExp('"' + l.id + '(?=[":])', 'g'), '"L' + i), JSON.stringify(p))) as Project;
const shared = (p: Project) => withoutIds({ ...numbered(p), photos: [], live: undefined, signCode: undefined, pass: undefined, asks: undefined, pay: undefined, visits: undefined, team: undefined });
const linked = (p: Project) => withoutIds({ ...p, photos: [], stage: undefined, sent: undefined, deal: undefined, signs: undefined, extras: undefined, orders: undefined, walk: undefined, call: undefined, grid: undefined, archived: undefined, normsOk: undefined, nudged: undefined, live: undefined, signCode: undefined, pass: undefined, asks: undefined, pay: undefined, visits: undefined, team: undefined, log: undefined, plan: undefined, show3d: undefined, lines: p.lines.map(l => ({ ...l, notes: undefined })) });
const kept = (p: Project) => ({ id: p.id, lines: p.lines.map(l => l.id), photos: p.photos, content: withoutIds(p) });

describe('a project with every feature keeps its calculation and documents', () => {
  const p = fullProject();
  const docs = documents(p);
  const inLink: Project = { ...p, lines: p.lines.map(l => ({ ...l, notes: undefined })), deal: undefined, extras: undefined, orders: undefined };
  const linkDocs = documents(inLink);

  it('through a project file', () => {
    const q = normProject(JSON.parse(fileText(p))) as Project;
    expect(q.id).not.toBe(p.id);
    expect(q.photos).toEqual([]);
    expect(shared(q)).toEqual(shared(p));
    expect(documents(q)).toEqual(docs);
  });

  it('through a project link', () => {
    const q = unpackProject(packProject(p)) as Project;
    expect(q.photos).toEqual([]);
    expect(linked({ ...q, created: p.created })).toEqual(linked(p));
    expect(q.stage).toBeUndefined();
    expect(q.lines.some(l => l.notes)).toBe(false);
    expect(documents(q)).toEqual(linkDocs);
  });

  it('through a client estimate link with tiers, prices and work rates', () => {
    const [prices, safe, max] = tierPrices(PRICES, MARKUP);
    const e = unpackEstimate(packEstimate({ p, prices, labor: LABOR, company: 'ИП Сидоров', contacts: '+375 29 000-00-00', at: p.updated, tiers: [safe, max] }));
    expect(e).not.toBeNull();
    expect(e?.prices).toEqual(prices);
    expect(e?.labor).toEqual(LABOR);
    expect(e?.tiers).toEqual([safe, max]);
    expect(e?.p.part).toBeUndefined();
    expect(e && linked({ ...e.p, created: p.created })).toEqual(linked({ ...p, part: undefined }));
    expect(e?.p.lines.some(l => l.notes)).toBe(false);
    expect(e?.p.extras).toEqual(billExtras(p));
    expect(e && documents(e.p)).toEqual(documents({ ...inLink, extras: billExtras(p) }));
  });

  it('through the browser storage', async () => {
    await writeProjects([p], []);
    expect((await readProjects()).map(kept)).toEqual([kept(p)]);
    expect(saveBoot(p, [p.id])).toBe(true);
    expect(loadBoot().list.map(kept)).toEqual([kept(p)]);
  });

  it('through a backup archive together with photos and wiring traces', async () => {
    for (const [id, text] of Object.entries(PHOTO_BYTES)) await putPhoto(id, new Blob([text], { type: 'image/jpeg' }));
    const data = JSON.parse((await backupArchive([p])).text);
    for (const id of Object.keys(PHOTO_BYTES)) await delPhoto(id);
    expect(() => validateBackup(data)).not.toThrow();
    const list = (data.list as unknown[]).map(x => normProject(x, true) as Project);
    expect(list.map(kept)).toEqual([kept(p)]);
    await restorePhotos(data, list);
    for (const [id, text] of Object.entries(PHOTO_BYTES)) expect(await (await getPhoto(id))?.text()).toBe(text);
    const q = list[0];
    expect(q.photos?.map(ph => q.lines.findIndex(l => l.id === ph.line))).toEqual([0, 2, -1]);
    expect(documents(q)).toEqual(docs);
  });
});
