import type { Calc } from './types';
import { fmt } from './format';
import { numbered } from './boards';
import { appW } from './calc';
import { inName, protName } from './protection';

export interface PassItem {
  name: string;
  watts: number;
}

export interface PassRow {
  no: string;
  name: string;
  room: string;
  prot: string;
  rcd: boolean;
  capW: number;
  totalW: number;
  heavy: PassItem[];
  together: string | null;
}

export interface PassInput {
  text: string;
  allocKw: number;
  pKw: number;
}

export const TRIP_STEPS = [
  'Выключите или выдерните из розеток приборы этой группы.',
  'Поднимите рычаг автомата вверх.',
  'Если автомат держит, подключайте приборы по одному. Тот, при котором снова отключилось, перегружает группу или неисправен.',
  'Если автомат не включается или отключается сразу при пустой группе, не удерживайте рычаг и не заменяйте автомат на более мощный. Вызовите электрика.'
];

export const TEST_NOTE = 'У дифавтоматов и УЗО есть кнопка «Т» (тест). Изготовители рекомендуют нажимать её раз в месяц: аппарат должен отключиться. Если не отключился, вызовите электрика.';

export const SCOPE_NOTE = 'Паспорт составлен по расчёту Ampli и носит справочный характер. Фактическое состояние щитка и проводки подтверждает монтажник и протокол замеров.';

const roundTo = (v: number, step: number): number => Math.round(v / step) * step;

function overload(items: PassItem[], capW: number): string | null {
  let sum = 0;
  for (let i = 0; i < items.length; i++) {
    sum += items[i].watts;
    if (sum > capW) {
      const names = items.slice(0, i + 1).map(it => it.name);
      return i ? names.slice(0, -1).join(', ') + ' и ' + names[i] : null;
    }
  }
  return null;
}

export function passportRows(a: Calc): PassRow[] {
  const out: PassRow[] = [];
  numbered(a).forEach(({ x, doc }) => {
    const r = x.r;
    if (r.empty || !r.In) return;
    const items: PassItem[] = x.l.apps
      .map(ap => ({ name: ap.name.trim(), watts: appW(ap) }))
      .filter(it => it.name && it.watts > 0)
      .sort((p, q) => q.watts - p.watts);
    const u = r.three ? 400 * Math.sqrt(3) : 230;
    const capW = roundTo(u * r.In * (r.cos > 0 ? r.cos : 1), 100);
    const totalW = r.pInst;
    out.push({
      no: doc,
      name: x.l.name.trim() || 'Без названия',
      room: (x.l.zone ?? '').trim(),
      prot: protName(r),
      rcd: r.rcd,
      capW,
      totalW,
      heavy: items.slice(0, 3),
      together: overload(items, capW)
    });
  });
  return out;
}

export function passportInput(a: Calc): PassInput {
  return {
    text: a.inIn ? 'Вводной автомат ' + inName(a.c, a.inIn) : 'Вводной автомат не подобран',
    allocKw: a.c.alloc,
    pKw: Math.round(a.P / 100) / 10
  };
}

export const watts = (w: number): string => fmt(w, 0) + ' Вт';
