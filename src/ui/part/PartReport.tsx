import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { Calc, Project } from '../../core/types';
import type { Part } from '../../core/partdata';
import type { PartReport as Report } from '../../core/partreport';
import { partReport } from '../../core/partreport';
import { fs } from '../../core/format';
import type { PrintMode } from '../WorkSheet';
import { Button } from '../kit';
import { IconPrint } from '../Icons';
import { PdfAct } from '../PdfAct';
import { usePhotoUrls } from '../PhotoStrip';
import { Mark } from './bits';
import { NoteList } from './NoteList';
import { shotCaption } from './usePartPhotos';
import type { EditPart } from './usePart';
import '../../styles/partsteps.css';
import '../../styles/part.css';

const Box = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => <section className="box" aria-labelledby={id}><div className="box-h"><h2 id={id}>{title}</h2></div><div className="pw-b">{children}</div></section>;
const List = ({ items }: { items: readonly string[] }) => <ul className="pr-list">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>;

function Photos({ r }: { r: Report }) {
  const all = r.photos.flatMap(g => g.list);
  const urls = usePhotoUrls(all.map(x => x.id));
  return (
    <div className="pr-photos">
      {r.photos.map(g => (
        <div key={g.title}>
          <h3>{g.title}</h3>
          <div>{g.list.map(ph => <figure key={ph.id}>{urls[ph.id] ? <img src={urls[ph.id]} alt={g.title + ': ' + shotCaption(ph)} /> : <span className="ps-no" />}<figcaption>{shotCaption(ph)}</figcaption></figure>)}</div>
        </div>
      ))}
    </div>
  );
}

export function PartReport({ p, a, onEdit, onPrint, onSteps }: { p: Project & { part: Part }; a: Calc; onEdit: EditPart; onPrint: (m: PrintMode) => void; onSteps: () => void }) {
  const r = useMemo(() => partReport(p), [p]);
  return (
    <div className="pw-cols pr">
      <div className="pw-main">
        <div className="pr-top" data-tone={r.tone}>
          <Mark k={r.tone === 'warn' ? 'check' : r.tone} />
          <p>{r.verdict}</p>
          {!r.ready && <Button size="sm" onClick={onSteps}>К порядку работ</Button>}
        </div>
        {r.fault && (r.fault.sym || r.fault.found || r.fault.fix) && (
          <Box id="prFault" title="Неисправность">
            <dl className="pr-dl">
              {r.fault.sym && <><dt>Что было</dt><dd>{r.fault.sym}</dd></>}
              <dt>Что нашли</dt><dd>{r.fault.found || 'Не записано'}</dd>
              <dt>Что сделали</dt><dd>{r.fault.fix || 'Не записано'}</dd>
            </dl>
          </Box>
        )}
        <Box id="prDone" title="Что сделано">
          {r.done.length ? <List items={r.done} /> : <p className="muted">Выполненных работ пока нет.</p>}
          {r.left.length > 0 && <><h3>Осталось сделать</h3><List items={r.left} /></>}
        </Box>
        {r.was.length > 0 && <Box id="prWas" title="Что было"><List items={r.was} /></Box>}
        <Box id="prAdv" title="Что рекомендуем">
          {r.advice.filter(x => x.why).length > 0 && (
            <ul className="pw-rows">
              {r.advice.filter(x => x.why).map(x => <li key={x.id} className="pw-chk"><Mark k={x.bad ? 'bad' : 'adv'} /><div className="pw-chk-t"><b>{x.title}</b>{x.where.length > 0 && <small>{x.where.join(', ')}</small>}<span>{x.why}</span></div></li>)}
            </ul>
          )}
          <NoteList p={p.part} at="adv" label="Своя рекомендация" hint="Заказчик увидит её в отчёте" onEdit={onEdit} />
        </Box>
        <Box id="prUn" title="Что не проверяли"><List items={r.unseen} /></Box>
        {r.meas.length > 0 && (
          <Box id="prMeas" title="Замеры">
            <ul className="pr-meas">
              {r.meas.map(m => <li key={m.no}><Mark k={m.ok === null ? 'check' : m.ok ? 'ok' : 'bad'} /><span><b>{m.no} {m.name}</b><small className="num">{[m.ins === undefined ? '' : 'изоляция ' + fs(m.ins) + ' МОм', m.zs === undefined ? '' : 'петля ' + fs(m.zs) + ' Ом', m.ms === undefined ? '' : 'УЗО ' + fs(m.ms) + ' мс'].filter(Boolean).join(', ')}</small><small>{m.note}</small></span></li>)}
            </ul>
          </Box>
        )}
        {r.photos.length > 0 && <Box id="prPh" title="Фото"><Photos r={r} /></Box>}
      </div>
      <aside className="pw-side" aria-label="Отправить отчёт">
        <Box id="prSend" title="Отчёт заказчику">
          <label className="pw-tick"><input type="checkbox" checked={!!p.part.sum} onChange={e => onEdit(q => ({ ...q, sum: e.target.checked || undefined }))} /><span>Добавить смету</span></label>
          <p className="pw-foot-n">Отчёт собирается из ваших отметок и фото. Неотмеченные шаги попадут в «Осталось сделать».</p>
          <Button onClick={() => onPrint('part')}><IconPrint />Напечатать</Button>
        </Box>
      </aside>
      <div className="pw-foot" role="group" aria-label="Главное действие"><PdfAct p={p} a={a} modes={['part']} primary onPrint={onPrint} /></div>
    </div>
  );
}
