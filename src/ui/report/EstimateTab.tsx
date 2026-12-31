import { Suspense, useState } from 'react';
import { allRows } from '../../core/boards';
import type { Calc, Project } from '../../core/types';
import type { Action } from '../../store/reducer';
import { fmt, plural } from '../../core/format';
import { buildSpec, estimate, haveList } from '../../core/spec';
import { dropSet } from '../../core/deal';
import { dfmt } from '../../core/format';
import { TIERS } from '../../core/tiers';
import { REF_AT } from '../../core/refprices';
import { REGIONS, guessRegion, isRegion } from '../../core/market';
import { usePriceBook } from '../priceBook';
import { buildXlsx, exportName, exportTables, toCsv } from '../../core/export';
import { useLib } from '../../store/LibContext';
import { download } from '../download';
import { IconDownload } from '../Icons';
import { Tip } from '../common';
import { Button, ButtonGroup, DataTable, Kpi, KpiStrip, Meter, Pill, SumCard } from '../kit';
import { PriceInput } from '../PriceInput';
import { LaborTable, OptMark, totals } from '../Labor';
import { Show3d } from '../flat3d/Show3d';
import '../../styles/client.css';
import { TierSettings } from '../Tiers';
import { ShareBlock } from '../ShareBlock';
import { SignCode } from '../SignCode';
import { LiveLink } from '../parts';
import { ACCOUNT_ON, useAccount } from '../account';
import { openAccount } from '../accountDialog';
import { toastOk } from '../toast';
import { RepLayout } from './RepLayout';
import { DealClear } from './DealClear';
import { PayCard, payValue } from './PayCard';
import { ClientNotes } from './ClientNotes';
import { ChangesCard } from './ChangesCard';
import { changesDiff, hasChanges } from './changes';
import { Fold } from './Fold';
import { Empty } from '../fields';
import { BP, useMedia } from '../media';
import { keepFocus } from '../keepFocus';
import type { PrintMode } from '../WorkSheet';
import { Stack } from './charts';
import '../../styles/kpis.css';

export function EstimateTab({ p, a, dispatch, onShop, onCompare, onPrint, onReply, onSent, onAdd, still }: { onAdd: () => void; onSent?: () => void; still?: boolean; p: Project; a: Calc; dispatch: (x: Action) => void; onShop: () => void; onCompare: () => void; onPrint?: (m: PrintMode) => void; onReply?: (id: string, n: number, text: string, signed: boolean) => void }) {
  const { lib, dispatch: libDispatch } = useLib();
  const phone = useMedia(BP.tablet);
  const signed = useAccount() !== null && ACCOUNT_ON && !p.sample;
  const setCode = (code: string) => dispatch({ t: 'signCode', id: p.id, code });
  const [pick, setPick] = useState(false);
  const [shared, setShared] = useState(false);
  const onShare = () => setShared(true);
  const marked = p.opt?.length ?? 0;
  const skip = dropSet(p.deal);
  const book = usePriceBook(p, a);
  const est = estimate(buildSpec(a), book.sale, skip);
  const have = haveList(a);
  const deal = p.deal;
  const counted = est.rows.filter(r => r.item.n !== null);
  const n = counted.length;
  const priced = counted.filter(r => r.price !== null).length;
  const noPrice = counted.filter(r => !r.off && r.price === null).length;
  const all = n > 0 && priced === n;
  const sum = totals(a, p, book.sale, book.labor);
  const split = sum.materials > 0 && sum.works > 0;
  const parts = [['m', 'Материалы', sum.materials], ['w', 'Работы', sum.works]] as const;
  const refM = counted.filter(r => book.refPrices[r.item.name] !== undefined).length;
  const refW = Object.keys(book.refLabor).length;
  const byAddr = !p.market?.region && !!guessRegion(p.address);
  const setRef = (on: boolean) => {
    dispatch({ t: 'market', market: { ref: on ? true : undefined } });
    if (on) toastOk('Пустые цены посчитаны по ориентировочным. Сверьте их перед отправкой сметы');
  };
  const typ = allRows(a).filter(x => !x.r.empty && x.l.lenTyp).length;
  const saveFile = (kind: 'xlsx' | 'csv') => {
    const tables = exportTables(a, book.sale, book.labor, p);
    if (kind === 'xlsx') download(exportName(p.name, 'xlsx'), buildXlsx(tables), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    else download(exportName(p.name, 'csv'), toCsv(...tables), 'text/csv;charset=utf-8');
    toastOk(kind === 'xlsx' ? 'Файл Excel сохранён' : 'Файл CSV сохранён');
  };
  const payBox = <Fold on={phone} title="Оплата" value={payValue(p, sum.total)}><PayCard p={p} est={sum.total} dispatch={dispatch} /></Fold>;
  if (!allRows(a).some(x => x.r.In) && !hasChanges(p) && !p.pay) return (
    <Empty className="rep-empty" action={<Button variant="primary" onClick={onAdd}>Добавить группу</Button>}>Смета посчитается, когда в проекте появится группа с приборами.</Empty>
  );
  const acts = (
    <>
      <ButtonGroup label="Скачать смету">
        <Button size="sm" onClick={() => saveFile('xlsx')} data-tip="Смета и группы в Excel"><IconDownload /> Excel</Button>
        <Button size="sm" onClick={() => saveFile('csv')} data-tip="Смета в CSV">CSV</Button>
      </ButtonGroup>
      <Button size="sm" variant="tonal" onClick={onShop}>Где купить</Button>
    </>
  );
  return (
    <div className="ks-page">
      {est.rows.length > 0 && (
        <KpiStrip label="Итог сметы" className="est-ks">
          <Kpi label={<>{split && <i className="ks-m" aria-hidden="true" />}Материалы</>} value={sum.materials > 0 ? fmt(sum.materials, 2) : '—'} unit={sum.materials > 0 ? 'BYN' : undefined} sub={noPrice > 0 ? 'без цены ' + noPrice + ' поз.' : (sum.materials > 0 ? (book.markup > 0 ? 'с наценкой ' + fmt(book.markup, 0) + ' %' : 'по спецификации') : 'цены не заданы')} />
          <Kpi label={<>{split && <i className="ks-w" aria-hidden="true" />}Работы</>} value={sum.works > 0 ? fmt(sum.works, 2) : '—'} unit={sum.works > 0 ? 'BYN' : undefined} sub={sum.works > 0 ? (book.on && refW > 0 ? 'ориентировочно: ' + refW + ' расц.' : 'по расценкам') : 'расценки не заданы'} />
          <Kpi label="Итого" value={sum.total > 0 ? fmt(sum.total, 2) : '—'} unit={sum.total > 0 ? 'BYN' : undefined} sub={deal ? 'согласовано ' + fmt(deal.total, 2) + ' BYN' : (sum.total > 0 ? (book.on && refM + refW > 0 ? 'ориентировочно, ' + REF_AT : 'материалы и работы') : 'цены не заданы')} action={!book.on && !(sum.total > 0) ? <Button size="sm" variant="tonal" onClick={() => { setRef(true); keepFocus('.est-ks'); }}>Показать ориентировочные цены</Button> : undefined} meter={split ? <Stack data={parts.map(([key, label, w]) => ({ key, label, w, part: w / (sum.materials + sum.works) }))} label="Материалы и работы в смете, BYN" cls={x => 'est-' + x.key} /> : undefined} />
          <Kpi label="Цены" value={priced} unit={'из ' + n + ' ' + plural(n, ['позиции', 'позиций', 'позиций'])} tone={all && !(book.on && refM) ? 'ok' : undefined} sub={book.on && refM > 0 ? 'ориентировочно: ' + refM + ' поз.' : (all ? 'все цены заданы' : 'остальные впишите в таблице')} meter={priced > 0 ? <Meter done={priced} total={n} tone={all ? 'ok' : undefined} label={'Цены заданы для ' + priced + ' из ' + n + ' позиций'} /> : undefined} action={phone ? undefined : acts} />
        </KpiStrip>
      )}
      {est.rows.length > 0 && phone && <div className="est-acts">{acts}</div>}
    <RepLayout side={(
      <>
        {deal && (
          <SumCard title="Согласовано заказчиком" pill={<Pill tone="ok">{TIERS.find(t => t.id === deal.tier)?.title}</Pill>}>
            <p className="deal-sum">{fmt(deal.total, 2)} BYN · {dfmt(deal.at)}</p>
            <p className="muted">{deal.drop.length ? 'Заказчик убрал позиций: ' + deal.drop.length + '. Они отмечены в таблицах и не входят в итог.' : 'Заказчик оставил все позиции.'}</p>
            <DealClear p={p} dispatch={dispatch} />
          </SumCard>
        )}
        {deal && payBox}
        <section className="box rep-more rep-client" aria-label="Для заказчика">
          <Fold on={phone} title="Варианты для заказчика" open={still} value={TIERS.find(t => t.id === (deal?.tier ?? 'base'))?.title}><TierSettings p={p} dispatch={dispatch} book={book} onCompare={onCompare} /></Fold>
          <Show3d p={p} dispatch={dispatch} />
          {signed && onReply ? (
            <>
              <Suspense fallback={null}><LiveLink key={p.id} p={p} dispatch={dispatch} onReply={onReply} onShare={onShare} /></Suspense>
              <details className="live-long">
                <summary>Запасная ссылка, работает без сервера</summary>
                <p className="muted">Ответ по ней сам не придёт: заказчику нужно отправить вам готовое сообщение.</p>
                <ShareBlock p={p} kind="estimate" onCode={setCode} onShare={onShare} />
              </details>
            </>
          ) : (
            <>
              <ShareBlock p={p} kind="estimate" onCode={p.sample ? undefined : setCode} onShare={onShare} />
              {ACCOUNT_ON && !p.sample && <p className="muted">Ответ по этой ссылке заказчик отправляет вам сообщением. С аккаунтом согласование приходит в Ampli само. <button type="button" className="link" onClick={() => openAccount('up')}>Создать аккаунт</button> или <button type="button" className="link" onClick={() => openAccount('in')}>войти</button></p>}
              <SignCode p={p} onNew={p.live ? undefined : setCode} />
            </>
          )}
          {shared && onSent && (
            <div className="pass-note ask" role="status">
              <span>Отправили смету? Отметьте это, и Ampli запомнит её сумму и состав.</span>
              <Button size="sm" variant="tonal" onClick={() => { onSent(); setShared(false); }}>Отметить: смета отправлена</Button>
            </div>
          )}
        </section>
        {!deal && payBox}
        <ClientNotes a={a} skip={skip} />
      </>
    )}>
      {est.rows.length > 0 && priced === 0 && (
        <p className="sample est-hint">
          Цены пока не заданы, поэтому материалы в итоге не посчитаны. Впишите цену в строке позиции, она запомнится для следующих смет,{' '}
          <button className="link" type="button" onClick={onShop}>загрузите прайс магазина</button> или включите ориентировочные цены.
        </p>
      )}
      {est.rows.length > 0 && (book.on || refM + refW > 0) && (
        <Fold on={phone} title="Ориентировочные цены" value={book.on ? REGIONS.find(x => x.id === book.region)?.name : 'выключены'}>
        <section className="box est-ref" aria-label="Ориентировочные цены">
          <span className="est-ref-h">
            <label className="est-ref-on">
              <input type="checkbox" checked={book.on} onChange={e => setRef(e.target.checked)} />
              <span>Ориентировочные цены для пустых полей</span>
            </label>
            <Tip label="Откуда цены">Материалы: средние цены интернет-магазинов Беларуси с доставкой по стране, {REF_AT}. Работы: средние расценки с поправкой на место объекта. Ориентировочные цены относятся только к этому проекту и показаны в пустых полях серым числом. Цена, которую вы впишете, важнее и запомнится для всех проектов.</Tip>
          </span>
          <label className="est-ref-where">
            <span>Объект{byAddr ? ' (по адресу)' : ''}</span>
            <select value={book.region} onChange={e => { if (isRegion(e.target.value)) dispatch({ t: 'market', market: { region: e.target.value } }); }}>
              {REGIONS.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
        </section>
        </Fold>
      )}
      {typ > 0 && <p className="have-note">Длина типовая: {typ} {plural(typ, ['группа', 'группы', 'групп'])}. Метры кабеля в смете приблизительные, уточните длину в карточках групп.</p>}
      {have.length > 0 && <p className="have-note">Уже стоит у заказчика и в смету не входит: {have.join(', ')}.</p>}
      <div className={'est-opt' + (pick ? ' pick' : '')}>
      <Fold on={phone} title="Материалы" n={est.rows.length} open={still} value={est.total > 0 ? fmt(est.total, 2) : 'нет цен'}>
      <div className="sec-row">
        <h3 className="sec-t">Спецификация <span className="sec-n">{est.rows.length}</span></h3>
        <Button size="sm" variant={pick ? 'tonal' : 'quiet'} aria-pressed={pick} onClick={() => setPick(!pick)}>{pick ? 'Готово' : marked > 0 ? 'Позиции по выбору заказчика: ' + marked : 'Отметить позиции по выбору заказчика'}</Button>
      </div>
      <DataTable label="Спецификация" className="spec-t" head={<><th>Позиция</th><th className="num">Количество</th><th className="num">Цена, BYN</th><th className="num">Сумма, BYN</th></>} foot={(
        <tr>
          <td className="c-t" colSpan={3}>Материалы{book.markup > 0 && <small className="dt-note">Суммы с наценкой {fmt(book.markup, 0)} %, цены в полях закупочные</small>}</td>
          <td className={'num c-v' + (est.total > 0 ? '' : ' muted')}>{est.total > 0 ? fmt(est.total, 2) + ' BYN' : 'цены не заданы'}</td>
        </tr>
      )}>
        {est.rows.map(({ item, sum, off }, i) => (
          <tr key={i} className={off ? 'ev-off' : undefined}>
            <td className="c-t">{item.name}{item.note && <small className="dt-note">{item.note}</small>}<OptMark name={item.name} p={p} dispatch={dispatch} /></td>
            <td className="num c-m">{item.qty}</td>
            <td className="num c-v">
              <PriceInput label={'Цена: ' + item.name} kind="price" errId={'e-pr-' + i} value={lib.prices[item.name]} placeholder={book.on && book.refPrices[item.name] !== undefined ? String(book.refPrices[item.name]).replace('.', ',') : undefined} onCommit={v => libDispatch({ t: 'price', name: item.name, value: v })} />
            </td>
            <td className={'num c-m' + (sum === null ? ' dt-nil' : '')} data-k="Сумма">{sum === null ? '—' : fmt(sum, 2)}</td>
          </tr>
        ))}
      </DataTable>
      {noPrice > 0 && priced > 0 && <p className="muted">Без цены {noPrice} поз., в итог материалов они не вошли.</p>}
      </Fold>
      <Fold on={phone} title="Работы" value={sum.works > 0 ? fmt(sum.works, 2) : 'нет расценок'}><LaborTable p={p} a={a} dispatch={dispatch} book={book} /></Fold>
      </div>
      {hasChanges(p) && <Fold on={phone} title="Изменения после сметы" value={changesDiff(p, sum.total)}><ChangesCard p={p} a={a} dispatch={dispatch} book={book} onPrint={onPrint} /></Fold>}
    </RepLayout>
    </div>
  );
}
