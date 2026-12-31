import { pn } from './format';
import { CLIMITS } from './norms';

export const LINE_MAX: Record<string, number> = { len: 500, sockets: 99, perSocket: 10000 };
export const APP_MAX: Record<string, number> = { w: 100000, n: 999, m: 100, br: 200, cos: 1 };
export const MEAS_MAX = 100000;
export const MAX_LINES = 500;
export const MAX_APPS = 200;
export const MAX_ROOMS = 100;
export const MAX_CHECKS = 500;
export const MAX_PROJECTS = 500;
export const ROOM_SPLIT_MAX = 20;
export const TEXT_MAX = { line: 80, app: 80, room: 60, zone: 60, project: 80, address: 120, client: 80, author: 80, weakRoom: 40 } as const;
export const PROTO_MAX = { date: 10, device: 120, by: 80 } as const;
export const OLD_INS_CAP = MEAS_MAX;
export const OLD_AGE_CAP = 999;

export const isNumText = (t: string): boolean => /^-?\d*[.,]?\d*$/.test(t.trim()) && /\d/.test(t);

export const clip = (v: string, n: number): string => v.slice(0, n);

export function numIn<T>(v: T, max: number): T | string | number {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0;
  if (typeof v !== 'string') return v;
  const t = v.replace(/[^\d.,]/g, '').replace(/^([^.,]*[.,][^.,]*)[.,].*$/, '$1');
  const x = pn(t, NaN);
  return Number.isFinite(x) && x > max ? String(max) : t;
}

export function numField(v: unknown, max: number, d: number | string = ''): number | string {
  if (typeof v === 'number' || typeof v === 'string') return numIn(typeof v === 'string' ? v.slice(0, 12) : v, max) as number | string;
  return d;
}

export interface Bound {
  min: number;
  max: number;
  u: string;
  why: string;
  int?: boolean;
  pos?: boolean;
  low?: string;
}

export interface FieldErr {
  msg: string;
  hard: boolean;
}

export const BOUNDS = {
  len: { min: 0, pos: true, max: 300, u: 'м', low: 'без длины не посчитать потерю напряжения и петлю фаза-нуль', why: 'групповая линия такой длины в квартире и доме не встречается, проверьте, что длина в метрах' },
  sockets: { min: 0, int: true, max: 30, u: 'шт', why: 'столько розеток на одну группу не ставят, разделите её на несколько групп' },
  perSocket: { min: 0, max: 3680, u: 'Вт', why: 'розетка на 16 А при 230 В выдерживает не больше 3680 Вт' },
  w: { min: 0, max: 30000, u: 'Вт', why: 'бытовой прибор такой мощности не встречается, проверьте, что мощность в ваттах, а не в милливаттах' },
  wpm: { min: 0, max: 40, u: 'Вт/м', why: 'метр бытовой светодиодной ленты потребляет меньше, проверьте, что указан метр, а не вся лента' },
  m: { min: 0, pos: true, max: 100, u: 'м', low: 'укажите длину ленты', why: 'столько ленты от одной группы не подключают' },
  n: { min: 1, int: true, max: 999, u: 'шт', low: 'чтобы убрать прибор, удалите строку', why: 'столько одинаковых приборов на одной группе не бывает' },
  br: { min: 0, max: 50, u: 'м', why: 'отвод от коробки такой длины не встречается, возможно, это длина всей линии' },
  cos: { min: 0.3, max: 1, u: '', low: 'у бытовых приборов cos φ не ниже 0,3, иначе расчёт возьмёт значение по умолчанию', why: 'cos φ не бывает больше 1' },
  zs: { min: 0, pos: true, max: 20, u: 'Ом', low: 'нулевой петли не бывает, проверьте подключение прибора', why: 'такая петля в жилой проводке означает обрыв или ошибку замера, повторите замер' },
  ins: { min: 0, max: 10000, u: 'МОм', why: 'проверьте единицы, сопротивление изоляции вносится в мегаомах' },
  leak: { min: 0, max: 100, u: 'мА', why: 'при такой утечке отключится любое УЗО на 30 и 100 мА, проверьте единицы' },
  rcd: { min: 0, pos: true, max: 1000, u: 'мс', low: 'УЗО не отключается мгновенно, проверьте замер', why: 'УЗО с таким временем считается несработавшим, проверьте тестер и УЗО' },
  alloc: { min: 1, max: 100, u: 'кВт', why: 'квартире и частному дому столько не выделяют, проверьте, что мощность в киловаттах' },
  sip: { min: 0, max: 100, u: 'м', why: 'ответвление от опоры такой длины не делают, ставят дополнительную опору' },
  area: { min: 0, pos: true, max: 200, u: 'м²', low: 'укажите свободную площадь пола', why: 'тёплый пол такой площади делят на несколько помещений' },
  floorWpm: { min: 0, pos: true, max: 250, u: 'Вт/м²', low: 'укажите мощность на квадратный метр', why: 'тёплый пол такой мощности не применяют, обычно 120–220 Вт/м²' },
  wkN: { min: 1, int: true, max: 99, u: 'шт', why: 'столько розеток в одной точке не бывает' },
  price: { min: 0, max: 100000, u: 'BYN', why: 'проверьте запятую' },
  rate: { min: 0, max: 10000, u: 'BYN', why: 'проверьте запятую' },
  qty: { min: 0, max: 10000, u: '', why: 'такого объёма на одном объекте не бывает, проверьте количество и единицу' },
  age: { min: 0, int: true, max: 100, u: 'лет', why: 'проверьте, что возраст указан в годах' },
  quoteArea: { min: 10, max: 1000, u: 'м²', low: 'для меньшей площади прикидка возьмёт типовую', why: 'для такой площади посчитайте проект по группам' },
  wkLen: { min: 0, pos: true, max: 200, u: 'м', low: 'укажите длину кабеля от щитка', why: 'кабель такой длины в квартире и доме не встречается, проверьте, что длина в метрах' }
} satisfies Record<string, Bound>;

export type BoundKey = keyof typeof BOUNDS;

const num = (x: number): string => {
  const t = String(Math.round(x * 100) / 100).replace('.', ',');
  return Math.abs(x) >= 10000 ? t.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : t;
};

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export const asLabel = (label: string, e: FieldErr): FieldErr => ({ ...e, msg: label + ': ' + e.msg.charAt(0).toLowerCase() + e.msg.slice(1) });

export function rangeErr(v: unknown, b: Bound): FieldErr | null {
  const t = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  if (!t) return null;
  const x = pn(t, NaN);
  const u = b.u ? ' ' + b.u : '';
  if (!Number.isFinite(x) || !isNumText(t)) return { msg: 'Введите число', hard: false };
  if (x > b.max) return { msg: 'Не больше ' + num(b.max) + u + '. ' + cap(b.why), hard: true };
  if (b.int && !Number.isInteger(x)) return { msg: 'Только целое число', hard: true };
  if (x < b.min || (b.pos && x <= 0)) return { msg: (b.pos ? 'Больше ' : 'Не меньше ') + num(b.min) + u + (b.low ? '. ' + cap(b.low) : ''), hard: false };
  return null;
}

export const fieldErr = (k: BoundKey, v: unknown): FieldErr | null => rangeErr(v, BOUNDS[k]);

export const LEN_EMPTY: FieldErr = { msg: 'Укажите длину в метрах. Без длины не посчитать потерю напряжения и петлю фаза-нуль', hard: false };

const CFG_U: Record<string, string> = { zs: 'Ом', rz: 'Ом', feeder: '%' };

export function cfgErr(k: string, v: unknown): FieldErr | null {
  if (k === 'alloc' || k === 'sip') return fieldErr(k, v);
  const lim = CLIMITS[k];
  if (!lim) return null;
  const u = CFG_U[k] ?? '';
  const why = 'расчёт принимает значения от ' + num(lim[0]) + ' до ' + num(lim[1]) + (u ? ' ' + u : '');
  return rangeErr(v, { min: lim[0], max: lim[1], u, why, low: why });
}

export const DATE_MIN_YEAR = 2000;
export const DATE_MAX_YEAR = 2099;
export const DATE_MIN = DATE_MIN_YEAR + '-01-01';
export const DATE_MAX = DATE_MAX_YEAR + '-12-31';

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function dateErr(v: string | undefined): FieldErr | null {
  const t = (v ?? '').trim();
  if (!t) return null;
  const m = ISO.exec(t);
  if (!m) return { msg: 'Выберите дату в календаре', hard: true };
  const y = Number(m[1]);
  const d = new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return { msg: 'Такой даты нет в календаре', hard: true };
  if (y < DATE_MIN_YEAR || y > DATE_MAX_YEAR) return { msg: 'Год от ' + DATE_MIN_YEAR + ' до ' + DATE_MAX_YEAR + '. Проверьте год', hard: true };
  return null;
}

export interface WorkDates {
  start?: string;
  end?: string;
}

export function actDatesErr(acts: WorkDates | undefined): { start: FieldErr | null; end: FieldErr | null } {
  const start = dateErr(acts?.start);
  const end = dateErr(acts?.end);
  if (!start && !end && acts?.start && acts.end && acts.end < acts.start) return { start: null, end: { msg: 'Окончание раньше начала работ. Проверьте даты', hard: true } };
  return { start, end };
}

export function protoDateErr(date: string | undefined, acts: WorkDates | undefined, today: string): FieldErr | null {
  const e = dateErr(date);
  if (e || !date) return e;
  if (acts?.start && !dateErr(acts.start) && date < acts.start) return { msg: 'Замеры раньше начала работ. Проверьте дату', hard: true };
  if (date > today) return { msg: 'Дата позже сегодняшней: замеры записывают после того, как они сделаны', hard: true };
  return null;
}

const PHONE_BY = /^(?:\+?375|80)?(\d{9})$/;

export function phoneErr(v: string | undefined): FieldErr | null {
  const t = (v ?? '').trim();
  if (!t) return null;
  if (/[^\d\s()+-]/.test(t)) return { msg: 'В номере только цифры, пробелы, скобки, дефисы и +', hard: true };
  const d = t.replace(/[^\d+]/g, '');
  const digits = d.replace(/\D/g, '');
  if (d.startsWith('+') && !d.startsWith('+375')) return digits.length >= 10 && digits.length <= 15 ? null : { msg: 'Номер с кодом страны: от 10 до 15 цифр', hard: false };
  const m = PHONE_BY.exec(d);
  if (!m) return { msg: 'Номер в Беларуси: +375 и 9 цифр, например +375 29 123-45-67', hard: false };
  if (!/^(?:25|29|33|44|1[5-7]|2[1-3])/.test(m[1])) return { msg: 'Код оператора или города не найден. Проверьте номер', hard: false };
  return null;
}

const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

export function emailErr(v: string | undefined): FieldErr | null {
  const t = (v ?? '').trim();
  if (!t) return null;
  return EMAIL.test(t) ? null : { msg: 'Адрес почты вида name@mail.by', hard: false };
}

export function bicErr(v: string | undefined): FieldErr | null {
  const t = (v ?? '').trim().toUpperCase();
  if (!t) return null;
  return /^[A-Z]{4}BY[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(t) ? null : { msg: 'БИК банка: 8 или 11 латинских букв и цифр, 5–6 знаки BY, например AKBBBY2X', hard: false };
}
