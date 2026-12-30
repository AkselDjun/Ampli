const FORMS: readonly string[] = [
  'розетка розетки розетку розеток выключатель выключателя выключатели выключателей светильник светильника светильники светильников люстра люстру',
  'автомат автомата автоматы автоматов дифавтомат дифавтомата дифавтоматы узо вводной вводный вводные вводного щиток щитка щит реле напряжения узип',
  'ампер ампера миллиампер киловатт киловатта ватт метр метра метров квадрат квадрата характеристика половиной',
  'духовка духовку духовой шкаф варочная варочную панель плита плиту водонагреватель водонагревателя бойлер кондиционер кондиционера холодильник вытяжка вытяжку',
  'стиральная стиральной стиральную машина машины машину посудомойка посудомойку посудомоечная посудомоечной посудомоечную сушилка сушилку микроволновка чайник',
  'линия линию линии кабель кабеля провод провода алюминий алюминия алюминиевый медь медный медная заземление заземления скрутка',
  'добавить поставить заменить замена перенести снять демонтировать убрать оставить проложить подключить старая старую старые старый новая новую новые новый отдельная отдельной отдельную',
  'кухня кухне кухню ванная ванной ванную коридор коридоре спальня спальне спальню зал зале прихожая прихожей детская детской туалет туалете балкон балконе',
  'искрит греется выбивает неизвестно остальное',
  'один одну два две три четыре пять шесть семь восемь девять десять двенадцать пятнадцать шестнадцать восемнадцать двадцать тридцать сорок пятьдесят шестьдесят сто триста'
];

export const VOICE_WORDS: readonly string[] = FORMS.flatMap(x => x.split(' '));
export const VOICE_HINTS: readonly string[] = [...VOICE_WORDS, 'с половиной', 'не трогать'];

const KNOWN = new Set([...VOICE_WORDS, 'водный', 'водной', 'водные', 'водная']);
const LONG = 6;
const DONE = /(?:[иыаяе]л[аои]?|ен[аоы]?)$/;
const HEARD: readonly [RegExp, string][] = [
  [/(?<![а-я])(?:водн(?:ый|ой|ые|ая)|вот на) автомат/g, 'вводной автомат'],
  [/(?<![а-я])водн(?:ый|ой|ые)(?=(?: [а-я]+){1,3} ампер)/g, 'вводной'],
  [/(?<![а-я])киловат(?!т)/g, 'киловатт'],
  [/(?<![а-я])вода нагрев[а-я]+/g, 'водонагреватель'],
  [/(?<![а-я])уз[аы](?![а-я])/g, 'узо']
];

function apart(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const was = row;
    row = [i];
    for (let j = 1; j <= b.length; j++) row.push(Math.min(was[j] + 1, row[j - 1] + 1, was[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
  }
  return row[b.length];
}

const sameStem = (a: string, b: string): boolean => {
  const stem = Math.max(a.length, b.length) - 2;
  return a.slice(0, stem) === b.slice(0, stem);
};

function near(word: string): string | null {
  if (word.length < LONG) return null;
  const max = Math.round(word.length * 0.22);
  let best: string | null = null;
  let least = max + 1;
  for (const w of VOICE_WORDS) {
    if (w.length < LONG) continue;
    if (sameStem(word, w)) return null;
    const d = apart(word, w, max);
    if (d < least) {
      least = d;
      best = w;
    }
  }
  return best;
}

export function mend(text: string): string {
  const out: string[] = [];
  const t = HEARD.reduce((s, [rx, to]) => s.replace(rx, to), text).split(' ').filter(Boolean);
  for (let i = 0; i < t.length; i++) {
    const end = /,$/.test(t[i]) ? ',' : '';
    const w = end ? t[i].slice(0, -1) : t[i];
    const joined = !end && t[i + 1] && !KNOWN.has(w) ? near(w + t[i + 1].replace(/,$/, '')) : null;
    if (joined && !KNOWN.has(t[i + 1].replace(/,$/, ''))) {
      out.push(joined + (t[i + 1].endsWith(',') ? ',' : ''));
      i += 1;
      continue;
    }
    out.push((KNOWN.has(w) ? w : (DONE.test(w) ? null : near(w)) ?? w) + end);
  }
  return out.join(' ');
}
