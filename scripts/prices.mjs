import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SOURCES, plain, readCards, readRobots } from './shopcards.mjs';

const AGENT = 'Mozilla/5.0 (compatible; PriceSnapshot/1.0)';
const PAUSE_MS = 2000;
const TIMEOUT_MS = 30000;
const PAGES_PER_PATH = 30;
const PAGES_PER_SHOP = 200;
const KEEP_DAYS = 7;
const DAY = 86400000;

const wait = ms => new Promise(done => setTimeout(done, ms));

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': AGENT, 'Accept-Language': 'ru' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.text();
}

export async function collectShop(source, { load = get, pause = PAUSE_MS, perPath = PAGES_PER_PATH, perShop = PAGES_PER_SHOP } = {}) {
  const allowed = readRobots(await load(source.base + '/robots.txt'));
  const goods = new Map();
  const notes = [];
  let left = perShop;
  for (const path of source.paths) {
    for (let n = 1; n <= perPath && left > 0; n++) {
      const at = source.page(path, n);
      if (!allowed(at)) {
        notes.push(at + ': запрещено robots.txt');
        break;
      }
      left--;
      await wait(pause);
      let cards;
      let html;
      try {
        html = await load(source.base + at);
        cards = readCards(html, source.rule, source.base);
        if (n === 1 && !cards.length) {
          await wait(pause * 2);
          html = await load(source.base + at);
          cards = readCards(html, source.rule, source.base);
        }
      } catch (e) {
        if (n === 1) notes.push(at + ': ' + e.message);
        break;
      }
      const fresh = cards.filter(c => !goods.has(c.path));
      if (n === 1 && !cards.length) notes.push(at + ': нет карточек, «' + plain(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').slice(0, 80) + '», ' + html.length + ' знаков');
      fresh.forEach(c => goods.set(c.path, c));
      if (!fresh.length) break;
    }
  }
  return { goods: [...goods.values()].map(c => [c.name, c.price, c.path]), notes, pages: perShop - left };
}

export function mergeShops(old, now, today) {
  const kept = new Map((old?.shops ?? []).filter(s => Date.parse(today) - Date.parse(s.at) <= KEEP_DAYS * DAY).map(s => [s.id, s]));
  now.forEach(s => {
    if (!s.goods.length) return;
    kept.set(s.id, { id: s.id, base: s.base, at: today, goods: s.goods });
  });
  return { v: 1, shops: SOURCES.flatMap(s => kept.get(s.id) ?? []) };
}

function readOld(file) {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

async function main(file, only) {
  const today = new Date().toISOString().slice(0, 10);
  const now = await Promise.all(SOURCES.filter(s => !only.length || only.includes(s.id)).map(async s => {
    try {
      const got = await collectShop(s);
      console.log(s.id + ': ' + got.goods.length + ' товаров, страниц ' + got.pages + (got.notes.length ? '\n  ' + got.notes.join('\n  ') : ''));
      return { id: s.id, base: s.base, goods: got.goods };
    } catch (e) {
      console.log(s.id + ': не ответил, ' + e.message);
      return { id: s.id, base: s.base, goods: [] };
    }
  }));
  const out = mergeShops(readOld(file), now, today);
  if (!out.shops.length) throw new Error('Ни один магазин не отдал цены');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(out));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] ?? 'prices/shops.json', process.argv.slice(3));
