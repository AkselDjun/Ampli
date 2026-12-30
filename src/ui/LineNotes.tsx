import { useId, useState } from 'react';
import type { Note } from '../core/notes';
import { NOTE_MAX, NOTES_MAX, openNotes } from '../core/notes';
import { plural } from '../core/format';
import { whenLabel } from '../core/recent';
import { IconTrash } from './Icons';
import { Err, errAttrs } from './common';
import { Button } from './kit';
import '../styles/notes.css';

export function LineNotes({ notes, now, onAdd, onToggle, onDel }: {
  notes: readonly Note[];
  now: number;
  onAdd: (t: string) => void;
  onToggle: (id: string) => void;
  onDel: (id: string) => void;
}) {
  const [text, setText] = useState('');
  const id = useId();
  const [asked, setAsked] = useState(false);
  const lack = asked && !text.trim() ? { msg: 'Напишите заметку', hard: true } : null;
  const left = openNotes(notes);
  const full = notes.length >= NOTES_MAX;
  const add = () => {
    if (full) return;
    if (!text.trim()) {
      setAsked(true);
      document.getElementById(id)?.focus();
      return;
    }
    onAdd(text);
    setText('');
    setAsked(false);
  };
  return (
    <div className="gn">
      <p className="muted gn-w">{notes.length ? (left ? left + ' ' + plural(left, ['открыта', 'открыты', 'открыто']) : 'Все отмечены') : 'Заметки видите только вы, заказчику они не уходят.'}</p>
      {notes.length > 0 && (
        <ul className="gn-list">
          {notes.map(n => (
            <li key={n.id} className={n.done ? 'done' : undefined}>
              <label className="gn-t">
                <input type="checkbox" checked={!!n.done} onChange={() => onToggle(n.id)} />
                <span>{n.t}</span>
              </label>
              <small className="muted">{n.at ? whenLabel(n.at, now) : ''}</small>
              <button type="button" className="gn-del" aria-label={'Удалить заметку «' + n.t.slice(0, 40) + '»'} onClick={() => onDel(n.id)}><IconTrash /></button>
            </li>
          ))}
        </ul>
      )}
      <form className="gn-add" onSubmit={e => { e.preventDefault(); add(); }}>
        <input id={id} type="text" aria-label="Новая заметка" {...errAttrs(lack, id + 'e')} placeholder={full ? 'Заметок уже ' + NOTES_MAX + ', удалите лишние' : 'Например, перенести розетку к окну'} maxLength={NOTE_MAX} value={text} disabled={full} onChange={e => setText(e.target.value)} />
        <Button type="submit" disabled={full}>Добавить</Button>
      </form>
      <Err e={lack} id={id + 'e'} />
    </div>
  );
}
