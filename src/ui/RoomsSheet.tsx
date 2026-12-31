import { useId, useMemo, useState } from 'react';
import type { Project, RoomApp } from '../core/types';
import { PRESETS } from '../core/norms';
import { ROOM_PRESETS, assemble, makeRoom } from '../core/rooms';
import { nid } from '../core/ids';
import { plural } from '../core/format';
import type { Action } from '../store/reducer';
import { toastBack } from './toast';
import { ArmButton, Err, Sheet, errAttrs } from './common';
import { TEXT_MAX, asLabel, fieldErr } from '../core/limits';
import { IconClose, IconSearch, IconTrash, IconPlus } from './Icons';
import { Button, IconButton } from './kit';
import { AddChips, Empty } from './fields';
import { parseRooms } from '../core/roomtext';

const tagOf = (tags: string): RoomApp['tag'] => (tags.includes('l') ? 'l' : (tags.includes('p') && !tags.includes('s') ? 'p' : 's'));
const PICK_GROUPS: [RoomApp['tag'], string][] = [['l', 'Свет'], ['s', 'Розетки'], ['p', 'Мощные приборы']];
const norm = (t: string): string => t.toLowerCase().replace(/ё/g, 'е').trim();

function PresetPicker({ room, onPick }: { room: string; onPick: (name: string, w: number, tag: RoomApp['tag']) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const id = useId();
  const hit = PRESETS.filter(pr => !norm(q) || norm(pr[0]).includes(norm(q)));
  return (
    <>
      <Button aria-expanded={open} aria-controls={id} onClick={() => { setOpen(!open); setQ(''); }}><IconPlus />Прибор из списка</Button>
      {open && (
        <div className="pick" id={id}>
          <div className="search">
            <IconSearch />
            <input type="search" autoFocus aria-label={'Найти прибор для комнаты ' + room} placeholder="Найти прибор" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } }} />
          </div>
          <div className="pick-list">
            {PICK_GROUPS.map(([tag, title]) => {
              const items = hit.filter(pr => tagOf(pr[2]) === tag);
              return items.length > 0 && (
                <section key={tag} className="pick-g" aria-label={title}>
                  <h4 className={'pick-h t-' + tag}>{title}</h4>
                  <ul>
                    {items.map(pr => (
                      <li key={pr[0]}>
                        <button type="button" onClick={() => { onPick(pr[0], pr[1], tag); setOpen(false); }}>
                          <span>{pr[0]}</span>
                          <span className="muted">{pr[1]} Вт</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {hit.length === 0 && <p className="muted pick-none">Такого прибора нет в списке. Добавьте его кнопкой «+ Свой прибор».</p>}
          </div>
        </div>
      )}
    </>
  );
}

export function RoomsSheet({
  open, onClose, p, dispatch
}: {
  open: boolean;
  onClose: () => void;
  p: Project;
  dispatch: (a: Action) => void;
}) {
  const rooms = p.rooms ?? [];
  const planned = useMemo(() => assemble(p.rooms ?? []).length, [p.rooms]);
  const addApp = (rid: string, app: RoomApp) => dispatch({ t: 'roomAppAdd', rid, app });
  const [text, setText] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [ask, setAsk] = useState(false);
  const need = rooms.length ? 'Впишите прибор хотя бы в одну комнату' : 'Сначала добавьте комнату';
  const guide = () => {
    setAsk(true);
    document.querySelector<HTMLElement>(rooms.length ? '.room .room-tools button' : '.room-add .chip')?.focus();
  };
  const fromText = () => {
    const r = parseRooms(text ?? '');
    r.rooms.forEach(room => dispatch({ t: 'roomAdd', room }));
    const apps = r.rooms.reduce((s, x) => s + x.apps.length, 0);
    setMsg((r.rooms.length ? 'Добавлено: ' + r.rooms.length + ' ' + plural(r.rooms.length, ['комната', 'комнаты', 'комнат']) + ', ' + apps + ' ' + plural(apps, ['прибор', 'прибора', 'приборов']) : 'Ничего не добавлено') + (r.skipped.length ? '. Не разобрано: ' + r.skipped.join('; ') : ''));
    if (r.rooms.length) setText(r.skipped.join('\n'));
  };
  return (
    <Sheet open={open} onClose={onClose} title="Комнаты" tourId="rooms" footer={(
      <>
        <span className={'foot-st' + (ask && !planned ? ' bad' : '')} role="status">{planned ? rooms.length + ' ' + plural(rooms.length, ['комната', 'комнаты', 'комнат']) : need}</span>
        {planned === 0 ? <Button variant="primary" onClick={guide}>Собрать группы</Button> : <ArmButton variant="primary" label={'Собрать группы: ' + planned + ' ' + plural(planned, ['группа', 'группы', 'групп'])} armedLabel="Заменить текущие группы?" onRun={() => { dispatch({ t: 'assemble' }); onClose(); toastBack('Собрано из комнат: ' + planned + ' ' + plural(planned, ['группа', 'группы', 'групп']), () => dispatch({ t: 'putBack', project: p })); }} />}
      </>
    )} tip="Опишите комнаты и приборы, группы соберутся сами: свет и розетки по комнатам, мощные приборы отдельными линиями. Потом группы можно поправить вручную.">
      <AddChips label="Добавить комнату" items={ROOM_PRESETS.map((r): [string, string] => [r.key, r.title])} onAdd={k => { const r = ROOM_PRESETS.find(x => x.key === k); if (r) dispatch({ t: 'roomAdd', room: makeRoom(r) }); }} />
      <div className="room-text">
        <Button size="sm" variant="tonal" aria-expanded={text !== null} onClick={() => { setText(text === null ? '' : null); setMsg(''); }}>{text === null ? 'Из сообщения заказчика' : 'Скрыть ввод текстом'}</Button>
        {text !== null && (
          <div className="quick">
            <textarea aria-label="Комнаты и приборы текстом" rows={4} placeholder={'Кухня: плита 7 кВт, духовка 3,5 кВт, посудомойка\nВанная: бойлер 2 кВт, стиральная машина'} value={text} onChange={e => setText(e.target.value)} />
            <div className="copy-row">
              <Button variant="primary" onClick={fromText}>Добавить комнаты</Button>
              <span role="status" className="muted">{msg}</span>
            </div>
          </div>
        )}
      </div>
      {rooms.length === 0 && <Empty>Комнат пока нет. Добавьте первую кнопкой выше.</Empty>}
      {rooms.map(r => (
        <section className="card room" key={r.id}>
          <div className="card-head">
            <input className="ed-name" aria-label="Название комнаты" maxLength={TEXT_MAX.room} value={r.name} onChange={e => dispatch({ t: 'roomName', id: r.id, value: e.target.value })} />
            <IconButton label={'Удалить комнату: ' + (r.name.trim() || 'без названия')} tip="Удалить" onClick={() => { dispatch({ t: 'roomDel', id: r.id }); toastBack('Комната удалена: ' + (r.name.trim() || 'без названия'), () => dispatch({ t: 'bringBack' })); }}><IconTrash /></IconButton>
          </div>
          {r.apps.map(ap => {
            const we = fieldErr('w', ap.w);
            const ne = fieldErr('n', ap.n);
            return (
              <div className="room-app" key={ap.id}>
                <input aria-label="Название прибора" placeholder="Прибор" maxLength={TEXT_MAX.app} value={ap.name} onChange={e => dispatch({ t: 'roomAppField', rid: r.id, aid: ap.id, field: 'name', value: e.target.value })} />
                <span className="fld" data-sfx="Вт"><input aria-label="Мощность, Вт" type="text" inputMode="numeric" min={0} placeholder="0" {...errAttrs(we, 'e-rw-' + ap.id)} value={String(ap.w)} onChange={e => dispatch({ t: 'roomAppField', rid: r.id, aid: ap.id, field: 'w', value: e.target.value })} /></span>
                <span className="fld" data-sfx="шт"><input aria-label="Количество" type="text" inputMode="numeric" min={1} {...errAttrs(ne, 'e-rn-' + ap.id)} value={String(ap.n)} onChange={e => dispatch({ t: 'roomAppField', rid: r.id, aid: ap.id, field: 'n', value: e.target.value })} /></span>
                <select className={'type-chip t-' + ap.tag} aria-label="Тип нагрузки" value={ap.tag} onChange={e => dispatch({ t: 'roomAppField', rid: r.id, aid: ap.id, field: 'tag', value: e.target.value })}>
                  <option value="l">Свет</option>
                  <option value="s">Розетка</option>
                  <option value="p">Силовая</option>
                </select>
                <IconButton label="Удалить прибор" onClick={() => { dispatch({ t: 'roomAppDel', rid: r.id, aid: ap.id }); toastBack('Прибор удалён: ' + (ap.name.trim() || 'без названия'), () => dispatch({ t: 'bringBack' })); }}><IconClose /></IconButton>
                <Err e={we && asLabel('Мощность', we)} id={'e-rw-' + ap.id} />
                <Err e={ne && asLabel('Количество', ne)} id={'e-rn-' + ap.id} />
              </div>
            );
          })}
          <div className="room-tools">
            <PresetPicker room={r.name} onPick={(name, w, tag) => addApp(r.id, { id: nid(), name, w, n: 1, tag })} />
            <Button variant="quiet" onClick={() => addApp(r.id, { id: nid(), name: '', w: '', n: 1, tag: 's' })}><IconPlus />Свой прибор</Button>
          </div>
        </section>
      ))}
    </Sheet>
  );
}
