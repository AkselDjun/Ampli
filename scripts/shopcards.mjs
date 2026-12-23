const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', times: '×', laquo: '«', raquo: '»', sup2: '²', deg: '°', ndash: '–', mdash: '—' };

export function plain(s) {
  return s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+\d?);/gi, (all, n) => ENTITIES[n.toLowerCase()] ?? all)
    .replace(/\s+/g, ' ')
    .trim();
}

export function money(s) {
  const n = Number(plain(s).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n < 100000 ? Math.round(n * 100) / 100 : 0;
}

const NAME_MAX = 160;
const PER = { 'км': 1000 };

export function readCards(html, rule, base) {
  const text = html.replace(/<(style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const found = new Map();
  text.split(rule.card).forEach(part => {
    const name = plain(part.match(rule.name)?.[1] ?? '').slice(0, NAME_MAX);
    const per = PER[part.match(rule.per ?? /$^/)?.[1] ?? ''] ?? 1;
    const price = Math.round((money(part.match(rule.price)?.[1] ?? '') / per) * 100) / 100;
    const link = plain(part.match(rule.url)?.[1] ?? '');
    if (!name || !price || !link) return;
    const url = new URL(link, base);
    if (url.origin !== new URL(base).origin) return;
    found.set(url.pathname + url.search, { name, price, path: url.pathname + url.search });
  });
  return [...found.values()];
}

function pattern(path) {
  const end = path.endsWith('$');
  const body = (end ? path.slice(0, -1) : path).split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + body + (end ? '$' : ''));
}

export function readRobots(text) {
  const rules = [];
  let agents = [];
  let open = false;
  text.split(/\r?\n/).forEach(raw => {
    const m = raw.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) return;
    const key = m[1].toLowerCase();
    if (key === 'user-agent') {
      if (!open) agents = [];
      agents.push(m[2]);
      open = true;
      return;
    }
    open = false;
    if (!agents.includes('*') || !m[2] || (key !== 'allow' && key !== 'disallow')) return;
    rules.push({ allow: key === 'allow', size: m[2].length, re: pattern(m[2]) });
  });
  return path => {
    const hit = rules.filter(r => r.re.test(path)).sort((a, b) => b.size - a.size || Number(b.allow) - Number(a.allow))[0];
    return hit ? hit.allow : true;
  };
}

const bitrix = (path, n) => path + (n > 1 ? '?PAGEN_1=' + n : '');
const query = (path, n) => path + (n > 1 ? '?page=' + n : '');
const folder = (path, n) => path + (n > 1 ? 'page:' + n + '/' : '');
const deal = (path, n) => path + (n > 1 ? '/page_' + n : '');

export const SOURCES = [
  {
    id: '21vek',
    base: 'https://www.21vek.by',
    page: folder,
    paths: ['/circuit_breakers/', '/power_cables/', '/cable_lugs_sleeves/', '/contactors/', '/relays/', '/enclosures/', '/circuit_protection/'],
    rule: {
      card: /data-testid="product-\d+"/,
      name: /alt="Изображение товара ([^"]+)"/,
      price: /itemProp="price" content="([\d.]+)"/,
      url: /href="([^"]+\.html)"/
    }
  },
  {
    id: 'wsd',
    base: 'https://wsd.by',
    page: query,
    paths: [
      ...['avtomaticheskie-vyklyuchateli', 'differentsialnye-avtomaticheskie-vyklyuchateli', 'uzo', 'uzip', 'kontaktory', 'rele'].map(x => '/catalog/avtomaty-dify-uzo-oborudovanie-dlya-ustanovki-na-din-reyku/' + x + '/'),
      '/catalog/kabel-provod-shnur/vvg-kabel-vvg-p/vvgng-a-ls-vvg-png-a-ls/',
      '/catalog/kabel-provod-shnur/pugv-pv-3-provod-ustanovochnyy-mednyy-mnogoprovolochnyy/',
      '/catalog/kabel-provod-shnur/utp-ftp-kabel-vitaya-para/',
      '/catalog/kabel-provod-shnur/kabel-rg-6u/',
      '/catalog/korpusa-metallicheskie-plastikovye/boksy-shchity-raspredelitelnye-pvkh/'
    ],
    rule: {
      card: /(?=<a[^>]*class="name")/,
      name: /class="middle"[^>]*>([\s\S]*?)<\/span>/,
      price: /class="price"[^>]*>\s*([\d\s.,]+?)\s*руб/,
      url: /href="([^"]+)"/
    }
  },
  {
    id: 'ankron',
    base: 'https://ankron.by',
    page: bitrix,
    paths: [
      ...['avtomaticheskie-vyklyuchateli', 'differentsialnye-avtomaticheskie-vyklyuchateli', 'ustroystvo-zashchitnogo-otklyucheniya-uzo', 'ogranichiteli-perenapryazheniy-uzip', 'kontaktory-modulnye'].map(x => '/catalog/modulnoe-oborudovanie/' + x + '/'),
      '/catalog/kabel-provod/provod-pugv/',
      '/catalog/izdeliya-elektromontazhnye/nakonechniki-i-gilzy/',
      '/catalog/sistemy-dlya-prokladki-kabelya/kabel-kanal-pvkh-i-aksessuary/',
      '/catalog/aksessuary-k-korpusam/shiny-latunnye-n-pe-pen/',
      '/catalog/aksessuary-k-korpusam/shiny-soedinitelnye-pin-i-fork/'
    ],
    rule: {
      card: /(?=<a class="product-item__name")/,
      name: /product-item__name"[^>]*>([\s\S]*?)<\/a>/,
      price: /product-item__price-current"\s*>\s*([\d\s.,]+?)\s*BYN\s*<span/,
      per: /BYN\s*<span[^>]*>\s*\/\s*([а-я]+)/,
      url: /href="([^"]+)"/
    }
  },
  {
    id: 'mirelectriki',
    base: 'https://mirelectriki.by',
    page: bitrix,
    paths: ['vvgngls', 'vvgng', 'truby_gofrirovannye_iz_pvkh_elektrotekhnicheskie', 'nakonechniki_nshvi', 'avtomaticheskie_vyklyuchateli_uzo_dif', 'avtomaticheskie_vyklyuchateli_pl_4_eaton', 'avtomaticheskie_vyklyuchateli_hager', 'uzo-serii-nl1-63-6ka-chint', 'differentsialnye-avtomaty-serii-nb1l-tip-a-chint', 'uzo-gyl9-tip-as', 'avtomaticheskie-vyklyuchateli-gym9-tip-s-6ka', 'shchitki-vstraiv-eco-box-elektro-plast', 'shchitki-viko-skrytoy-ustanovki'].map(x => '/catalog/' + x + '/'),
    rule: {
      card: /(?=<div class="product-item-title">)/,
      name: /product-item-title">\s*<a[^>]*>([\s\S]*?)<\/a>/,
      price: /data-entity="price-current">\s*(?:от\s*)?([\d\s.,]+?)\s*руб/,
      url: /href="([^"]+)"/
    }
  },
  {
    id: '220shop',
    base: 'https://220shop.by',
    page: deal,
    paths: ['g9133658-avtomaticheskie-vyklyuchateli-differentsialnye', 'g9133659-avtomaticheskie-vyklyuchateli-differentsialnye', 'g9133660-avtomaticheskie-vyklyuchateli-differentsialnye', 'g9133661-avtomaticheskie-vyklyuchateli-differentsialnye', 'g9133663-avtomaticheskie-vyklyuchateli-uzo', 'g9662575-avtomaticheskie-vyklyuchateli-differentsialnye', 'g9911241-avtomaticheskie-vyklyuchateli-differentsialnye', 'g10383406-avtomaticheskie-vyklyuchateli-uzo', 'g9129297-kabeli-vvg-vvgng', 'g9697741-provod-ustanovochnyj-mednyj', 'g9590818-kabeli-utp-ftp', 'g9129221-relejnaya-zaschita-avtomatika', 'g9129231-raspredelitelnye-schity', 'g10982725-kabelenesuschie-sistemy', 'g11356912-nakonechniki-nshvi-nabory'].map(x => '/' + x),
    rule: {
      card: /(?=<a class="b-product-gallery__title")/,
      name: /b-product-gallery__title"[^>]*>([\s\S]*?)<\/a>/,
      price: /b-product-gallery__current-price">\s*([\d.,\s]+?)(?:&nbsp;|\s)*<span/,
      url: /href="([^"]+)"/
    }
  },
  {
    id: 'ekk',
    base: 'https://www.ekk.by',
    page: query,
    paths: ['/kabel-silovoy/vvg/vvgng-a-ls', '/kabel-silovoy/vvg/vvgng-a-ls-p', '/kabel-silovoy/vvg/vvgng-frls', '/kabel-silovoy/nym-j', '/provod/pv-3', '/avtomaticheskye-vyklyuchateli', '/boksy-elektricheskye', '/kabel-svyazi/vitaya-para/cat-5e', '/kabel-svyazi/koaksialnyy-kabel'],
    rule: {
      card: /(?=<li[^>]*class="[^"]*teaser-catitem)/,
      name: /class="teaser-catitem-title"[^>]*>([\s\S]*?)<\/a>/,
      price: /itemprop="price" content="([\d.]+)"/,
      url: /href="([^"]+)"[^>]*class="teaser-catitem-title"|class="teaser-catitem-title"[^>]*href="([^"]+)"/
    }
  },
  {
    id: 'oek',
    base: 'https://oek.by',
    page: bitrix,
    paths: ['kabel-provod-shnur/vvg/vvgng-a-ls', 'kabel-provod-shnur/vvg/vvgng-a-ls-p', 'kabel-provod-shnur/vvg/vvgng-a-frls', 'kabel-provod-shnur/nym', 'kabel-provod-shnur/provoda/pugv-pv-3', 'lan-kabel-vitaya-para/utp'].map(x => '/product/' + x + '/'),
    rule: {
      card: /(?=<meta itemprop="name" content=)/,
      name: /itemprop="name" content="([^"]+)"/,
      price: /itemprop="price" content="([\d.]+)"/,
      url: /itemprop="url" href="([^"]+)"/
    }
  },
  {
    id: 'setlight',
    base: 'https://set-light.by',
    page: query,
    paths: ['/vvg/vvg-3x1_5', '/vvg/vvg-3x2_5', '/vvg/vvgng-ls', '/vvg/vvgng-frls', '/pugv'],
    rule: {
      card: /(?=<a href="[^"]*" class="block__catitems__item__link)/,
      name: /block__catitems__item__title">([\s\S]*?)<\/div>/,
      price: /class="price2">\s*([\d\s.,]+?)\s*</,
      url: /href="([^"]+)"/
    }
  }
];
