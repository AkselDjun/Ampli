import { memo } from 'react';
import type { Calc } from '../core/types';
import '../styles/overview.css';
import { fmt } from '../core/format';
import { inOf } from '../core/protection';
import { allocState } from './Totals';

export const SumBox = memo(function SumBox({ a, onNet }: { a: Calc; onNet: () => void }) {
  const st = allocState(a);
  const three = a.c.supply === 3;
  return (
    <section className="box ov-sum" aria-labelledby="ov-sum-h">
      <div className="box-h"><h2 id="ov-sum-h">Итоги</h2><span className="note">предварительно</span></div>
      <dl className="kvs">
        <div className="kv"><dt>Установленная</dt><dd className="mono dim">{fmt(a.sumInst / 1000, 1)} кВт</dd></div>
        <div className="kv"><dt>Расчётная</dt><dd className="mono strong">{fmt(a.P / 1000, 1)} кВт</dd></div>
        <div className="kv"><dt>{three ? 'Ток макс. фазы' : 'Ток ввода'}</dt><dd className="mono strong">{fmt(a.Itot, 1)} А</dd></div>
        <div className="kv"><dt>Вводной автомат</dt><dd className={'mono strong' + (!a.inIn && a.P > 0 ? ' bad' : '')}>{inOf(a)}</dd></div>
      </dl>
      <button type="button" className="ov-meter" onClick={onNet}>
        <span className="ov-meter-r"><span>Выделено {fmt(a.c.alloc, 1).replace(/,0$/, '')} кВт</span><span className="mono">{Math.round(st.pct)} %</span></span>
        <span className="track" aria-hidden="true"><i className={st.k === 'ok' ? '' : st.k} style={{ transform: 'scaleX(' + Math.min(100, st.pct) / 100 + ')' }} /></span>
        <span className="vh">{st.text}. Изменить выделенную мощность</span>
      </button>
    </section>
  );
});
