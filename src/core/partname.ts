import type { SpecItem } from './types';

export type Kind = 'breaker' | 'rcbo' | 'rcd' | 'spd' | 'relay' | 'contactor' | 'box' | 'cable' | 'sip' | 'utp' | 'coax' | 'board' | 'bus' | 'comb' | 'wire' | 'ferrule' | 'tube' | 'duct' | 'other';

export type LeakType = 'AC' | 'A' | 'F' | 'B';

export interface Attrs {
  kind: Kind;
  poles: string;
  neutral?: boolean;
  curve: string;
  amp: number;
  ma: number;
  icu?: number;
  type?: LeakType;
  sel?: boolean;
  cores: number;
  sect: number;
  modules: number;
  bus: string;
  size?: string;
  color?: string;
  typeA?: boolean;
  arc?: boolean;
  spd12?: boolean;
  spdOther?: boolean;
  brand?: string;
  holes?: number;
  modular?: boolean;
  surface?: boolean;
}

const LOOK: Record<string, string> = { 'а': 'a', 'в': 'b', 'с': 'c', 'е': 'e', 'к': 'k', 'м': 'm', 'н': 'h', 'о': 'o', 'р': 'p', 'т': 't', 'х': 'x' };

export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[×✕]/g, 'x')
    .replace(/\s+/g, ' ')
    .trim();
}

export const fold = (s: string): string => s.replace(/[авсекмнортх]/g, ch => LOOK[ch]);

const num = (s: string): number => Number(s.replace(',', '.'));

const AMPS = [1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125];
const LEAKS = [10, 30, 100, 300, 500];

const WORD = 'a-zа-я0-9';
const CURVE_AMP = new RegExp(`(?<![${WORD}.,])([bcd])\\)?\\s?(\\d{1,3})(?!\\d|[.,]\\d|\\s?[km]a|\\s?-?\\s?[pп])`);
const AMP_CURVE = new RegExp(`(?<![\\d.,])(\\d{1,3})\\s?a[\\s,;]*(\\(?)([bcd])\\)?(?![${WORD}])`);
const BARE_CURVE = /[AАaа][\s,;]*([BCDВС])(?![A-Za-zА-Яа-яЁё0-9])/;
const NAMED_CURVE = new RegExp(`(?:xapakt[a-zа-я.]*|xap-ka|kpиba[a-zа-я]*|tип)\\s*[«"(]?([bcd])(?![${WORD}])`);
const AMP = new RegExp(`(?<![\\d.,/])(\\d{1,3})\\s?a(?![${WORD}])`);
const LEAK = new RegExp(`(\\d{1,3})\\s?ma(?![${WORD}])`);
const AMP_LEAK = /(?<![\d.,/-])(\d{2,3})\s?a?\s?\/\s?(\d{2,3})(?![\d/])/;
const CODE = /-([24])-(\d{2,3})-(\d{2,3})(?!\d)/;
const POLES = new RegExp(`(?<![${WORD}.,])([1-4])(?:\\s?-?x(?=\\s?-?\\s?п))?\\s?-?\\s?(?:p|п(?:oлюc[a-zа-я]*)?)(\\s?\\+\\s?[nh])?(?![${WORD}])`);
const ICU = new RegExp(`(?<![\\d.,])(\\d{1,2}(?:[.,]\\d)?)\\s?ka(?![${WORD}])`);
const LEAK_TYPE = new RegExp(`tип[aы]?\\s*[-:«"(]?\\s*(ac|a|f|b)(?![${WORD}])`);
const SELECTIVE = new RegExp(`ceлektиbh|(?:tип|,)\\s*s(?![${WORD}])`);

const COLORS: [string, RegExp][] = [
  ['жёлто-зелёный', /желт[а-я]*[-/\s]*зел|зелен[а-я]*[-/\s]*желт|ж\/з|з\/ж/],
  ['коричневый', /коричн/],
  ['жёлтый', /желт/],
  ['зелёный', /зелен/],
  ['оранжевый', /оранж/],
  ['синий', /син(?:ий|яя|его)|голуб|(?<![а-я])син(?![а-я])/],
  ['чёрный', /черн/],
  ['белый', /бел(?:ый|ая|ого)|(?<![а-я])бел(?![а-я])/],
  ['красный', /крас(?:н|(?![а-я]))/],
  ['серый', /сер(?:ый|ая|ого)/]
];

const POLE_WORDS: [RegExp, string][] = (['одно', 'двух', 'трех', 'четырех'] as const).map((w, i) => [new RegExp(fold(w) + '[-\\s]?' + fold('полюс')), String(i + 1)]);

const readPoles = (a: Attrs, f: string): void => {
  const m = f.match(POLES);
  if (!m) {
    const word = POLE_WORDS.find(([rx]) => rx.test(f));
    if (word) a.poles = word[1];
    return;
  }
  a.poles = m[1];
  if (m[2]) a.neutral = true;
};

const readAmp = (a: Attrs, f: string): void => {
  const m = f.match(AMP);
  if (m) a.amp = Number(m[1]);
};

const readLeak = (a: Attrs, f: string): void => {
  const m = f.match(LEAK);
  if (m) a.ma = Number(m[1]);
  const pair = f.match(AMP_LEAK) ?? f.match(CODE)?.slice(1);
  if (pair && AMPS.includes(Number(pair[1])) && LEAKS.includes(Number(pair[2]))) {
    a.amp ||= Number(pair[1]);
    a.ma ||= Number(pair[2]);
  }
  const t = f.match(LEAK_TYPE);
  if (t) {
    a.type = t[1].toUpperCase() as LeakType;
    if (a.type === 'A') a.typeA = true;
  }
};

const readCurve = (a: Attrs, raw: string, f: string): void => {
  const lead = f.match(CURVE_AMP);
  const tail = f.match(AMP_CURVE);
  if (lead && AMPS.includes(Number(lead[2]))) {
    a.curve = lead[1].toUpperCase();
    a.amp = Number(lead[2]);
    return;
  }
  if (tail && (tail[2] || BARE_CURVE.test(raw))) {
    a.amp = Number(tail[1]);
    a.curve = tail[3].toUpperCase();
    return;
  }
  readAmp(a, f);
  const named = f.match(NAMED_CURVE)?.[1] ?? raw.match(/(?<![A-Za-zА-Яа-яЁё0-9-])([BCDВС])(?![A-Za-zА-Яа-яЁё0-9])/)?.[1];
  if (named) a.curve = fold(named.toLowerCase()).toUpperCase();
};

const ALUMINIUM = /(?<![а-я])а(?:ввг|вбб|вбш|пв|пуг|сб|ппг)/;

function cableBrand(s: string): string {
  if (/nym/.test(s)) return 'NYM';
  if (!/(?<![а-я])ввг/.test(s)) return /(?<![а-я])(?:кг|пвс|шввп|вбб|вбш|пугнп|ппг|кввг|пунп|сип)/.test(s) ? 'другой' : '';
  if (/frls/.test(s)) return 'ВВГнг-FRLS';
  return /ls/.test(s) ? 'ВВГнг-LS' : 'ВВГ';
}

export function parseAttrs(raw: string): Attrs {
  const s = norm(raw);
  const f = fold(s);
  const a: Attrs = { kind: 'other', poles: '', curve: '', amp: 0, ma: 0, cores: 0, sect: 0, modules: 0, bus: '' };
  const shield = s.match(/щр[вн]\s?-?\s?п?\s?-?\s?(\d{1,3})(?!\d)/);
  if (!/слаботоч/.test(s) && (shield || (/щит|бокс|корпус/.test(s) && /модул|\d\s?мод(?![а-я])/.test(s)))) {
    a.kind = 'board';
    const m = s.match(/(\d{1,3})\s*-?\s*мод/) ?? shield;
    if (m) a.modules = Number(m[1]);
    return a;
  }
  if (/гребен|шина соединит/.test(s)) {
    a.kind = 'comb';
    readPoles(a, f);
    readAmp(a, f);
    return a;
  }
  if (ALUMINIUM.test(s)) return a;
  if (/ншви|наконечник|гильза/.test(s)) {
    if (/ншви\s?\(?2\)|двойн/.test(s)) return a;
    a.kind = 'ferrule';
    const m = s.match(/(\d{1,2}(?:[.,]\d+)?)\s*мм/) ?? s.match(/ншви\s*(\d{1,2}(?:[.,]\d+)?)/);
    if (m) a.sect = num(m[1]);
    return a;
  }
  if (/(?<![а-я])сип(?![а-я])/.test(s)) {
    const m = f.match(/(\d)\s*x\s*(\d{1,3})/);
    if (!m || /зажим|ответвит|кронштейн/.test(s)) return a;
    a.kind = 'sip';
    a.cores = Number(m[1]);
    a.sect = Number(m[2]);
    return a;
  }
  if (/(?<![a-z])[uf]\/?u?tp(?![a-z])|витая пара/.test(s) && !/коннектор|розетк|патч/.test(s)) {
    a.kind = 'utp';
    return a;
  }
  if (/rg-?\s?6(?!\d)/.test(s) && !/коннектор|разъем|разветв/.test(s)) {
    a.kind = 'coax';
    return a;
  }
  if (/пугв|пв-?\s?3|провод/.test(s) && !/(?<![а-я])ввг|nym|пвс|шввп|проводк|проводов|проводник|изолятор|(?<![а-я])пув(?![а-я])|пв-?\s?1(?!\d)/.test(s)) {
    a.kind = 'wire';
    const m = s.match(/(\d{1,2}(?:[.,]\d+)?)\s*(?:кв\.?\s?)?мм/) ?? f.match(/(?<!\d)1\s*x\s*(\d{1,2}(?:[.,]\d+)?)/) ?? s.match(/(?:пугв|пв-?\s?3)[а-я()-]*\s+(\d{1,2}(?:[.,]\d+)?)(?![\dxх])/);
    if (m) a.sect = num(m[1]);
    const c = COLORS.find(([, re]) => re.test(s));
    if (c) a.color = c[0];
    return a;
  }
  if (/гофр|труба для кабеля/.test(s)) {
    a.kind = 'tube';
    const m = s.match(/(\d{2})\s*мм/) ?? s.match(/(?:ø|(?<![a-zа-я])[dд]\s?=?)\s?(\d{2})(?!\d)/);
    if (m) a.size = m[1];
    return a;
  }
  if (/короб|кабель-канал/.test(s) && !/коробк/.test(s)) {
    a.kind = 'duct';
    const m = f.match(/(\d{2,3})\s*x\s*(\d{2})/);
    if (m) a.size = m[1] + 'x' + m[2];
    return a;
  }
  if (/(?<![а-я])шин[аы](?![а-я])/.test(s) && !/изолятор (?:угл|для)|держател|заглушк|перемычк|дифференциал/.test(s) && /нулев|заземл|(?<![a-z])(?:n|pen?)(?![a-z])/.test(s)) {
    a.kind = 'bus';
    a.bus = /главн|гзш/.test(s) ? 'main' : /(?<![a-z])pen(?![a-z])/.test(s) ? 'pen' : /заземл|(?<![a-z])pe(?![a-z])/.test(s) ? 'pe' : 'n';
    const m = f.match(/\d\s?x\s?\d{1,2}\s?-\s?(\d{1,2})(?!\d)/) ?? s.match(/(\d{1,2})\s?(?:отв|групп|гр(?![а-я]))/);
    if (m) a.holes = Number(m[1]);
    return a;
  }
  if (/ввг|nym|кабел/.test(s)) {
    const m = f.match(/(?<![\d.,])(\d)\s*[x*]\s*(\d{1,2}(?:[.,]\d+)?)(?!\d)/);
    if (m) {
      a.kind = 'cable';
      const br = cableBrand(s);
      if (br) a.brand = br;
      a.cores = Number(m[1]);
      a.sect = num(m[2]);
      return a;
    }
  }
  if (/контактор/.test(s) && !/реле.*контактор/.test(s)) {
    if (/(?<!\d)(?:12|24|36|48|110)\s?[bv](?![a-zа-я])/.test(f) || /\d\s?[hn][зc]/.test(f)) return a;
    a.kind = 'contactor';
    if (/модул/.test(s)) a.modular = true;
    readPoles(a, f);
    const no = f.match(/(?<!\d)([1-4])\s?[hn]o/);
    if (!a.poles && no) a.poles = no[1];
    readAmp(a, f);
    return a;
  }
  if (/коробк[аи]\s(?:распред|распаеч|ответвит)|распаечн/.test(s)) {
    a.kind = 'box';
    if (/(?<![а-я])о\/?п(?![а-я])|открыт|наружн|накладн/.test(s)) a.surface = true;
    return a;
  }
  if (/узип|ограничител[ья] (?:перенапряж|импульсн)|опс-?1|(?<![а-я])оин-?\d|(?<![a-z])spd(?![a-z])/.test(s)) {
    a.kind = 'spd';
    readPoles(a, f);
    if (/(?:тип|класс|type)\s*(?:1|i)\s*\+\s*(?:2|ii)|[tт]\s?1\s*\+\s*[tт]\s?2|(?:класс|тип)\s*b\s*\+\s*c/.test(s)) a.spd12 = true;
    else if (/(?:тип|класс)\s*(?:3|iii|d)(?![a-z0-9])|опс-?1-?\s?[bdв](?![a-zа-я])/.test(s)) a.spdOther = true;
    return a;
  }
  if (/реле.*напряжен|(?<![а-я])рн-?\d|(?<![а-я])узм(?![а-я])/.test(s)) {
    a.kind = 'relay';
    readAmp(a, f);
    return a;
  }
  const vd = /(?<![а-яa-z])вд-?\s?\d/.test(s);
  const both = /дифавтомат|дифференциальн.*автомат|автоматическ.*дифференциальн|авдт|(?<![а-я])ад-?\s?\d|rcbo/.test(s);
  const leak = /(?<![а-я])узо(?![а-я])|устройств[оа] защитного отключения|выключател[ья] дифференциальн|дифференциальн[а-я]* выключател|(?<![а-я])вдт|(?<![a-z])rccb/.test(s);
  if (vd || (leak && !both)) {
    a.kind = 'rcd';
    readPoles(a, f);
    readAmp(a, f);
    readLeak(a, f);
    if (SELECTIVE.test(f)) a.sel = true;
    return a;
  }
  if (both || /автомат|(?<![а-я])ва(?![а-я])|(?<![a-z])mcb(?![a-z])/.test(s)) {
    a.kind = both ? 'rcbo' : 'breaker';
    readPoles(a, f);
    readCurve(a, raw, f);
    if (both) readLeak(a, f);
    const icu = f.match(ICU);
    if (icu) a.icu = num(icu[1]);
    const model = both && !a.poles ? s.match(/авдт-?\s?(32|34)(?!\d)/) : null;
    if (model) {
      a.poles = model[1] === '32' ? '1' : '3';
      a.neutral = true;
    }
    if (/уздп|дугов|(?<![a-z])afdd/.test(s)) a.arc = true;
  }
  return a;
}

const TYPES: LeakType[] = ['AC', 'A', 'F', 'B'];

const typeFits = (want: Attrs, got: Attrs): boolean =>
  !want.type || want.type === 'AC' || (!!got.type && TYPES.indexOf(got.type) >= TYPES.indexOf(want.type));

const four = (a: Attrs): boolean => a.poles === '4' || (a.poles === '3' && !!a.neutral);

const polesFit = (want: Attrs, got: Attrs): boolean =>
  !want.poles || !got.poles || (want.poles === got.poles && !!want.neutral === !!got.neutral);

export function matches(want: Attrs, got: Attrs): boolean {
  if (want.kind === 'other' || want.kind !== got.kind) return false;
  switch (want.kind) {
    case 'cable': return want.cores === got.cores && want.sect === got.sect && (!want.brand || !got.brand || want.brand === got.brand);
    case 'sip': return want.cores === got.cores && want.sect === got.sect;
    case 'board': return got.modules >= want.modules && got.modules > 0;
    case 'bus': return want.bus === got.bus && (!want.holes || !got.holes || got.holes >= want.holes);
    case 'comb': return (!want.poles || !got.poles || want.poles === got.poles) && (!want.amp || !got.amp || got.amp >= want.amp);
    case 'wire': return !!got.sect && want.sect === got.sect && (!want.color || !got.color || want.color === got.color);
    case 'ferrule': return !!got.sect && want.sect === got.sect;
    case 'tube':
    case 'duct': return !!got.size && want.size === got.size;
    case 'spd': return !got.spdOther && (!want.spd12 || !!got.spd12) && polesFit(want, got);
    case 'box': return !!want.surface === !!got.surface;
    case 'utp':
    case 'coax': return true;
    case 'relay': return !want.amp || got.amp >= want.amp;
    case 'contactor': return (!want.modular || !!got.modular) && got.amp >= want.amp && got.amp > 0 && (!want.poles || !got.poles || want.poles === got.poles);
    case 'rcd': return got.amp === want.amp && polesFit(want, got) && (!want.ma || !got.ma || want.ma === got.ma) && typeFits(want, got) && !!want.sel === !!got.sel;
  }
  if (!got.amp || want.amp !== got.amp) return false;
  if (!!want.arc !== !!got.arc) return false;
  if (want.curve && got.curve && want.curve !== got.curve) return false;
  if (!polesFit(want, got) && !(want.kind === 'rcbo' && four(want) && four(got))) return false;
  if (want.icu && (got.icu ?? 0) < want.icu) return false;
  return want.kind !== 'rcbo' || ((!want.ma || !got.ma || want.ma === got.ma) && typeFits(want, got));
}

export function isSure(want: Attrs, got: Attrs): boolean {
  if (want.poles && !got.poles) return false;
  switch (want.kind) {
    case 'cable': return !want.brand || !!got.brand;
    case 'bus': return !want.holes || !!got.holes;
    case 'rcd': return !want.ma || !!got.ma;
    case 'breaker': return !want.curve || !!got.curve;
    case 'rcbo': return (!want.curve || !!got.curve) && (!want.ma || !!got.ma);
    default: return true;
  }
}

const BRAND_WORDS: [string, string][] = [
  ['IEK', 'iek|иэк'],
  ['EKF', 'ekf|екф'],
  ['Chint', 'chint|чинт'],
  ['ABB', 'abb|абб'],
  ['Schneider Electric', 'schneider|шнейдер|systeme electric'],
  ['DEKraft', 'dekraft|декрафт'],
  ['КЭАЗ', 'кэаз|keaz'],
  ['Legrand', 'legrand|легранд'],
  ['Hager', 'hager|хагер'],
  ['TDM Electric', 'tdm|тдм']
];

export const BRANDS: string[] = BRAND_WORDS.map(([name]) => name);

const BRAND_RE = new Map(BRAND_WORDS.map(([name, words]) => [name, new RegExp(`(?<![a-zа-я0-9])(?:${words})(?![a-zа-я0-9])`)]));

export function fromBrand(name: string, brand: string): boolean {
  const s = norm(name);
  const known = [...BRAND_RE].find(([k, re]) => k === brand || re.test(norm(brand)));
  return known ? known[1].test(s) : fold(s).includes(fold(norm(brand)));
}

const BRANDED: ReadonlySet<Kind> = new Set<Kind>(['breaker', 'rcbo', 'rcd', 'spd', 'contactor', 'board', 'comb']);

export const takesBrand = (kind: Kind): boolean => BRANDED.has(kind);

export function setBrand(item: Pick<SpecItem, 'name'>): string {
  const m = item.name.match(/^(?:Автомат|Дифавтомат|УЗО|УЗДП) .*, ([^,]+)$/);
  return m && !/^(?:S|[\d,]+ кА|\d кА)$/.test(m[1]) ? m[1].trim() : '';
}

export function packOf(name: string, unit: string): number {
  const s = norm(name);
  const m = unit === 'м'
    ? s.match(/(?:бухт[аеы]?|\()\s*(\d{1,3})\s?м(?![а-я0-9²2])/) ?? s.match(/(?<![\d.,xх])(\d{2,3})\s?м\s?(?:бухт|\)|\/)/)
    : s.match(/(?<![\d.,])(\d{2,4})\s?шт/);
  return m && Number(m[1]) > 1 ? Number(m[1]) : 1;
}
