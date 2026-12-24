export type RoomKind =
  | 'kl' | 'kitchen' | 'dining' | 'living' | 'bedroom' | 'child' | 'study' | 'room'
  | 'bath' | 'toilet' | 'wc' | 'laundry' | 'hall' | 'stairs' | 'wardrobe' | 'storage'
  | 'balcony' | 'terrace' | 'boiler' | 'garage' | 'workshop' | 'gym' | 'sauna' | 'pool' | 'other';

export const KITCHEN_LIVING = 'Кухня-гостиная';

const NO = '(?<![а-я])';
const END = '(?![а-я])';
const JOIN = '[ \\t]*[-–—/][ \\t\\n]*';

export const KIND_RULES: readonly [RoomKind, string, string][] = [
  ['kl', KITCHEN_LIVING, `кухн[а-я]*(?:${JOIN}|[ \\t]+)(?:гостин|столов)[а-я]*`],
  ['toilet', 'Санузел', `совмещ[а-я]*\\s+(?:санузел|санузл[а-я]*|с[ \\t]*[/.]?[ \\t]*у)${END}`],
  ['stairs', 'Лестница', `${NO}лестн[а-я]*(?:\\s+(?:клетк|марш)[а-я]*)?`],
  ['wardrobe', 'Гардеробная', `${NO}гард(?:ероб[а-я]*|\\.|${END})(?:\\s+комнат[а-я]*)?`],
  ['bath', 'Ванная', `${NO}(?:ванн[а-я]*|душев[а-я]*|душ${END})(?:\\s+комнат[а-я]*)?`],
  ['child', 'Детская', `${NO}детск[а-я]*(?:\\s+комнат[а-я]*)?`],
  ['bedroom', 'Спальня', `${NO}спал(?:ьн[а-я]*|\\.|${END})(?:\\s+комнат[а-я]*)?`],
  ['living', 'Гостиная', `${NO}(?:гостин[а-я]*|гост\\.|зал${END})(?:\\s+комнат[а-я]*)?`],
  ['study', 'Кабинет', `${NO}кабинет[а-я]*`],
  ['dining', 'Столовая', `${NO}столов[а-я]*`],
  ['kitchen', 'Кухня', `${NO}(?:кухн[а-я]*|кух(?:\\.|${END}))`],
  ['wc', 'Туалет', `${NO}(?:туалет|уборн)[а-я]*`],
  ['toilet', 'Санузел', `${NO}(?:сан[а-я]*[.]?[ \\t]*уз(?:ел${END}|л[а-я]*|\\.)|с[ \\t]*[/.]?[ \\t]*у${END})`],
  ['laundry', 'Постирочная', `${NO}(?:постироч|прачеч)[а-я]*`],
  ['boiler', 'Котельная', `${NO}(?:котельн|топочн|бойлерн|теплогенераторн)[а-я]*`],
  ['garage', 'Гараж', `${NO}гараж[а-я]*`],
  ['workshop', 'Мастерская', `${NO}мастерск[а-я]*`],
  ['gym', 'Спортзал', `${NO}(?:спортзал|спортивн[а-я]*\\s+зал|тренаж[а-я]*)[а-я]*`],
  ['sauna', 'Сауна', `${NO}(?:сауна|сауны|сауне|парилк[а-я]*|парная|баня)${END}`],
  ['pool', 'Бассейн', `${NO}бассейн[а-я]*`],
  ['storage', 'Кладовая', `${NO}(?:кладов[а-я]*|клад\\.|подсобн[а-я]*|хозблок|хоз[а-я]*\\.?\\s+помещ[а-я]*)`],
  ['terrace', 'Терраса', `${NO}(?:террас|крыльц)[а-я]*`],
  ['balcony', 'Балкон', `${NO}(?:балкон|лодж|веранд)[а-я]*`],
  ['hall', 'Коридор', `${NO}(?:коридор[а-я]*|корид?(?:\\.|${END})|прихож[а-я]*|прих(?:\\.|${END})|холл[а-я]*|тамбур[а-я]*)`],
  ['room', 'Комната', `${NO}(?:жил[а-я]*(?:\\s+комнат[а-я]*)?|комнат[а-я]*)`]
];

const TITLE = new Map(KIND_RULES.map(([k, t]) => [k, t]));

export const kindTitle = (k: RoomKind): string => TITLE.get(k) ?? 'Помещение';

const SAID: readonly [RegExp, string][] = [
  [/^прих/, 'Прихожая'], [/^холл/, 'Холл'], [/^тамбур/, 'Тамбур'], [/^лодж/, 'Лоджия'], [/^веранд/, 'Веранда'], [/^душ/, 'Душевая'], [/^зал(?![а-я])/, 'Зал']
];

export const saidTitle = (said: string, k: RoomKind): string => SAID.find(([rx]) => rx.test(said))?.[1] ?? kindTitle(k);

export const plainText = (s: string): string => s.toLowerCase().replace(/ё/g, 'е');

const TESTS = KIND_RULES.map(([k, , rx]): [RoomKind, RegExp] => [k, new RegExp(rx)]);

export function kindOf(name: string): RoomKind {
  const t = plainText(name);
  return TESTS.find(([, rx]) => rx.test(t))?.[0] ?? 'other';
}

export const ROOM_CHOICES: readonly string[] = (['bedroom', 'living', 'child', 'kitchen', 'bath', 'toilet', 'wardrobe', 'balcony', 'hall', 'wc', 'kl', 'storage', 'laundry', 'study', 'dining', 'room', 'stairs', 'boiler', 'garage', 'terrace', 'workshop', 'gym', 'sauna', 'pool'] as RoomKind[]).map(kindTitle);

const LIVING: readonly RoomKind[] = ['kl', 'living', 'bedroom', 'child', 'study', 'room'];

export const isLivingKind = (k: RoomKind): boolean => LIVING.includes(k);

export function numberNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map(raw => {
    const base = raw.trim() || 'Помещение';
    let name = base;
    for (let k = 2; used.has(name.toLowerCase()); k++) name = base.replace(/\s+\d+$/, '') + ' ' + k;
    used.add(name.toLowerCase());
    return name;
  });
}
