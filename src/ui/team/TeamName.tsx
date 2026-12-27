import { useId, useState } from 'react';
import { PERSON_MAX, line } from '../../core/team';
import { nameTeam } from '../../cloud/team';
import { Button, Field } from '../kit';
import { toastBad, toastOk } from '../toast';
import { TEAM_FAIL } from './words';

export function TeamName({ name, fresh = false, onDone }: { name: string; fresh?: boolean; onDone?: () => void }) {
  const id = useId();
  const [text, setText] = useState(name);
  const [busy, setBusy] = useState(false);
  const next = line(text, PERSON_MAX);
  const save = async () => {
    if (!next) return;
    if (!fresh && next === name) {
      onDone?.();
      return;
    }
    setBusy(true);
    const r = await nameTeam(next);
    setBusy(false);
    if (!r.ok) {
      toastBad(TEAM_FAIL[r.code]);
      return;
    }
    toastOk(fresh ? 'Бригада «' + next + '» создана' : 'Название изменено');
    onDone?.();
  };
  return (
    <form className="tm-name" onSubmit={e => { e.preventDefault(); void save(); }}>
      <Field id={id} label="Название бригады" hint={fresh ? 'Его увидят те, кого вы пригласите' : undefined}>
        <input id={id} type="text" autoComplete="off" maxLength={PERSON_MAX} value={text} onChange={e => setText(e.target.value)} />
      </Field>
      <Button variant={fresh ? 'primary' : 'default'} type="submit" busy={busy} disabled={!next}>{fresh ? (busy ? 'Создаём бригаду…' : 'Создать бригаду') : (busy ? 'Сохраняем…' : 'Сохранить название')}</Button>
    </form>
  );
}
