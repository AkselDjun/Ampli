import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

interface Seed {
  lines: unknown[];
  photos?: unknown[];
  extra?: Record<string, unknown>;
}

const app = (id: string, name: string, w: number, n = 1) => ({ id, name, w, n, br: 0 });

export const line = (i: number, name: string, zone: string, w: number) => ({ id: 'q' + i, name, type: 'power', phase: 'L1', len: 12, zone, wet: false, apps: [app('a' + i, name, w)] });

const project = ({ lines, photos = [], extra = {} }: Seed) => ({
  schema: 25,
  id: 'print',
  name: 'Проверка печати',
  address: 'Минск, Сурганова 24',
  client: 'Петров П. П.',
  author: 'Иванов И. И.',
  created: 1793880000000,
  updated: 1793966400000,
  sample: false,
  cfg: { supply: 1, method: 'wall', drop: 0, ko: 0.4, k: 1, alloc: 12, minS: 'safe', zs: 0.3, feeder: 0, prot: 'rcd', spd: 'off', vr: 'off', afdd: 'off' },
  lines,
  rooms: [],
  checks: {},
  proto: { date: '', device: '', by: '' },
  photos,
  ...extra
});

export async function open(page: Page, seed: Seed) {
  await page.addInitScript(p => {
    const w = window as unknown as { printedImages?: { text: number; frames: number; ready: number }[] };
    window.print = () => {
      const imgs = [...document.querySelectorAll<HTMLImageElement>('.printdoc .wd-img img, .printdoc .pd-obs-ph img')];
      const frames = document.querySelectorAll('.printdoc .wd-img').length + document.querySelectorAll('.printdoc .pd-obs-ph').length;
      (w.printedImages ??= []).push({ text: (document.querySelector('.printdoc')?.textContent ?? '').length, frames, ready: imgs.filter(i => i.complete && i.naturalWidth > 0).length });
    };
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('ampli-onboarding-v1', 'done');
    localStorage.setItem('ampli-onboarding-fresh', '13');
    localStorage.setItem('ampli-v1', JSON.stringify({ cur: p.id, list: [p] }));
  }, project(seed));
  await page.goto('./#work/docs');
  await ready(page);
}

export async function ready(page: Page) {
  await expect(page.getByRole('button', { name: 'Напечатать один документ' })).toBeVisible();
}

export async function photos(page: Page, ids: string[]) {
  await page.evaluate(async list => {
    const c = document.createElement('canvas');
    c.width = 1600;
    c.height = 1200;
    const x = c.getContext('2d') as CanvasRenderingContext2D;
    const im = x.createImageData(c.width, c.height);
    for (let i = 0; i < im.data.length; i++) im.data[i] = i % 4 === 3 ? 255 : (i * 7919) % 251;
    x.putImageData(im, 0, 0);
    const blob = await new Promise<Blob>(r => c.toBlob(b => r(b as Blob), 'image/jpeg', 0.8));
    const data = await blob.arrayBuffer();
    await new Promise<void>((resolve, reject) => {
      const r = indexedDB.open('ampli-photos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('p');
      r.onerror = () => reject(r.error);
      r.onsuccess = () => {
        const tx = r.result.transaction('p', 'readwrite');
        list.forEach(id => tx.objectStore('p').put({ type: 'image/jpeg', data }, id));
        tx.oncomplete = () => { r.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, ids);
  const loaded = page.waitForResponse(r => /PrintDoc-.*\.js/.test(r.url()));
  await page.reload();
  await ready(page);
  await (await loaded).finished();
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function slow(this: IDBObjectStore, key: IDBValidKey) {
      const req = get.call(this, key);
      let run: ((e: Event) => void) | null = null;
      Object.defineProperty(req, 'onsuccess', { set: v => { run = v; } });
      req.addEventListener('success', e => { setTimeout(() => run?.call(req, e), 150); });
      return req;
    };
  });
}

export async function print(page: Page, name: string) {
  await page.getByRole('button', { name: 'Напечатать один документ' }).click();
  await page.getByRole('menuitem', { name, exact: true }).click();
  await page.waitForFunction(() => ((window as unknown as { printedImages?: unknown[] }).printedImages ?? []).length > 0);
  return page.evaluate(() => (window as unknown as { printedImages: { text: number; frames: number; ready: number }[] }).printedImages[0]);
}

export const lines = [line(0, 'Духовой шкаф', 'Кухня', 2200), line(1, 'Кондиционер', 'Комнаты', 1000)];
