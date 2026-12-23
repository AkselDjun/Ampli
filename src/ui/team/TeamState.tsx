import type { TeamBox } from '../../store/teambox';
import { useCloudView } from '../../store/cloudstate';
import type { CloudView } from '../../store/cloudstate';
import { momentLabel } from '../../core/recent';
import { pullTeam } from '../../cloud/team';
import { cx } from '../kit';
import { useNow } from '../now';

const textOf = (v: CloudView, at: number, unsent: boolean, now: number): [string, boolean] => {
  const old = at ? 'Показываем данные за ' + momentLabel(at, now) : 'Данные ещё не загружены';
  if (v.phase === 'offline') return [unsent ? 'Нет связи. Отметки сохранены на устройстве и уйдут, когда появится интернет' : 'Нет связи. ' + old, true];
  if (v.phase === 'signed-out') return ['Вход устарел. Войдите в аккаунт ещё раз. ' + old, true];
  if (v.phase === 'unverified') return ['Подтвердите почту по ссылке из письма, тогда бригада заработает', true];
  if (v.phase === 'conflict') return ['Проект изменён в другой вкладке. Обновите страницу, чтобы продолжить обмен с бригадой', true];
  if (v.phase === 'other-tab') return ['Обмен с бригадой идёт в другой вкладке Ampli, здесь всё обновится само', false];
  if (v.phase === 'error' || v.team === 'error') return ['Не удалось связаться с бригадой. ' + (unsent ? 'Отметки сохранены на устройстве, повторим сами' : 'Повторим сами. ' + old), true];
  return [unsent ? 'Отправляем отметки' : 'Обновлено ' + momentLabel(at, now), false];
};

export function TeamState({ box, unsent = false }: { box: TeamBox; unsent?: boolean }) {
  const view = useCloudView();
  const now = useNow();
  const [text, bad] = textOf(view, box.at, unsent, now);
  return (
    <div className={cx('tm-st', bad && 'warn')}>
      <span role={bad ? 'status' : undefined}>{text}</span>
      {view.phase !== 'other-tab' && view.phase !== 'conflict' && <button type="button" className="link" disabled={view.phase === 'busy'} onClick={pullTeam}>Обновить</button>}
    </div>
  );
}
