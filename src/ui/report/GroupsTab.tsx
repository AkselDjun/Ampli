import type { Calc } from '../../core/types';
import { fmt, groupNo, plural } from '../../core/format';
import { STATUS } from '../../core/norms';
import { cableName, inOf, protName } from '../../core/protection';
import { DataTable } from '../kit';

export function GroupsTab({ a, empty }: { a: Calc; empty: boolean }) {
  const three = a.c.supply === 3;
  const clean = a.rows.every(x => x.r.empty || x.r.status === 'ok');
  const live = a.rows.filter(x => !x.r.empty);
  const nBad = live.filter(x => x.r.status === 'bad').length;
  const nWarn = live.filter(x => x.r.status === 'warn').length;
  const brands = new Set(a.rows.filter(x => x.r.In).map(x => x.r.cab || 'ВВГнг(А)-LS'));
  const brand = brands.size === 1 ? [...brands][0] : '';
  return (
    <>
      {!empty && (
        <section className="box rep-sum" aria-labelledby="rep-sum-h">
          <div className="box-h">
            <h3 id="rep-sum-h" className="grow">Итоги расчёта</h3>
            {nBad > 0 && <span className="pill bad">{nBad} {plural(nBad, ['нарушение', 'нарушения', 'нарушений'])}</span>}
            {nWarn > 0 && <span className="pill warn">{nWarn} {plural(nWarn, ['совет', 'совета', 'советов'])}</span>}
            {!nBad && !nWarn && <span className="pill ok">Нарушений нет</span>}
          </div>
          <dl className="kvs">
            <div className="kv"><dt>Расчётная мощность</dt><dd className="strong">{fmt(a.P / 1000, 1)} кВт</dd></div>
            <div className="kv"><dt>Установленная</dt><dd>{fmt(a.sumInst / 1000, 1)} кВт</dd></div>
            <div className="kv"><dt>{three ? 'Ток макс. фазы' : 'Ток ввода'}</dt><dd className="strong">{fmt(a.Itot, 1)} А</dd></div>
            <div className="kv"><dt>Вводной автомат</dt><dd className={!a.inIn && a.P > 0 ? 'bad' : undefined}>{inOf(a)}</dd></div>
          </dl>
        </section>
      )}
      <h3 className="sec-t">Группы линий · {a.rows.length}</h3>
      <DataTable label="Таблица групп" className="gtab" head={<><th>Гр.</th><th>Название</th>{three && <th>Фаза</th>}<th className="num">Установл., Вт</th><th className="num">Ток, А</th><th>Защита</th><th>{brand ? 'Кабель ' + brand : 'Кабель'}</th><th className="num" title="Потеря напряжения">Потеря U, %</th>{!clean && <th>Статус</th>}</>} foot={(
        <tr>
          <td className="c-t" colSpan={three ? 3 : 2}>Всего</td>
          <td className="num c-m" data-k="Установлено">{fmt(a.sumInst, 0)}<span className="dt-u"> Вт</span></td>
          <td className="num c-m" data-k="Ток">{fmt(a.Itot, 1)}<span className="dt-u"> А</span></td>
          <td colSpan={clean ? 3 : 4} className="c-v">Расчётная мощность {fmt(a.P / 1000, 1)} кВт</td>
        </tr>
      )}>
        {a.rows.map((x, i) => {
          const r = x.r;
          const head = (
            <>
              <td className="mono c-k">{groupNo(i)}</td>
              <td className="c-t">{x.l.name}{x.l.zone?.trim() && <small className="gt-z">{x.l.zone.trim()}</small>}</td>
              {three && <td className="mono c-m" data-k="Фаза">{r.three ? '3Ф' : (x.l.phase === '3' ? '3Ф' : x.l.phase)}</td>}
            </>
          );
          if (r.empty) {
            return (
              <tr key={x.l.id}>
                {head}
                <td className="num c-x">0</td>
                <td className="num c-x">—</td>
                <td colSpan={4} className="muted c-m">нет приборов</td>
              </tr>
            );
          }
          return (
            <tr key={x.l.id}>
              {head}
              <td className="num c-m">{fmt(r.pInst, 0)}<span className="dt-u"> Вт</span></td>
              <td className="num c-m">{fmt(r.I, 1)}<span className="dt-u"> А</span></td>
              <td className="mono c-v">{r.In ? protName(r) : '—'}</td>
              <td className="mono c-m" data-k={brand || undefined}>{r.In ? (brand ? cableName(r).slice(brand.length + 1) : cableName(r)) : '—'}</td>
              <td className="num c-m" data-k="ΔU">{r.In ? fmt(r.drop, 1) : '—'}<span className="dt-u"> %</span></td>
              {!clean && <td className="c-s">{r.status === 'ok' ? <span className="st-ok">{STATUS.ok}</span> : <span className={'pill ' + r.status}>{STATUS[r.status]}</span>}</td>}
            </tr>
          );
        })}
      </DataTable>
    </>
  );
}
