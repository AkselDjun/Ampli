import { useState } from 'react';
import type { MouseEvent } from 'react';
import type { Photo } from '../../core/types';
import type { Part, PartAct, PartPointKind } from '../../core/partdata';
import { addPoint, confirmPoints, delPoint, patchPoint, roomLines } from '../../core/partedit';
import { lineName } from '../../core/partcheck';
import { lineNo } from '../../core/partpanel';
import { DoneFoot, Sheet } from '../common';
import { Button, cx } from '../kit';
import { usePhotoUrls } from '../PhotoStrip';
import { ACT, ActTag, Picks } from './bits';
import { KIND } from './kinds';
import type { EditPart } from './usePart';

const KINDS: readonly (readonly [PartPointKind, string])[] = [['s', KIND.s.one], ['w', KIND.w.one], ['l', KIND.l.one], ['o', KIND.o.one]];
const ACTS: readonly (readonly [PartAct, string])[] = (['keep', 'swap', 'move', 'off', 'new'] as const).map(a => [a, ACT[a].sign + ' ' + ACT[a].name] as const);

export function PhotoPoints({ p, zone, photo, onEdit, onDelPhoto, onClose }: { p: Part; zone: string; photo: Photo; onEdit: EditPart; onDelPhoto: () => void; onClose: () => void }) {
  const lines = roomLines(p, zone);
  const [k, setK] = useState<PartPointKind>('s');
  const [act, setAct] = useState<PartAct>(p.scen === 'add' || p.scen === 'power' ? 'new' : 'keep');
  const [line, setLine] = useState(lines.find(l => l.type === 'socket')?.id ?? lines[0]?.id ?? '');
  const [tune, setTune] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const url = usePhotoUrls([photo.id])[photo.id];
  const pts = p.points.filter(q => q.photo === photo.id);
  const cur = pts.find(q => q.id === sel);
  const put = (x: number, y: number) => onEdit(q => addPoint(q, { zone, k, act, ...(line ? { line } : {}), photo: photo.id, x, y }));
  const tap = (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) {
      put(500, 500);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    setSel(null);
    put(Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000));
  };
  const brush = KIND[k].many.toLowerCase() + ', ' + ACT[act].name.toLowerCase() + (line ? ', линия ' + lineNo(p, line) : '');
  const drafts = pts.filter(q => q.sure === 'no').length;
  return (
    <Sheet
      open
      onClose={onClose}
      kind="screen"
      title={'Точки на фото: ' + zone}
      footer={drafts ? <Button variant="primary" className="pw-wide" onClick={() => onEdit(q => confirmPoints(q, zone), 'Точки подтверждены')}>Подтвердить точки</Button> : <DoneFoot onDone={onClose} status={'Точек на фото: ' + pts.length} />}
    >
      <div className="pw-photo">
        <div className="pw-brush">
          <p><b>Нажмите на фото, где стоит точка.</b> <span>Ставим: {brush}.</span></p>
          <Button size="sm" variant="ghost" aria-expanded={tune} onClick={() => setTune(v => !v)}>{tune ? 'Свернуть' : 'Изменить'}</Button>
        </div>
        {tune && (
          <div className="pw-tune">
            <Picks label="Что ставим" value={k} items={KINDS} onPick={setK} />
            <Picks label="Статус" value={act} items={ACTS} onPick={setAct} />
            {lines.length > 0 && <Picks<string> chips label="Линия" value={line} items={[...lines.map((l): readonly [string, string] => [l.id, lineNo(p, l.id) + ' ' + lineName(l)]), ['', 'Не знаю']]} onPick={setLine} />}
          </div>
        )}
        <div className="pw-shot">
          {url ? <img src={url} alt={'Фото помещения: ' + zone} draggable={false} /> : <span className="pw-shot-no">{url === '' ? 'Фото не открылось. Точки сохранены' : 'Фото открывается'}</span>}
          <button type="button" className="pw-hit" aria-label="Поставить точку на фото" onClick={tap} />
          {pts.map((q, i) => (
            <button key={q.id} type="button" className={cx('pw-pt', q.sure === 'no' && 'draft')} data-act={q.act} style={{ left: (q.x ?? 500) / 10 + '%', top: (q.y ?? 500) / 10 + '%' }} aria-pressed={q.id === sel} aria-label={'Точка ' + (i + 1) + ': ' + KIND[q.k].one + ', ' + ACT[q.act].name} onClick={() => setSel(s => (s === q.id ? null : q.id))}>
              <span aria-hidden="true">{ACT[q.act].sign}</span>{i + 1}
            </button>
          ))}
        </div>
        {cur && (
          <section className="pw-sec" aria-label="Выбранная точка">
            <div className="pw-line-act"><h3>Точка {pts.indexOf(cur) + 1}</h3><ActTag act={cur.act} /></div>
            <Picks label="Что это" value={cur.k} items={KINDS} onPick={v => onEdit(q => patchPoint(q, cur.id, { k: v }))} />
            <Picks label="Статус" value={cur.act} items={ACTS} onPick={v => onEdit(q => patchPoint(q, cur.id, { act: v }))} />
            {lines.length > 0 && <Picks<string> chips label="Линия" value={cur.line ?? ''} items={[...lines.map((l): readonly [string, string] => [l.id, lineNo(p, l.id) + ' ' + lineName(l)]), ['', 'Не знаю']]} onPick={v => onEdit(q => patchPoint(q, cur.id, { line: v || undefined }))} />}
            <Button variant="danger" size="sm" onClick={() => { setSel(null); onEdit(q => delPoint(q, cur.id), 'Точка удалена'); }}>Удалить точку</Button>
          </section>
        )}
        <Button variant="quiet" size="sm" onClick={onDelPhoto}>Удалить фото</Button>
      </div>
    </Sheet>
  );
}
