import { useState } from 'react';
import type { Part } from '../../core/partdata';
import { PART_MAX } from '../../core/partdata';
import { addNote, delNote } from '../../core/partsteps';
import { Button, Field, IconButton } from '../kit';
import { IconTrash } from '../Icons';
import type { EditPart } from './usePart';

export function NoteList({ p, at, label, hint, onEdit }: { p: Part; at: 'todo' | 'adv'; label: string; hint: string; onEdit: EditPart }) {
  const [text, setText] = useState('');
  const list = p[at] ?? [];
  const full = list.length >= PART_MAX.notes;
  const id = 'pw-' + at;
  const add = () => {
    if (!text.trim()) return;
    onEdit(q => addNote(q, at, text));
    setText('');
  };
  return (
    <div className="ps-notes">
      {list.length > 0 && <ul aria-label={label}>{list.map(n => <li key={n.id}><span>{n.text}</span><IconButton label={'Удалить: ' + n.text} onClick={() => onEdit(q => delNote(q, at, n.id), 'Удалено: ' + n.text)}><IconTrash /></IconButton></li>)}</ul>}
      <form onSubmit={e => { e.preventDefault(); add(); }}>
        <Field id={id} label={label} hint={full ? 'Больше ' + PART_MAX.notes + ' записей не добавить' : hint}><input id={id} type="text" autoComplete="off" maxLength={PART_MAX.text} value={text} disabled={full} onChange={e => setText(e.target.value)} /></Field>
        <Button type="submit" disabled={full}>Добавить</Button>
      </form>
    </div>
  );
}
