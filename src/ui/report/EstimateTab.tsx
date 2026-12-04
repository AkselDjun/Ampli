import type { Calc, Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import { fmt } from '../../core/format';
import { fieldErr } from '../../core/limits';
import { buildSpec, estimate } from '../../core/spec';
import { buildXlsx, exportName, exportTables, toCsv } from '../../core/export';
import { useLib } from '../../store/LibContext';
import { download } from '../download';
import { IconDownload } from '../Icons';
import { Err, errAttrs } from '../common';
import { Button, DataTable, Meter, MoneyInput, Pill, SumCard } from '../kit';
import { LaborTable, Totals, totals } from '../Labor';
import { TierSettings } from '../Tiers';
import { ShareBlock } from '../ShareBlock';
import { toastOk } from '../toast';
import { RepLayout } from './RepLayout';

export function EstimateTab({ p, a, dispatch, onShop }: { p: Project; a: Calc; dispatch: (x: Action) => void; onShop: () => void }) {
  const { lib, dispatch: libDispatch } = useLib();
  const est = estimate(buildSpec(a), lib.prices);
  const n = est.rows.length;
  const priced = est.rows.filter(r => r.sum !== null).length;
  const all = n > 0 && priced === n;
  const saveFile = (kind: 'xlsx' | 'csv') => {
    const tables = exportTables(a, lib.prices, lib.labor, p.work);
    if (kind === 'xlsx') download(exportName(p.name, 'xlsx'), buildXlsx(tables), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    else download(exportName(p.name, 'csv'), toCsv(...tables), 'text/csv;charset=utf-8');
    toastOk(kind === 'xlsx' ? 'Файл Excel сохранён' : 'Файл CSV сохранён');
  };
  return (
    <RepLayout side={(
      <>
        <SumCard title="Итог сметы" className="est-sum" pill={n > 0 && <Pill tone={all ? 'ok' : 'none'}>{all ? 'Все цены заданы' : 'Цены: ' + priced + ' из ' + n}</Pill>}>
          {n > 0 && <Meter done={priced} total={n} tone={all ? 'ok' : undefined} label={'Цены заданы для ' + priced + ' из ' + n + ' позиций'} />}
          <Totals {...totals(a, p, lib.prices, lib.labor)} />
          <div className="copy-row">
            <Button size="sm" onClick={() => saveFile('xlsx')} data-tip="Смета и группы в Excel"><IconDownload /> Excel</Button>
            <Button size="sm" onClick={() => saveFile('csv')} data-tip="Смета в CSV"><IconDownload /> CSV</Button>
            <Button size="sm" onClick={onShop}>Где купить</Button>
          </div>
        </SumCard>
        <section className="box rep-more rep-client" aria-label="Для клиента">
          <TierSettings p={p} dispatch={dispatch} />
          <ShareBlock p={p} kind="estimate" />
        </section>
      </>
    )}>
      {est.rows.length > 0 && priced === 0 && (
        <div className="sample est-hint">
          Цены пока не заданы, поэтому материалы в итоге не посчитаны. Впишите цену в строке позиции, она запомнится для следующих смет, или{' '}
          <button className="link" type="button" onClick={onShop}>загрузите прайс магазина</button>.
        </div>
      )}
      <h3 className="sec-t">Спецификация · {est.rows.length}</h3>
      <DataTable label="Спецификация" className="spec-t" head={<><th>Позиция</th><th className="num">Количество</th><th className="num">Цена</th><th className="num">Сумма, BYN</th></>} foot={(
        <tr>
          <td className="c-t" colSpan={3}>Материалы</td>
          <td className={'num c-v' + (est.total > 0 ? '' : ' muted')}>{est.total > 0 ? fmt(est.total, 2) + ' BYN' : 'цены не заданы'}</td>
        </tr>
      )}>
        {est.rows.map(({ item, sum }, i) => (
          <tr key={i}>
            <td className="c-t">{item.name}{item.note && <small className="dt-note">{item.note}</small>}</td>
            <td className="num c-m">{item.qty}</td>
            <td className="num c-v">
              <MoneyInput placeholder="0,00" aria-label={'Цена: ' + item.name} {...errAttrs(fieldErr('price', lib.prices[item.name]), 'e-pr-' + i)} value={lib.prices[item.name] ?? ''} onChange={e => libDispatch({ t: 'price', name: item.name, value: e.target.value })} />
              <Err e={fieldErr('price', lib.prices[item.name])} id={'e-pr-' + i} />
            </td>
            <td className={'num c-m' + (sum === null ? ' dt-nil' : '')} data-k="Сумма">{sum === null ? '—' : fmt(sum, 2)}</td>
          </tr>
        ))}
      </DataTable>
      {est.missing > 0 && Object.keys(lib.prices).length > 0 && <p className="muted">Для {est.missing} поз. цена или количество не заданы, они не входят в итог.</p>}
      <LaborTable p={p} a={a} dispatch={dispatch} />
    </RepLayout>
  );
}
