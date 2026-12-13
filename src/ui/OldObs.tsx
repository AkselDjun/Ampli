import { useState } from 'react';
import type { ObsLevel, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { OBS_LABEL, OBS_LEVELS, OBS_MAX, OBS_PRESETS, obsCounts } from '../core/oldwire';
import { Button, IconButton } from './kit';
import { Tip } from './common';
import { IconTrash } from './Icons';
import { PhotoStrip } from './PhotoStrip';
import { toastOk } from './toast';
import '../styles/client.css';

export function OldObsList({ p, dispatch }: { p: Project; dispatch: (x: Action) => void }) {
  const list = p.old?.obs ?? [];
  const photos = p.photos ?? [];
  const [text, setText] = useState('');
  const c = obsCounts(list);
  const full = list.length >= OBS_MAX;
  const add = (t: string, lvl: ObsLevel) => {
    if (!t.trim() || full) return;
    dispatch({ t: 'obsAdd', text: t.trim(), lvl });
    toastOk('Замечание добавлено');
  };
  return (
    <section className="obs" aria-labelledby="obs-h">
      <h3 className="sec-t" id="obs-h">Замечания осмотра{list.length ? ' · ' + list.length : ''}<Tip label="О замечаниях">Каждое замечание попадёт в заключение с уровнем опасности, местом и фото.</Tip></h3>
      {list.length > 0 && (
        <p className="obs-sum">
          {OBS_LEVELS.filter(([k]) => c[k]).map(([k]) => <span key={k} className={'obs-lv k-' + k}>{OBS_LABEL[k]}: {c[k]}</span>)}
        </p>
      )}
      <ol className="obs-list">
        {list.map((o, i) => (
          <li key={o.id} className={'obs-it k-' + o.lvl}>
            <div className="obs-row">
              <span className="obs-no">{i + 1}</span>
              <label className="f obs-t">
                <span className="lbl">Что обнаружено</span>
                <input type="text" maxLength={300} value={o.text} onChange={e => dispatch({ t: 'obsSet', id: o.id, field: 'text', value: e.target.value })} />
              </label>
              <IconButton label={'Удалить замечание ' + (i + 1)} onClick={() => { dispatch({ t: 'obsDel', id: o.id }); toastOk('Замечание удалено'); }}><IconTrash /></IconButton>
            </div>
            <div className="obs-row2">
              <label className="f">
                <span className="lbl">Опасность</span>
                <select value={o.lvl} onChange={e => dispatch({ t: 'obsSet', id: o.id, field: 'lvl', value: e.target.value })}>
                  {OBS_LEVELS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
              <label className="f">
                <span className="lbl">Где</span>
                <input type="text" maxLength={60} placeholder="Например, кухня, коробка у двери" value={o.where} onChange={e => dispatch({ t: 'obsSet', id: o.id, field: 'where', value: e.target.value })} />
              </label>
            </div>
            <p className="obs-hint">{OBS_LEVELS.find(x => x[0] === o.lvl)?.[2]}</p>
            <PhotoStrip
              name={'obs-' + o.id}
              line={o.id}
              tags={['old']}
              total={photos.length}
              photos={photos.filter(ph => ph.tag === 'old' && ph.line === o.id)}
              onAdd={photo => dispatch({ t: 'photoAdd', photo })}
              onDel={id => dispatch({ t: 'photoDel', id })}
              onNote={(id, value) => dispatch({ t: 'photoNote', id, value })}
            />
          </li>
        ))}
      </ol>
      {full ? <p className="muted">Это предел: {OBS_MAX} замечаний.</p> : (
        <>
          <div className="obs-add">
            <label className="f">
              <span className="lbl">Своё замечание</span>
              <input type="text" maxLength={300} value={text} placeholder="Что увидели" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(text, 'fix'); setText(''); } }} />
            </label>
            <Button disabled={!text.trim()} onClick={() => { add(text, 'fix'); setText(''); }}>Добавить</Button>
          </div>
          <div className="obs-pre" role="group" aria-label="Частые замечания">
            {OBS_PRESETS.filter(([t]) => !list.some(o => o.text === t)).map(([t, lvl]) => (
              <button key={t} type="button" className={'chip obs-chip k-' + lvl} onClick={() => add(t, lvl)}>+ {t}</button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
