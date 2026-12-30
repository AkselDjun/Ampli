import { useEffect, useRef, useState } from 'react';
import type { Part, PartDevKind } from '../../core/partdata';
import { DEV_IN, DEV_MODS, PART_MAX } from '../../core/partdata';
import type { SeenDev } from '../../core/panelread';
import { addSeen } from '../../core/panelread';
import { KIND_NAME } from '../../core/partpanel';
import { plural } from '../../core/format';
import { IconCamera, IconTrash } from '../Icons';
import { Button, IconButton } from '../kit';
import { keepFocus } from '../keepFocus';
import { NeedNet } from '../NeedNet';
import { panelNetReady } from '../ocrCache';
import { isOnline } from '../online';
import { dismissToast, toastBack } from '../toast';
import { canReadPanel, readPanel } from './panelReader';
import { ShotButton } from './ShotButton';
import type { EditPart } from './usePart';
import '../../styles/panelread.css';
import '../../styles/part.css';

type Row = SeenDev & { key: number };
type State = { st: 'run'; share: number } | { st: 'bad'; why: 'none' | 'net' | 'fail' } | { st: 'done'; rows: Row[] };

const KINDS: readonly PartDevKind[] = ['mcb', 'rcbo', 'rcd', 'in', 'vr', 'spd', 'other'];
const LEAKY: readonly PartDevKind[] = ['rcd', 'rcbo'];
const RATED: readonly PartDevKind[] = ['mcb', 'rcbo', 'rcd', 'in'];
const WHY = {
  none: 'На этом снимке номиналы не прочитались. Снимите один ряд ближе, прямо и без бликов.',
  net: 'Чтение снимков загружается один раз, для этого нужна связь.',
  fail: 'Не получилось прочитать снимок. Попробуйте ещё раз или впишите аппараты кнопками ниже.'
};
const devs = (n: number): string => n + ' ' + plural(n, ['аппарат', 'аппарата', 'аппаратов']);

export function PanelRead({ p, file, onEdit, onRetake, onClose }: { p: Part; file: File; onEdit: EditPart; onRetake: (f: FileList | null) => Promise<void>; onClose: () => void }) {
  const [state, setState] = useState<State>({ st: 'run', share: 0 });
  const [go, setGo] = useState(0);
  const head = useRef<HTMLHeadingElement>(null);

  const show = (img: HTMLImageElement | null) => {
    if (!img) return;
    const url = URL.createObjectURL(file);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (!canReadPanel()) return;
    const stop = new AbortController();
    const put = (s: State) => { if (!stop.signal.aborted) setState(s); };
    readPanel(file, share => put({ st: 'run', share }), stop.signal).then(
      seen => put(seen.length ? { st: 'done', rows: seen.map((d, key) => ({ ...d, key })) } : { st: 'bad', why: 'none' }),
      async () => put({ st: 'bad', why: !isOnline() && !(await panelNetReady()) ? 'net' : 'fail' })
    );
    return () => stop.abort();
  }, [file, go]);

  if (!canReadPanel()) return null;
  const rows = state.st === 'done' ? state.rows : [];
  const blind = rows.filter(d => RATED.includes(d.kind) && d.In === undefined).length;
  const own = p.devs.filter(d => d.kind !== 'in').length;
  const room = PART_MAX.devs - p.devs.length;
  const change = (key: number, v: Partial<SeenDev>) => setState({ st: 'done', rows: rows.map(d => (d.key === key ? { ...d, ...v } : d)) });
  const drop = (key: number, of: string) => {
    const gone = rows.find(d => d.key === key);
    if (!gone) return;
    setState({ st: 'done', rows: rows.filter(d => d.key !== key) });
    head.current?.focus();
    toastBack('Удалён из списка: ' + of, () => setState(now => (now.st === 'done' && !now.rows.some(d => d.key === key) ? { st: 'done', rows: [...now.rows, gone].sort((a, b) => a.key - b.key) } : now)));
  };
  const close = () => {
    onClose();
    keepFocus('#pwDin');
  };
  const add = () => {
    onEdit(q => addSeen(q, rows), 'Добавлено с фото: ' + devs(rows.length));
    close();
  };
  const again = <ShotButton className="btn" testId="pw-read-shot" onFiles={onRetake}><IconCamera />Снять ближе</ShotButton>;
  return (
    <section className="box pnr" aria-labelledby="prHead">
      <div className="box-h">
        <h2 id="prHead" ref={head} tabIndex={-1}>Аппараты с фото</h2>
        {state.st === 'done' && <span className="pnr-draft">Черновик</span>}
      </div>
      <div className="pw-b">
        <div className="pnr-shot">
          <img ref={show} alt="Снимок щитка" />
          {rows.map((d, i) => <span key={d.key} className="pnr-dot num" aria-hidden="true" data-blind={RATED.includes(d.kind) && d.In === undefined ? '' : undefined} style={{ left: d.x * 100 + '%', top: d.y * 100 + '%' }}>{i + 1}</span>)}
        </div>
        <p role="status">
          {state.st === 'run' && (state.share ? 'Читаем номиналы…' : 'Готовим чтение. В первый раз загрузится около 13 МБ.')}
          {state.st === 'bad' && WHY[state.why]}
          {state.st === 'done' && (rows.length ? 'Нашли ' + devs(rows.length) + (blind ? ', у ' + blind + ' номинал не видно' : '') + '. Сверьте каждый со щитком и исправьте.' : 'Все аппараты удалены из списка.')}
        </p>
        {state.st === 'run' && (
          <>
            <progress className="pnr-bar" max={1} value={state.share} aria-label="Чтение снимка щитка" />
            <div className="pw-row"><Button onClick={close}>Остановить</Button></div>
          </>
        )}
        {state.st === 'bad' && (
          <>
            {state.why === 'net' && <NeedNet>Фото сохранено. Аппараты можно вписать кнопками ниже.</NeedNet>}
            <div className="pw-row">
              {state.why === 'none' ? again : <Button onClick={() => { setState({ st: 'run', share: 0 }); setGo(go + 1); }}>Прочитать ещё раз</Button>}
              <Button variant="ghost" onClick={close}>Закрыть</Button>
            </div>
          </>
        )}
        {rows.length > 0 && (
          <ol className="pnr-list" aria-label="Аппараты со снимка">
            {rows.map((d, i) => {
              const of = 'аппарат ' + (i + 1);
              const rated = RATED.includes(d.kind);
              return (
                <li key={d.key} data-blind={rated && d.In === undefined ? '' : undefined}>
                  <span className="pnr-n num" aria-hidden="true">{i + 1}</span>
                  <select aria-label={'Вид, ' + of} value={d.kind} onChange={e => {
                    const kind = e.target.value as PartDevKind;
                    change(d.key, { kind, mod: DEV_MODS[kind], ma: LEAKY.includes(kind) ? d.ma ?? 30 : undefined, ...(RATED.includes(kind) ? {} : { In: undefined, curve: undefined }) });
                  }}>
                    {KINDS.map(k => <option key={k} value={k}>{KIND_NAME[k]}</option>)}
                  </select>
                  {rated && (
                    <select className="num" aria-label={'Номинал, ' + of} value={d.In ?? 0} onChange={e => change(d.key, { In: Number(e.target.value) || undefined })}>
                      <option value={0}>Не видно</option>
                      {DEV_IN.map(n => <option key={n} value={n}>{(d.kind === 'rcd' ? '' : d.curve ?? '') + n + ' А'}</option>)}
                    </select>
                  )}
                  {LEAKY.includes(d.kind) && (
                    <select className="num" aria-label={'Утечка, ' + of} value={d.ma} onChange={e => change(d.key, { ma: Number(e.target.value) })}>
                      {[10, 30, 100, 300].map(n => <option key={n} value={n}>{n + ' мА'}</option>)}
                    </select>
                  )}
                  <IconButton className="pnr-x" label={'Удалить ' + of} onClick={() => drop(d.key, of)}><IconTrash /></IconButton>
                </li>
              );
            })}
          </ol>
        )}
        {state.st === 'done' && (
          <>
            {rows.length > 0 && own > 0 && <p className="muted">В щитке уже вписано: {devs(own)}. Новые добавятся к ним, поэтому один ряд дважды не добавляйте.</p>}
            {rows.length > room && <p className="muted">В щиток поместится ещё {devs(Math.max(0, room))}, удалите лишние.</p>}
            <div className="pw-row">
              {rows.length > 0 && <Button variant="primary" disabled={rows.length > room} onClick={add}>Всё верно, добавить {rows.length}</Button>}
              {again}
              <Button variant="ghost" onClick={() => { dismissToast(); close(); }}>Не добавлять</Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
