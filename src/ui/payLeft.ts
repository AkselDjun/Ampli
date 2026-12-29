import type { Project } from '../core/types';
import type { Lib } from '../store/lib';
import type { Bill } from '../core/payments';
import { billOf } from '../core/payments';
import { payBase } from '../core/cabinet';
import { calcAll } from '../core/calc';
import { isArchived } from '../core/projlist';
import { sentTotal } from './sentTotal';

type Prices = Pick<Lib, 'prices' | 'labor' | 'tiers'>;

export function projBill(p: Project, lib: Prices): Bill | null {
  if (!p.pay) return null;
  const agreed = payBase(p, 0);
  return billOf(p.pay, agreed.firm && agreed.total !== null ? agreed.total : payBase(p, sentTotal(p, calcAll(p.lines, p.cfg, p), lib)).total);
}

export function leftToGet(list: readonly Project[], lib: Prices): { n: number; total: number } {
  const sums = list.filter(p => !p.sample && !isArchived(p)).map(p => projBill(p, lib)?.left ?? 0).filter(v => v > 0);
  return { n: sums.length, total: sums.reduce((s, v) => s + v, 0) };
}
