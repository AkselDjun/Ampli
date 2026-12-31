import type { Project } from '../../core/types';
import type { Part } from '../../core/partdata';
import { partReport } from '../../core/partreport';
import { partSpec, partTotal } from '../../core/partcost';
import { priceBook } from '../../core/refprices';
import { markPrices, tierMarkup } from '../../core/tiers';
import { fmt, fs } from '../../core/format';
import { unitQty } from '../../core/labor';
import { extraSum } from '../../core/changes';
import { useLib } from '../../store/LibContext';
import { usePhotoUrls } from '../PhotoStrip';
import { shotCaption } from './usePartPhotos';

function Money({ p }: { p: Project & { part: Part } }) {
  const { lib } = useLib();
  const extras = (p.extras ?? []).filter(e => e.name.trim());
  const book = priceBook(partSpec(p.part).map(i => i.name), lib.prices, lib.labor, p.market, p.address);
  const est = partTotal(p.part, p.work, markPrices(book.prices, tierMarkup(lib.tiers.markup, p.deal)[0]), book.labor, p.extras ?? []);
  const works = est.work.rows.filter(r => r.qty > 0);
  const cell = (v: number | null | undefined): string => (v === null || v === undefined ? '—' : fmt(v, 2));
  return (
    <>
      <h2>Смета</h2>
      <table>
        <thead><tr><th>Позиция</th><th className="r">Количество</th><th className="r">Сумма, BYN</th></tr></thead>
        <tbody>
          {est.mat.rows.map(({ item, sum }) => <tr key={item.name}><td>{item.name}</td><td className="r">{item.qty}</td><td className="r">{cell(sum)}</td></tr>)}
          {works.map(r => <tr key={r.def.key}><td>{r.def.name}</td><td className="r">{unitQty(r.qty, r.def.unit)}</td><td className="r">{cell(r.sum)}</td></tr>)}
          {extras.map(e => <tr key={e.id}><td>{e.name}</td><td className="r">{unitQty(e.qty, e.unit)}</td><td className="r">{cell(extraSum(e))}</td></tr>)}
        </tbody>
        <tfoot><tr><td colSpan={2}>Итого{est.miss.length ? ', не меньше' : ''}</td><td className="r">{fmt(est.total, 2)}</td></tr></tfoot>
      </table>
      {est.miss.length > 0 && <p className="pd-note">В сумму не вошло. {est.miss.join('. ')}.</p>}
      <p className="pd-note">Розетки, выключатели и светильники выбирает заказчик, в сумму они не входят.</p>
    </>
  );
}

export function PartDocBody({ p }: { p: Project & { part: Part } }) {
  const r = partReport(p);
  const urls = usePhotoUrls(r.photos.flatMap(g => g.list.map(x => x.id)));
  const list = (items: readonly string[]) => <ul>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>;
  return (
    <>
      <p><b>{r.verdict}</b></p>
      {r.fault && <><h2>Неисправность</h2><ul>{r.fault.sym && <li>Что было: {r.fault.sym.toLowerCase()}</li>}<li>Что нашли: {r.fault.found || 'не записано'}</li><li>Что сделали: {r.fault.fix || 'не записано'}</li></ul></>}
      {r.was.length > 0 && <><h2>Что было</h2>{list(r.was)}</>}
      <h2>Что сделано</h2>
      {r.done.length ? list(r.done) : <p>Выполненных работ пока нет.</p>}
      {r.left.length > 0 && <><h2>Осталось сделать</h2>{list(r.left)}</>}
      {r.advice.length > 0 && <><h2>Что рекомендуем</h2><ul>{r.advice.map(x => <li key={x.id}><b>{x.bad ? 'Нарушение. ' : ''}{x.title}{x.where.length ? ' (' + x.where.join(', ') + ')' : ''}{x.why ? '. ' : ''}</b>{x.why}</li>)}</ul></>}
      <h2>Что не проверяли</h2>
      {list(r.unseen)}
      {r.meas.length > 0 && (
        <>
          <h2>Замеры</h2>
          <table>
            <thead><tr><th>№</th><th>Линия</th><th className="r">Изоляция, МОм</th><th className="r">Петля, Ом</th><th className="r">УЗО, мс</th><th>Вывод</th></tr></thead>
            <tbody>{r.meas.map(m => <tr key={m.no}><td>{m.no}</td><td>{m.name}</td><td className="r">{m.ins === undefined ? '—' : fs(m.ins)}</td><td className="r">{m.zs === undefined ? '—' : fs(m.zs)}</td><td className="r">{m.ms === undefined ? '—' : fs(m.ms)}</td><td>{m.note}</td></tr>)}</tbody>
          </table>
        </>
      )}
      {p.part.sum && <Money p={p} />}
      {r.photos.map(g => (
        <div key={g.title}>
          <h2>Фото: {g.title.toLowerCase()}</h2>
          <div className="pd-photos">
            {g.list.map(ph => <figure key={ph.id} className="pd-photo" data-photo-wait={urls[ph.id] === undefined || undefined}>{urls[ph.id] && <img src={urls[ph.id]} alt={shotCaption(ph)} />}<figcaption>{g.title}: {shotCaption(ph)}</figcaption></figure>)}
          </div>
        </div>
      ))}
    </>
  );
}
