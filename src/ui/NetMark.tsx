import type { Calc } from '../core/types';
import { netState } from '../core/checks';
import { STATUS } from '../core/norms';
import { IconStBad, IconStOk, IconStWarn } from './Icons';

const MARK = { ok: <IconStOk />, warn: <IconStWarn />, bad: <IconStBad /> };

export function NetMark({ a }: { a: Calc }) {
  const st = netState(a);
  return <span className={'st ' + st} data-tip={STATUS[st]}>{MARK[st]}<span className="vh">, {STATUS[st].toLowerCase()}</span></span>;
}
