import type { PlanLevel } from './planpoints';

export function unitMm(lv: PlanLevel): number {
  if (!lv.cal) return 0;
  const [x1, y1, x2, y2, mm] = lv.cal;
  const d = Math.hypot(x2 - x1, y2 - y1);
  return d >= 1 && mm > 0 ? mm / d : 0;
}
