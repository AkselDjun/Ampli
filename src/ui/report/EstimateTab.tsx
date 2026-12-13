import type { Calc, Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import { fmt } from '../../core/format';
import { fieldErr } from '../../core/limits';
import { buildSpec, estimate, haveList } from '../../core/spec';
import { dropSet } from '../../core/deal';
import { dfmt } from '../../core/format';
import { TIERS, tierPriceNames } from '../../core/tiers';
import { REF_AT, refFill } from '../../core/refprices';
import { buildXlsx, exportName, exportTables, toCsv } from '../../core/export';
import { useLib } from '../../store/LibContext';
import { download } from '../download';
import { IconDownload } from '../Icons';
import { Err, errAttrs } from '../common';
import { Button, DataTable, Meter, MoneyInput, Pill, SumCard } from '../kit';
import { LaborTable, OptMark, Totals, totals } from '../Labor';
import '../../styles/client.css';
import { TierSettings } from '../Tiers';
import { ShareBlock } from '../ShareBlock';
import { toastOk } from '../toast';
import { RepLayout } from './RepLayout';
import { Stack } from './charts';

export function EstimateTab({ p, a, dispatch, onShop }: { p: Project; a: Calc; dispatch: (x: Action) => void; onShop: () => void }) {
  const { lib, dispatch: libDispatch } = useLib();
  const skip = dropSet(p.deal);
  const est = estimate(buildSpec(a), lib.prices, skip);
  const have = haveList(a);
  const deal = p.deal;
  const n = est.rows.length;
  const priced = est.rows.filter(r => r.sum !== null).length;
  const all = n > 0 && priced === n;
  const sum = totals(a, p, lib.prices, lib.labor);
  const split = sum.materials > 0 && sum.works > 0;
  const parts = [['m', 'Материалы', sum.materials], ['w', 'Работы', sum.works]] as const;
  const ref = refFill([...est.rows.map(r => r.item.name), ...tierPriceNames(p)], lib.prices, lib.labor);
  const refM = Object.keys(ref.prices).length;
  const refW = Object.keys(ref.labor).length;
  const fillRef = () => {
    libDispatch({ t: 'fill', prices: ref.prices, labor: ref.labor });
    toastOk('Подставлены ориентировочные цены: материалов ' + refM + ', работ ' + refW + '. Сверьте их перед отправкой сметы');
  };
  const saveFile = (kind: 'xlsx' | 'csv') => {
    const tables = exportTables(a, lib.prices, lib.labor, p.work, skip);
    if (kind === 'xlsx') download(exportName(p.name, 'xlsx'), buildXlsx(tables), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    else download(exportName(p.name, 'csv'), toCsv(...tables), 'text/csv;charset=utf-8');
    toastOk(kind === 'xlsx' ? 'Файл Excel сохранён' : 'Файл CSV сохранён');
  };
  return (
    <RepLayout side={(
      <>
        <SumCard title="Итог сметы" className={'est-sum' + (split ? ' est-split' : '')} pill={n > 0 && <Pill tone={all ? 'ok' : 'none'}>{all ? 'Все цены заданы' : 'Цены: ' + priced + ' из ' + n}</Pill>}>
          {priced > 0 && <Meter done={priced} total={n} tone={all ? 'ok' : undefined} label={'Цены заданы для ' + priced + ' из ' + n + ' позиций'} />}
          {split && <Stack data={parts.map(([key, label, w]) => ({ key, label, w, part: w / (sum.materials + sum.works) }))} label="Материалы и работы в смете, BYN" cls={x => 'est-' + x.key} />}
          <Totals {...sum} />
          <div className="copy-row">
            <Button size="sm" onClick={() => saveFile('xlsx')} data-tip="Смета и группы в Excel"><IconDownload /> Excel</Button>
            <Button size="sm" onClick={() => saveFile('csv')} data-tip="Смета в CSV"><IconDownload /> CSV</Button>
            <Button size="sm" onClick={onShop}>Где купить</Button>
          </div>
        </SumCard>
        {deal && (
          <SumCard title="Согласовано клиентом" pill={<Pill tone="ok">{TIERS.find(t => t.id === deal.tier)?.title}</Pill>}>
            <p className="deal-sum">{fmt(deal.total, 2)} BYN · {dfmt(deal.at)}</p>
            <p className="muted">{deal.drop.length ? 'Клиент убрал позиций: ' + deal.drop.length + '. Они отмечены в таблицах и не входят в итог.' : 'Клиент оставил все позиции.'}</p>
            <Button size="sm" variant="ghost" onClick={() => dispatch({ t: 'dealClear' })}>Снять согласование</Button>
          </SumCard>
        )}
        <section className="box rep-more rep-client" aria-label="Для клиента">
          <TierSettings p={p} dispatch={dispatch} />
          <ShareBlock p={p} kind="estimate" />
        </section>
      </>
    )}>
      {est.rows.length > 0 && (priced === 0 || refM + refW > 0) && (
        <div className="sample est-hint">
          <p>
            {priced === 0 ? 'Цены пока не заданы, поэтому материалы в итоге не посчитаны. Впишите цену в строке позиции, она запомнится для следующих смет, или ' : 'Часть цен не задана. Впишите их в строках, '}
            <button className="link" type="button" onClick={onShop}>загрузите прайс магазина</button>
            {refM + refW > 0 ? ' или подставьте ориентировочные цены по Минску, ' + REF_AT + ': материалов ' + refM + ', работ ' + refW + '. Ваши цены они не заменят.' : '.'}
          </p>
          {refM + refW > 0 && <Button size="sm" onClick={fillRef}>Подставить ориентировочные цены</Button>}
        </div>
      )}
      {have.length > 0 && <p className="have-note">Уже стоит у заказчика и в смету не входит: {have.join(', ')}.</p>}
      <h3 className="sec-t">Спецификация · {est.rows.length}</h3>
      <DataTable label="Спецификация" className="spec-t" head={<><th>Позиция</th><th className="num">Количество</th><th className="num">Цена</th><th className="num">Сумма, BYN</th></>} foot={(
        <tr>
          <td className="c-t" colSpan={3}>Материалы</td>
          <td className={'num c-v' + (est.total > 0 ? '' : ' muted')}>{est.total > 0 ? fmt(est.total, 2) + ' BYN' : 'цены не заданы'}</td>
        </tr>
      )}>
        {est.rows.map(({ item, sum, off }, i) => (
          <tr key={i} className={off ? 'ev-off' : undefined}>
            <td className="c-t">{item.name}{item.note && <small className="dt-note">{item.note}</small>}<OptMark name={item.name} p={p} dispatch={dispatch} /></td>
            <td className="num c-m">{item.qty}</td>
            <td className="num c-v">
              <MoneyInput aria-label={'Цена: ' + item.name} {...errAttrs(fieldErr('price', lib.prices[item.name]), 'e-pr-' + i)} value={lib.prices[item.name] ?? ''} onChange={e => libDispatch({ t: 'price', name: item.name, value: e.target.value })} />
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
