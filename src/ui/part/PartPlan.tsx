import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Project } from '../../core/types';
import type { Part, PartTier } from '../../core/partdata';
import type { WorkKey } from '../../core/labor';
import type { Action } from '../../store/reducer';
import { PART_TIERS, applyTier, compareTiers, isStale, tierChanges, untier } from '../../core/partoptions';
import type { TierView } from '../../core/partoptions';
import { partSpec, partTotal } from '../../core/partcost';
import { needsOf } from '../../core/partcheck';
import { REF_AT, priceBook } from '../../core/refprices';
import { markPrices, tierMarkup } from '../../core/tiers';
import { REGIONS, isRegion } from '../../core/market';
import { fmt, plural } from '../../core/format';
import { useLib } from '../../store/LibContext';
import { Button, DataTable, cx } from '../kit';
import { Tip } from '../common';
import { Empty } from '../fields';
import { PriceInput } from '../PriceInput';
import { WorksTable } from '../Labor';
import { ExtrasTable } from '../report/ExtrasTable';
import { Fold } from '../report/Fold';
import { BP, useMedia } from '../media';
import { Mark, PartFoot } from './bits';
import type { EditPart } from './usePart';
import '../../styles/client.css';
import '../../styles/partplan.css';
import '../../styles/part.css';
import '../../styles/report.css';

const HINTS: Partial<Record<WorkKey, string>> = {
  demolish: 'точки, которые снимаем, меняем или переносим',
  module: 'модули новых и заменённых аппаратов',
  chase: 'длина новых линий и кабеля до новых точек при скрытой прокладке',
  cable: 'новые линии и кабель до новых точек, без запаса',
  box: 'впишите, если нужны новые коробки',
  socket: 'новые, перенесённые и заменённые розетки',
  switch: 'новые, перенесённые и заменённые выключатели',
  light: 'новые, перенесённые и заменённые светильники',
  visit: 'впишите количество выездов'
};

const money = (v: number): string => (v > 0 ? fmt(v, v < 1000 ? 2 : 0) : '—');
const names = (list: string[]): string => (list.length > 2 ? list.slice(0, 2).join(', ') + ' и ещё ' + (list.length - 2) : list.join(', '));
const titleOf = (id: PartTier): string => PART_TIERS.find(t => t.id === id)?.title ?? '';

const ROWS: readonly [string, (v: TierView) => ReactNode][] = [
  ['Новые линии', v => (v.fresh.length ? names(v.fresh) : 'нет')],
  ['Старый алюминий', v => (v.old.length ? <span className="pp-warn">остаётся: {names(v.old)}</span> : 'нет среди известных')],
  ['Линии без PE', v => (v.noPe.length ? <span className="pp-warn">{names(v.noPe)}</span> : 'нет среди известных')],
  ['Щиток', v => (v.swap ? 'новый, ' + (v.box ?? '?') + ' мод.' : 'прежний')],
  ['Свободно модулей', v => (v.free === undefined ? 'неизвестно' : v.free < 0 ? <span className="pp-warn">не хватает {-v.free}</span> : String(v.free))],
  ['Штробы, м', v => String(v.chase)],
  ['Нарушения', v => (v.left.length ? <span className="pp-bad">осталось {v.left.length}</span> : 'нет')]
];

function why(a: TierView, b: TierView): string {
  const diff = b.total - a.total;
  const gone = a.old.filter(x => !b.old.includes(x));
  const pe = a.noPe.filter(x => !b.noPe.includes(x));
  const got = [
    gone.length ? 'без старого алюминия: ' + names(gone) : '',
    pe.length ? 'с заземлением: ' + names(pe) : ''
  ].filter(Boolean);
  if (b.same) return 'Совпадает с вариантом «' + titleOf(b.same) + '»: менять старый кабель здесь не нужно или о нём мало данных.';
  return (diff > 0 ? 'На ' + fmt(diff, 0) + ' BYN дороже минимума. ' : '') + (got.length ? 'Линии станут ' + got.join(', ') + '.' : b.hint + '.');
}

export function PartPlan({ p, dispatch, onEdit, onLine, onSteps, next }: { p: Project & { part: Part }; dispatch: (a: Action) => void; onEdit: EditPart; onLine: (id: string) => void; onSteps: () => void; next: ReactNode }) {
  const { part } = p;
  const { lib, dispatch: libDispatch } = useLib();
  const phone = useMedia(BP.tablet);
  const narrow = !useMedia(BP.desktop);
  const [look, setLook] = useState<PartTier>(part.tier ?? 'opt');
  const extras = useMemo(() => p.extras ?? [], [p.extras]);
  const base = useMemo(() => untier(part), [part]);
  const book = useMemo(() => {
    const all = new Set(partSpec(part).map(i => i.name));
    PART_TIERS.forEach(t => partSpec(applyTier(base, t.id)).forEach(i => all.add(i.name)));
    return priceBook(all, lib.prices, lib.labor, p.market, p.address);
  }, [part, base, lib.prices, lib.labor, p.market, p.address]);
  const markup = tierMarkup(lib.tiers.markup, p.deal)[0];
  const sale = useMemo(() => markPrices(book.prices, markup), [book, markup]);
  const views = useMemo(() => compareTiers(base, q => partTotal(q, p.work, sale, book.labor, extras).total), [base, p.work, sale, book.labor, extras]);
  const stale = useMemo(() => isStale(part), [part]);
  if (!part.lines.length && !part.panel.swap && !part.points.length) return <Empty>Сначала отметьте, что меняем: линию, точки или щиток.</Empty>;
  const view = views.find(v => v.id === look) ?? views[1];
  const mine = part.tier === look && !stale;
  const cur = mine ? part : view.part;
  const est = partTotal(cur, p.work, sale, book.labor, extras);
  const needs = needsOf(cur);
  const noPrice = est.mat.rows.filter(r => r.price === null).length;
  const approx = book.on && est.mat.rows.some(r => book.refPrices[r.item.name] !== undefined);
  const manual = Object.keys(p.work ?? {}).length > 0;
  const choose = () => {
    onEdit(q => applyTier(q, look), 'Выбран вариант «' + titleOf(look) + '»');
  };
  const changes = tierChanges(cur);
  const about = (
    <section className="box" aria-labelledby="ppWhy">
      <div className="box-h"><h2 id="ppWhy">{titleOf(look)}</h2></div>
      <div className="pw-b">
        <p>{look === 'min' ? view.hint + '.' : why(views[0], view)}</p>
        {view.left.length > 0 && <><h3>Останется нарушение</h3><ul className="pw-needs">{view.left.map(t => <li key={t}><Mark k="bad" /><span>{t}</span></li>)}</ul></>}
        {needs.length > 0 && (
          <>
            <h3>Нужно проверить</h3>
            <ul className="pw-needs">{needs.slice(0, 4).map(n => <li key={n.text}><Mark k="check" /><span>{n.text[0].toUpperCase() + n.text.slice(1)}{n.where.length > 0 && <small>{n.where.join(', ')}</small>}</span></li>)}</ul>
            <p className="pw-foot-n">Пока это неизвестно, расчёт предварительный.</p>
          </>
        )}
        {changes.length > 0 && (
          <>
            <h3>Вариант меняет</h3>
            {changes.some(x => x.line) && <div className="pw-row">{changes.map(x => x.line && <Button key={x.line} size="sm" onClick={() => onLine(x.line as string)}>{x.name}</Button>)}</div>}
            {changes.some(x => !x.line) && <p>{changes.filter(x => !x.line).map(x => x.name).join(', ')}</p>}
          </>
        )}
      </div>
    </section>
  );
  return (
    <div className="pw-cols pp">
      <div className="pw-main">
        {next && <div className="pp-note" role="note"><span>Не всё вписано, поэтому сравнение предварительное.</span>{next}</div>}
        {part.tier && stale && <div className="pp-note" role="note"><span>После выбора варианта «{titleOf(part.tier)}» вы меняли данные.</span><Button size="sm" variant="tonal" onClick={() => { setLook(part.tier as PartTier); onEdit(q => (q.tier ? applyTier(q, q.tier) : q), 'Вариант пересчитан'); }}>Пересчитать</Button></div>}
        <section className="box" aria-labelledby="ppCmp">
          <div className="box-h"><h2 id="ppCmp">Три варианта</h2><Tip label="О вариантах">«Минимум» убирает нарушения и оставляет старый кабель. «Оптимально» меняет старый кабель там, где уже работаем. «С запасом» добавляет защиту остальных линий, реле напряжения, УЗИП и 20 % свободных мест в щитке. То, что вы выбрали сами, есть в каждом варианте.</Tip></div>
          <div className="pp-wrap" role="region" aria-label="Сравнение вариантов">
            <table className="pp-t">
              <thead>
                <tr>
                  <td />
                  {views.map(v => (
                    <th key={v.id} scope="col" data-on={v.id === look || undefined}>
                      <button type="button" aria-pressed={v.id === look} onClick={() => setLook(v.id)}>{v.title}{part.tier === v.id && !stale ? <small className="on">выбран</small> : !part.tier && v.id === 'opt' && <small>рекомендуем</small>}</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="pp-sum"><th scope="row">Итого, BYN</th>{views.map(v => <td key={v.id} data-on={v.id === look || undefined}>{money(v.total)}</td>)}</tr>
                {(['materials', 'works'] as const).map(k => <tr key={k}><th scope="row">{k === 'materials' ? 'Материалы' : 'Работы'}</th>{views.map(v => <td key={v.id} data-on={v.id === look || undefined} className="num">{money(partTotal(v.part, p.work, sale, book.labor, extras)[k])}</td>)}</tr>)}
                {ROWS.map(([title, cell]) => <tr key={title}><th scope="row">{title}</th>{views.map(v => <td key={v.id} data-on={v.id === look || undefined}>{cell(v)}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
        </section>
        {narrow && about}
        <section className="box" aria-labelledby="ppEst">
          <div className="box-h"><h2 id="ppEst">Смета: {titleOf(look).toLowerCase()}</h2><b className="num pp-total">{est.total > 0 ? (est.miss.length ? 'от ' : '') + fmt(est.total, 2) + ' BYN' : 'цены не заданы'}</b></div>
          <div className="pw-b">
            {est.miss.length > 0 && <p className="pw-draft pp-miss"><b>В сумму не вошло.</b> {est.miss.join('. ')}.</p>}
            <div className="pp-ref">
              <label className="pw-tick"><input type="checkbox" checked={book.on} onChange={e => dispatch({ t: 'market', market: { ref: e.target.checked ? true : undefined } })} /><span>Ориентировочные цены для пустых полей</span></label>
              <label className="pp-where"><span>Объект</span>
                <select value={book.region} onChange={e => { if (isRegion(e.target.value)) dispatch({ t: 'market', market: { region: e.target.value } }); }}>
                  {REGIONS.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </label>
            </div>
            <Fold on={phone} title="Материалы" n={est.mat.rows.length} value={money(est.materials)}>
              {!phone && <h3 className="sec-t">Материалы</h3>}
              {est.mat.rows.length ? (
                <DataTable label="Материалы" className="spec-t" head={<><th>Позиция</th><th className="num">Количество</th><th className="num">Цена, BYN</th><th className="num">Сумма, BYN</th></>}>
                  {est.mat.rows.map(({ item, sum }, i) => (
                    <tr key={item.name}>
                      <td className="c-t">{item.name}{item.note && <small className="dt-note">{item.note}</small>}</td>
                      <td className="num c-m">{item.qty}</td>
                      <td className="num c-v"><PriceInput label={'Цена: ' + item.name} kind="price" errId={'pp-pr-' + i} value={lib.prices[item.name]} placeholder={book.on && book.refPrices[item.name] !== undefined ? String(book.refPrices[item.name]).replace('.', ',') : undefined} onCommit={v => libDispatch({ t: 'price', name: item.name, value: v })} /></td>
                      <td className={cx('num', 'c-m', sum === null && 'dt-nil')} data-k="Сумма">{sum === null ? '—' : fmt(sum, 2)}</td>
                    </tr>
                  ))}
                </DataTable>
              ) : <p className="muted">Новых материалов нет.</p>}
              <p className="pw-foot-n">{noPrice > 0 ? 'Без цены: ' + noPrice + ' ' + plural(noPrice, ['позиция', 'позиции', 'позиций']) + '. ' : ''}{approx ? 'Серые цены ориентировочные, ' + REF_AT + '. ' : ''}Розетки, выключатели и светильники выбирает заказчик, в материалы они не входят.</p>
            </Fold>
            <Fold on={phone} title="Работы" value={money(est.work.total)}>
              <WorksTable le={est.work} hints={HINTS} walls={part.net.walls} onWalls={walls => onEdit(q => ({ ...q, net: { ...q.net, walls } }))} show={r => r.qty > 0 || r.def.key === 'box' || r.def.key === 'visit'} dispatch={dispatch} book={book} />
              {manual && <p className="pw-foot-n">Количество, вписанное вручную, одинаково во всех вариантах.</p>}
            </Fold>
            <Fold on={phone} title="Непредвиденное" n={extras.length} value={est.extra > 0 ? money(est.extra) : undefined}>
              {!phone && <h3 className="sec-t">Непредвиденное</h3>}
              <p className="muted">Работы, которые выяснились на месте. Они входят в сумму каждого варианта.</p>
              <ExtrasTable extras={extras} dispatch={dispatch} />
            </Fold>
          </div>
        </section>
      </div>
      {!narrow && <aside className="pw-side" aria-label="О варианте">{about}</aside>}
      <PartFoot note={<>{titleOf(look)}: <b className="num">{money(est.total)}</b> BYN</>}>{mine ? <Button variant="primary" onClick={onSteps}>К порядку работ</Button> : <Button variant="primary" onClick={choose}>Выбрать «{titleOf(look)}»</Button>}</PartFoot>
    </div>
  );
}
