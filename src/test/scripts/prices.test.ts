import { describe, expect, it } from 'vitest';
import { collectShop, mergeShops } from '../../../scripts/prices.mjs';
import { SOURCES, money, plain, readCards, readRobots } from '../../../scripts/shopcards.mjs';
import { SHOPS } from '../../core/market';

const CARDS: Record<string, string> = {
  '21vek': '<div data-testid="product-1"><a href="/circuit_breakers/a_iek.html"><img alt="Изображение товара Автомат IEK 1P 16А"/></a><span itemProp="price" content="6.13"><span>6</span></span><span>19,77 Ҕ</span></div>',
  wsd: '<a href="/catalog/kabel/a/" class="name"><span class="middle">Кабель ВВГнг(А)-LS 3x2,5</span></a><a class="price">4.56 руб. <span class="measure"> / м</span></a>',
  ankron: '<a class="product-item__name" href="/catalog/provod/1/">Провод ПуГВ-1х2,5 крас (400м)</a><div class="product-item__price-current" id="x"> 7.81 BYN </div><div class="product-item__price-current" > 1325.55 BYN <span class="small-text"> / км. </span></div>',
  mirelectriki: '<div class="product-item-title"> <a target="_self" href="/catalog/vvg/1/" title="x">Кабель ВВГп нг-LS 3*1.5</a></div><span data-entity="price-current">2.75 руб.</span>',
  '220shop': '<a class="b-product-gallery__title" href="/p1-a.html" id="x">Автомат ABB 1P, 6А</a><span class="b-product-gallery__price b-product-gallery__old-price">24,12&nbsp;<span>руб.</span></span><span class="b-product-gallery__price b-product-gallery__current-price">21,71&nbsp;<span class="notranslate">руб.</span></span>',
  oek: '<meta itemprop="name" content="ВВГнг-LS 5х2,5"><link itemprop="url" href="/product/a/"/><meta itemprop="price" content="8.88" />',
  setlight: '<a href="/vvg/a" class="block__catitems__item__link x" title="x"><div class="block__catitems__item__title"> ВВГнг-п 3х2,5 </div><span class="price">3.30</span><span class="price2">3.96</span></a>'
};

describe('shop pages', () => {
  it.each(Object.entries(CARDS))('reads name, price and link from %s', (id, html) => {
    const s = SOURCES.find(x => x.id === id)!;
    const [card, ...rest] = readCards('<style>.a{}</style>' + html, s.rule, s.base);
    expect(rest).toEqual([]);
    expect(card.name).not.toMatch(/[<>&]/);
    expect(card.path).toMatch(/^\//);
    expect(card.price).toBe({ '21vek': 6.13, wsd: 4.56, ankron: 1.33, mirelectriki: 2.75, '220shop': 21.71, oek: 8.88, setlight: 3.96 }[id]);
  });

  it('skips cards without a price and links to other sites', () => {
    const s = SOURCES.find(x => x.id === 'oek')!;
    expect(readCards(CARDS.oek.replace('8.88', '0'), s.rule, s.base)).toEqual([]);
    expect(readCards(CARDS.oek.replace('/product/a/', 'https://evil.example/a'), s.rule, s.base)).toEqual([]);
  });

  it('cleans text and numbers', () => {
    expect(plain('A&nbsp;&laquo;B&raquo; <b>3&#215;2</b>')).toBe('A «B» 3×2');
    expect(money('1 325,55')).toBe(1325.55);
    expect(money('по запросу')).toBe(0);
  });

  it('knows every source in the application', () => {
    SOURCES.forEach(s => expect(s.base.replace(/^https:\/\/(www\.)?/, '')).toBe(SHOPS.find(x => x.id === s.id)?.site));
  });
});

describe('rules for robots', () => {
  it('takes the longest matching rule of the common group only', () => {
    const ok = readRobots('User-agent: Bad\nDisallow: /\n\nUser-agent: *\nDisallow: /search\nDisallow: /*?*PAGEN_1=\nDisallow: *.pdf$\nAllow: /search/help # note');
    expect(ok('/catalog/')).toBe(true);
    expect(ok('/search?q=1')).toBe(false);
    expect(ok('/search/help')).toBe(true);
    expect(ok('/catalog/?PAGEN_1=2')).toBe(false);
    expect(ok('/a.pdf')).toBe(false);
    expect(ok('/a.pdf?x')).toBe(true);
  });
});

describe('collecting', () => {
  const source = { ...SOURCES.find(x => x.id === 'oek')!, paths: ['/a/', '/closed/', '/broken/'] };
  const load = (seen: string[]) => (url: string): Promise<string> => {
    const at = url.replace(source.base, '');
    seen.push(at);
    if (at === '/robots.txt') return Promise.resolve('User-agent: *\nDisallow: /closed/');
    if (at === '/broken/') return Promise.reject(new Error('HTTP 500'));
    return Promise.resolve(CARDS.oek.replace('/product/a/', at.includes('PAGEN_1=2') ? '/product/b/' : '/product/a/'));
  };

  it('walks the pages until nothing new and never opens closed ones', async () => {
    const seen: string[] = [];
    const got = await collectShop(source, { load: load(seen), pause: 0 });
    expect(got.goods.map(g => g[2])).toEqual(['/product/a/', '/product/b/']);
    expect(seen).toEqual(['/robots.txt', '/a/', '/a/?PAGEN_1=2', '/a/?PAGEN_1=3', '/broken/']);
    expect(got.notes).toHaveLength(2);
  });

  it('stops at the page limit', async () => {
    const seen: string[] = [];
    await collectShop(source, { load: load(seen), pause: 0, perShop: 1 });
    expect(seen).toEqual(['/robots.txt', '/a/']);
  });

  it('keeps the previous prices of a silent shop for a week', () => {
    const old = { shops: [{ id: 'oek', base: 'b', at: '2026-12-20', goods: [['A', 1, '/a']] as [string, number, string][] }, { id: 'wsd', base: 'b', at: '2026-12-01', goods: [['B', 1, '/b']] as [string, number, string][] }] };
    const out = mergeShops(old, [{ id: 'oek', base: 'b', goods: [] }, { id: '21vek', base: 'b', goods: [['C', 2, '/c']] }], '2026-12-23');
    expect(out.shops.map(s => [s.id, s.at])).toEqual([['21vek', '2026-12-23'], ['oek', '2026-12-20']]);
  });
});
