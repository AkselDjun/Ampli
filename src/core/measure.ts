import type { CfgN, Row } from './types';
import { fmt, groupNo } from './format';
import { PE_MAX_S, RHO_20 } from './norms';

export const ZS_OVER_OHM = 0.3;
export const ZS_OVER_SHARE = 0.5;
export const ZS_UNDER_SHARE = 0.8;
const SAME_MIN = 3;
const SAME_SPREAD_OHM = 0.15;

const perM = (S: number): number => RHO_20 * (1 / S + 1 / Math.min(S, PE_MAX_S));

export const coldLoopOhm = (S: number, len: number, zs: number): number => zs + perM(S) * len;

export function measHints(rows: Row[], c: Pick<CfgN, 'zs'>): void {
  const net = fmt(c.zs, 2) + ' Ом';
  const list = rows.flatMap((x, i) => (x.r.empty || !x.r.S || !x.r.zsMeas || x.r.len <= 0 ? [] : [{ x, i, S: x.r.S, zm: x.r.zsMeas, exp: coldLoopOhm(x.r.S, x.r.len, c.zs) }]));
  const high = list.filter(m => m.zm - m.exp > Math.max(ZS_OVER_OHM, m.exp * ZS_OVER_SHARE));
  const allHigh = list.length > 1 && high.length === list.length;
  const put = (m: (typeof list)[number], t: string) => {
    m.x.r.measTip = t;
    m.x.r.tips.push(t);
  };
  list.forEach(m => {
    const got = fmt(m.zm, 2) + ' Ом';
    if (c.zs - m.zm > c.zs * (1 - ZS_UNDER_SHARE)) {
      put(m, 'Петля по замеру ' + got + ' меньше петли сети ' + net + ' из «Параметров сети», а в конце линии она всегда больше. Повторите замер или уточните петлю сети на вводе.');
      return;
    }
    if (high.includes(m)) {
      const over = m.zm - m.exp;
      const cmp = 'Петля по замеру ' + got + ', по расчёту для холодной линии около ' + fmt(m.exp, 2) + ' Ом. ';
      put(m, cmp + (allHigh
        ? 'Так во всех измеренных группах: вероятно, петля сети на вводе больше заданной ' + net + '. Замерьте её на вводе и впишите в «Параметры сети».'
        : (m.x.l.lenTyp ? 'Длина в проекте типовая, сначала уточните её. ' : '') + 'Проверьте контакты в коробках, розетках и щитке и длину линии: лишние ' + fmt(over, 2) + ' Ом дают примерно ' + fmt(over / perM(m.S), 0) + ' м кабеля или плохой контакт.'));
      return;
    }
    const same = list.filter(o => o.zm === m.zm);
    const exps = same.map(o => o.exp);
    if (same.length >= SAME_MIN && Math.max(...exps) - Math.min(...exps) > SAME_SPREAD_OHM) put(m, 'Одинаковая петля ' + got + ' в группах ' + same.map(o => groupNo(o.i)).join(', ') + ' разной длины. Проверьте, что замер каждой группы записан свой.');
  });
}
