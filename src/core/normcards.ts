import { groupNo } from './format';
import type { Calc, Row } from './types';
import { HEAT_RX } from './norms';
import { isWetRoom } from './wet';

export type NormDocId = 'sn' | 'sn2' | 'tkp';

export interface NormDoc {
  name: string;
  edition: string;
  url: string;
  site: string;
}

export interface NormCard {
  id: string;
  q: string;
  a: string;
  note?: string;
  doc: NormDocId;
  clause: string;
  checked: string | null;
  keys: string;
  hit?: (x: Row) => boolean;
}

export const NORM_DOCS: Record<NormDocId, NormDoc> = {
  sn: { name: 'СН 4.04.01-2019', edition: 'издание 2020 года, без изменений № 1 и № 2', url: 'https://stroystandart.info/uploads/pdf/sn-4.04.01-2019-stroystandart.info.pdf', site: 'stroystandart.info' },
  sn2: { name: 'СН 4.04.01-2019', edition: 'с изменением № 2, действует с 07.12.2026', url: 'https://pravo.by/document/?guid=3961&p0=W22645319p', site: 'pravo.by' },
  tkp: { name: 'ТКП 339-2022', edition: 'копия без отметки об изменении № 1', url: 'https://tmr-power.com/images/pdf/tkp_339-2022_tmr-power.com.pdf', site: 'tmr-power.com' }
};

const AT = '22.12.2026';
const text = (x: Row): string => [x.l.name, ...x.l.apps.map(a => a.name)].join(' ');
const wet = (x: Row): boolean => !!x.l.wet || isWetRoom(x.l.zone);

export const NORM_CARDS: NormCard[] = [
  { id: 'bath-socket', q: 'Можно ли ставить розетку в ванной?', a: 'Можно только в зоне 3 по ГОСТ 30331.11 и только через разделительный трансформатор или УЗО на ток до 30 мА.', doc: 'sn', clause: 'п. 11.26', checked: AT, keys: 'розетка ванная душевая санузел мокрое помещение зона узо 30 мА стиральная', hit: x => x.l.type !== 'light' && wet(x) },
  { id: 'bath-wiring', q: 'Какая проводка нужна в ванной и туалете?', a: 'Скрытая. В ванных и душевых нельзя открыто прокладывать металлические трубы, металлорукав и кабель в металлической оболочке без неметаллического покрытия.', doc: 'sn', clause: 'п. 11.13', checked: AT, keys: 'проводка кабель ванная душевая туалет санузел скрытая открытая металлорукав гофра', hit: wet },
  { id: 'stove-line', q: 'Нужна ли электроплите отдельная линия?', a: 'Да. В кухне квартиры со стационарной электроплитой нужна отдельная групповая линия, розетка на ток не менее 32 А и аппарат защиты не менее 32 А.', note: 'Ampli подбирает автомат по току приборов и этот минимум сам не ставит. Номинал можно задать в карточке группы, в разделе «Аппарат».', doc: 'sn', clause: 'п. 11.19', checked: AT, keys: 'плита электроплита варочная панель кухня отдельная группа линия автомат 32 А розетка', hit: x => /электроплит|варочн/i.test(text(x)) },
  { id: 'kitchen-socket', q: 'Где нельзя ставить розетки на кухне?', a: 'Под мойкой, над мойкой и в кухонных шкафах. До газовых труб и счётчиков от розеток и выключателей должно быть не менее 0,5 м. Расстояние от розетки до корпуса плиты не нормируется.', doc: 'sn', clause: 'п. 11.20', checked: AT, keys: 'розетка выключатель кухня мойка раковина шкаф газ газовая труба счетчик расстояние высота плита' },
  { id: 'shutters', q: 'Нужны ли розетки со шторками?', a: 'Да. В квартирах и детских помещениях розетки должны иметь защитное устройство, которое закрывает гнёзда, когда вилка вынута.', doc: 'sn', clause: 'п. 11.21', checked: AT, keys: 'розетка шторки защита дети детская гнезда квартира' },
  { id: 'shared-wall', q: 'Можно ли ставить розетки напротив соседских?', a: 'Нет. В общей стене соседних квартир нельзя скрыто ставить розетки и выключатели на одной оси.', doc: 'sn', clause: 'п. 11.22', checked: AT, keys: 'розетка выключатель стена соседи соседняя квартира насквозь подрозетник' },
  { id: 'phase-input', q: 'До какой мощности хватает однофазного ввода?', a: 'До 12 кВт расчётной нагрузки в квартиру делают однофазный ввод, больше 12 кВт трёхфазный.', doc: 'sn', clause: 'п. 9.12', checked: AT, keys: 'ввод одна фаза однофазный трехфазный три фазы мощность 12 кВт квартира 220 380' },
  { id: 'drop', q: 'Какая потеря напряжения допустима?', a: 'От вводного устройства до самого удалённого светильника не больше 3 %, до прочих приборов не больше 5 %. На линии длиннее 100 м предел растёт на 0,005 % за каждый следующий метр, но не больше чем на 0,5 %.', doc: 'sn', clause: 'п. 9.14', checked: AT, keys: 'потеря падение напряжения процент освещение свет светильник розетка длина линии длинная 3 5 100 м' },
  { id: 'selectivity', q: 'На сколько ступеней вводной автомат выше группового?', a: 'Аппарат ближе к источнику берут на две ступени выше следующего. В обоснованных случаях допускается одна ступень.', note: 'Ampli всегда проверяет две ступени.', doc: 'sn', clause: 'п. 10.5', checked: AT, keys: 'селективность вводной автомат ввод ступень номинал групповой две одна' },
  { id: 'heater-line', q: 'Как подключать водонагреватель и электроотопление?', a: 'Отдельной линией от щитка. С 07.12.2026 стационарные приборы электроотопления и горячего водоснабжения любой мощности подключают неразъёмно, без вилки и розетки.', doc: 'sn2', clause: 'п. 14.4', checked: '06.11.2026', keys: 'водонагреватель бойлер котел конвектор теплый пол отопление отдельная линия группа вилка розетка неразъемное подключение клеммы', hit: x => HEAT_RX.test(text(x)) },
  { id: 'pe-size', q: 'Какое сечение нужно защитному проводнику PE?', a: 'При фазе до 16 мм² такое же, как у фазы. При фазе больше 16 и до 35 мм² не менее 16 мм², при большей не менее половины фазы. PE вне кабеля: не менее 2,5 мм² меди с механической защитой и 4 мм² без неё.', doc: 'sn', clause: 'п. 16.1.7', checked: AT, keys: 'сечение pe земля заземление защитный проводник желто зеленый фаза' },
  { id: 'n-pe-clamp', q: 'Можно ли подключить N и PE под один зажим?', a: 'Нет. Нулевой рабочий и нулевой защитный проводники нельзя подключать под общий контактный зажим.', doc: 'sn', clause: 'п. 16.1.9', checked: AT, keys: 'n pe ноль нуль земля заземление шина зажим болт клемма общий один вместе соединить' },
  { id: 'pen', q: 'Какое сечение нужно проводнику PEN?', a: 'Не менее 10 мм² меди или 16 мм² алюминия. PEN допускается только в стационарных установках и только на участке, который не защищён УЗО.', doc: 'sn', clause: 'п. 16.1.11', checked: AT, keys: 'pen сечение совмещенный ноль нуль земля ввод дом алюминий медь узо разделение' },
  { id: 'meter', q: 'Что ставить до и после счётчика?', a: 'До счётчика прямого включения коммутационный аппарат, который можно опломбировать и который снимает напряжение со всех фаз. После счётчика аппарат защиты не дальше 3 м по проводке.', doc: 'sn', clause: 'п. 15.2 и п. 15.3', checked: AT, keys: 'счетчик учет электроэнергии пломба вводной автомат рубильник до после 3 м' },
  { id: 'rcd', q: 'Какое УЗО ставить на розетки, свет и ванную?', a: 'Ampli ставит УЗО 30 мА на розетки и свет, а в мокрых помещениях 10 мА.', doc: 'tkp', clause: 'п. 4.3.18.5', checked: null, keys: 'узо дифавтомат 30 10 мА розетка свет ванная мокрое помещение уставка', hit: x => !!x.r.rcd },
  { id: 'leak', q: 'Какая утечка допустима для УЗО?', a: 'Ampli считает допустимой утечку не больше трети уставки: 10 мА для УЗО 30 мА.', doc: 'sn', clause: 'п. 16.3.7', checked: null, keys: 'утечка ток узо выбивает срабатывает треть 30 мА клещи' },
  { id: 'trip-time', q: 'За какое время автомат должен отключить замыкание?', a: 'Ampli проверяет отключение за 0,4 с при 230 В по току однофазного замыкания в конце линии.', doc: 'tkp', clause: 'п. 4.3.5.4', checked: null, keys: 'короткое замыкание кз время отключения петля фаза нуль автомат 0,4' },
  { id: 'insulation', q: 'Какое сопротивление изоляции считается нормой?', a: 'Ampli принимает норму не менее 0,5 МОм при замере мегаомметром на 1000 В.', doc: 'tkp', clause: 'п. 4.4.26.1', checked: null, keys: 'изоляция сопротивление мегаомметр замер кабель мом 0,5 1000' }
];

export const sourceText = (c: NormCard): string => NORM_DOCS[c.doc].name + ', ' + c.clause;

const STOP = new Set('а в во г где для до ли на о об от по под при с со у и или из за к как какая какие какой какое можно нельзя нужен нужна нужно нужны надо ставить поставить через сколько что чем это есть быть п пп пункт'.split(' '));
const NUM = /^\d+(?:\.\d+)*$/;
const words = (s: string): string[] => s.toLowerCase().replace(/ё/g, 'е').replace(/(\d),(\d)/g, '$1.$2').match(/\d+(?:\.\d+)*|[a-zа-я]+/g) ?? [];
const LATIN: Record<string, string> = { ре: 'pe', рен: 'pen', н: 'n' };
const stem = (w: string): string => (w.length > 5 ? w.slice(0, -2) : w.length > 3 ? w.slice(0, -1) : w);
const same = (t: string, w: string): boolean => t === w || (!NUM.test(t) && t.length > 3 && w.startsWith(stem(t)) && Math.abs(w.length - t.length) <= 4);

const INDEX = NORM_CARDS.map(c => ({ c, main: words(c.q + ' ' + c.keys), rest: words(c.a), clause: words(c.clause).filter(w => NUM.test(w)), title: words(c.q) }));

export function findCards(query: string): { exact: NormCard[]; near: NormCard[] } {
  const ts = [...new Set(words(query).filter(w => !STOP.has(w)).map(w => LATIN[w] ?? w))];
  if (!ts.length) return { exact: NORM_CARDS, near: [] };
  const clause = ts.find(t => /^\d+\.\d+/.test(t) && INDEX.some(x => x.clause.includes(t)));
  if (clause) return { exact: INDEX.filter(x => x.clause.includes(clause)).map(x => x.c), near: [] };
  const list = INDEX.map(x => {
    let n = 0;
    let score = 0;
    ts.forEach(t => {
      const main = x.main.some(w => same(t, w));
      if (main || x.rest.some(w => same(t, w))) n++;
      score += (main ? 2 : 0) + (x.title.some(w => same(t, w)) ? 2 : 0);
    });
    return { c: x.c, n, score };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  const exact = list.filter(x => x.n === ts.length);
  return exact.length ? { exact: exact.map(x => x.c), near: [] } : { exact: [], near: list.filter(x => x.n * 2 >= ts.length).slice(0, 3).map(x => x.c) };
}

export const cardGroups = (c: NormCard, a: Calc): { id: string; no: string; name: string }[] =>
  c.hit ? a.rows.flatMap((x, i) => (!x.r.empty && c.hit?.(x) ? [{ id: x.l.id, no: groupNo(i), name: x.l.name.trim() || 'Группа' }] : [])) : [];
