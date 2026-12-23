import { describe, expect, it } from 'vitest';
import { LIVE_DAYS, liveUrl, liveOpen, newLive, normLive, openLive, readLiveHash, sealLive } from '../../core/live';
import { newProject, normProject } from '../../core/project';
import { sample } from '../../core/templates';
import { packEstimate, packProject, unpackEstimate } from '../../core/share';

const HOUR = 3600_000;

describe('короткая ссылка для заказчика', () => {
  it('адрес короткий, а номер и ключ каждый раз новые', () => {
    const a = newLive();
    const b = newLive();
    expect(a.id).not.toBe(b.id);
    expect(a.key).not.toBe(b.key);
    const url = liveUrl(a, 'https://amplirb.web.app/#estimate');
    expect(url.length).toBeLessThan(80);
    expect(readLiveHash(new URL(url).hash)).toEqual(a);
  });

  it('чужой или обрезанный адрес не читается', () => {
    for (const h of ['', '#v=', '#v=abc', '#v=' + 'a'.repeat(22), '#v=' + 'a'.repeat(22) + '.' + 'b'.repeat(21), '#v=../x.' + 'b'.repeat(22), '#p=x']) expect(readLiveHash(h)).toBeNull();
  });

  it('смета читается только ключом из ссылки', async () => {
    const l = newLive();
    const p = { ...newProject({ ...sample(), sample: false }, 'Дом'), address: 'Минск, Сурганова 1' };
    const text = packEstimate({ p, prices: {}, labor: {}, company: 'ИП', contacts: '', at: 1 });
    const data = await sealLive(l, 'estimate', text);
    expect(data).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await openLive(l, 'estimate', data)).toBe(text);
    expect(unpackEstimate((await openLive(l, 'estimate', data)) ?? '')?.p.address).toBe('Минск, Сурганова 1');
    expect(await openLive({ ...l, key: newLive().key }, 'estimate', data)).toBeNull();
  });

  it('подмена записи не проходит: другой номер, другой вид, испорченные байты', async () => {
    const l = newLive();
    const data = await sealLive(l, 'reply', 'да');
    expect(await openLive(l, 'estimate', data)).toBeNull();
    expect(await openLive({ ...l, id: newLive().id }, 'reply', data)).toBeNull();
    expect(await openLive(l, 'reply', data.slice(0, -2) + (data.endsWith('AA') ? 'BB' : 'AA'))).toBeNull();
    expect(await openLive(l, 'reply', '%%%')).toBeNull();
    expect(await openLive(l, 'reply', '')).toBeNull();
  });

  it('одинаковый текст шифруется каждый раз по-разному', async () => {
    const l = newLive();
    expect(await sealLive(l, 'reply', 'да')).not.toBe(await sealLive(l, 'reply', 'да'));
  });

  it('срок виден по проекту', () => {
    const live = { ...newLive(), at: 1000, till: 1000 + LIVE_DAYS * 24 * HOUR, mark: 'm' };
    expect(liveOpen(live, 2000)).toBe(true);
    expect(liveOpen(live, live.till + 1)).toBe(false);
    expect(liveOpen(undefined, 0)).toBe(false);
  });

  it('хранится в проекте, но не уходит в чужие руки ссылкой, копией и файлом', () => {
    const live = { ...newLive(), at: 1000, till: 2000, mark: 'm', got: 5 };
    const p = { ...newProject(sample(), 'Дом'), live };
    expect(normProject(p, true)?.live).toEqual(live);
    expect(normProject(p)?.live).toBeUndefined();
    expect(packProject(p)).toBe(packProject({ ...p, live: undefined }));
    expect(normLive({ ...live, id: 'x' })).toBeUndefined();
    expect(normLive({ ...live, key: 5 })).toBeUndefined();
    expect(normLive(null)).toBeUndefined();
  });
});
