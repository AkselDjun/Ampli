import { useEffect, useState } from 'react';
import type { TeamAddress } from '../../core/links';
import type { InvitePage } from '../../core/teamtypes';
import { PERSON_MAX, line } from '../../core/team';
import { ROLE_TEXT, roleName } from '../../core/teamwork';
import { execShort } from '../../core/profile';
import { dfmt } from '../../core/format';
import type { TeamFail } from '../../cloud/team';
import { joinTeam, lookInvite } from '../../cloud/team';
import { useLib } from '../../store/LibContext';
import { ACCOUNT_ON, useAccount } from '../account';
import { openAccount } from '../accountDialog';
import { Err, Sheet, errAttrs } from '../common';
import { Button, Field } from '../kit';
import { Facts } from '../Facts';
import { useNow } from '../now';
import { useBackOnline } from '../online';
import { toastOk } from '../toast';
import { PRIVACY_URL, TEAM_FAIL } from './words';
import '../../styles/report.css';
import '../../styles/team.css';

const LOOK_FAIL: Partial<Record<TeamFail, string>> = {
  offline: 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз',
  busy: 'Сервер занят. Попробуйте ещё раз через минуту'
};
const GONE = 'Приглашение уже использовано или отменено. Попросите руководителя отправить новую ссылку.';
const OWN = 'Это приглашение в вашу бригаду. Отправьте ссылку человеку, которого приглашаете.';

export function JoinSheet({ at, onClose, onJoined }: { at: TeamAddress; onClose: () => void; onJoined: () => void }) {
  const { lib } = useLib();
  const account = useAccount();
  const now = useNow();
  const [page, setPage] = useState<InvitePage | null | undefined>(undefined);
  const [fail, setFail] = useState('');
  const [turn, setTurn] = useState(0);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const [asked, setAsked] = useState(false);
  const { lead, code } = at;

  useEffect(() => {
    if (!ACCOUNT_ON) return undefined;
    let on = true;
    void lookInvite(lead, code).then(r => {
      if (!on) return;
      if (r.ok) setPage(r.value);
      else if (r.code === 'denied' || r.code === 'missing') setPage(null);
      else setFail(LOOK_FAIL[r.code] ?? 'Не удалось открыть приглашение. Попробуйте ещё раз через минуту');
    });
    return () => { on = false; };
  }, [lead, code, turn]);

  const me = name ?? execShort(lib.brand.name || (account?.name ?? '')).slice(0, PERSON_MAX);
  const lack = asked && !line(me, PERSON_MAX) ? { msg: 'Впишите имя: по нему вас узнает руководитель', hard: true } : null;
  const over = !!page && page.till <= now;
  const ready = !!page && !over;
  const again = () => {
    setFail('');
    setTurn(turn + 1);
  };
  useBackOnline(() => { if (fail) again(); });
  const join = async () => {
    if (!page) return;
    if (!line(me, PERSON_MAX)) {
      setAsked(true);
      document.getElementById('tmMe')?.focus();
      return;
    }
    setBusy(true);
    setBad('');
    const r = await joinTeam(lead, code, page.role, line(me, PERSON_MAX));
    setBusy(false);
    if (!r.ok) {
      setBad(TEAM_FAIL[r.code]);
      return;
    }
    if (r.value === 'own') {
      setBad(OWN);
      return;
    }
    toastOk(r.value === 'in' ? 'Вы уже в бригаде «' + page.team + '»' : 'Вы в бригаде «' + page.team + '»');
    onJoined();
  };

  const footer = ready && account ? (
    <>
      <Button variant="quiet" onClick={onClose}>Не сейчас</Button>
      <Button variant="primary" busy={busy} onClick={() => void join()}>{busy ? 'Вступаем…' : 'Вступить'}</Button>
    </>
  ) : ready ? (
    <>
      <Button onClick={() => openAccount('in')}>Войти</Button>
      <Button variant="primary" onClick={() => openAccount('up')}>Создать аккаунт</Button>
    </>
  ) : fail ? (
    <>
      <Button variant="quiet" onClick={onClose}>Закрыть</Button>
      <Button variant="primary" onClick={again}>Попробовать ещё раз</Button>
    </>
  ) : <Button onClick={onClose}>Закрыть</Button>;

  return (
    <Sheet open onClose={onClose} title={page ? 'Приглашение в бригаду «' + page.team + '»' : 'Приглашение в бригаду'} kind="dialog" historyLayer={false} footer={footer}>
      {!ACCOUNT_ON ? <p className="tm-p">В этой версии приложения бригада недоступна.</p>
        : fail ? <p className="tm-p" role="alert">{fail}</p>
          : page === undefined ? <p className="tm-p muted" role="status">Открываем приглашение…</p>
            : !page ? <p className="tm-p" role="alert">{GONE}</p>
              : over ? <p className="tm-p" role="alert">Срок приглашения вышел {dfmt(page.till)}. Попросите руководителя отправить новую ссылку.</p>
                : (
                  <div className="tm-join">
                    <Facts items={[['Приглашает', page.by || 'Руководитель бригады'], ['Ваша роль', roleName(page.role)], ['Действует до', dfmt(page.till)]]} />
                    <p className="tm-p">{ROLE_TEXT[page.role]} Цены, смета и контакты заказчика бригаде не передаются.</p>
                    {account ? (
                      <Field id="tmMe" label="Ваше имя для бригады" hint="Его увидят руководитель и те, кто работает на тех же объектах">
                        <input id="tmMe" type="text" autoComplete="name" maxLength={PERSON_MAX} value={me} onChange={e => setName(e.target.value)} {...errAttrs(lack, 'tmMeE')} />
                        <Err e={lack} id="tmMeE" />
                      </Field>
                    ) : <p className="tm-p">Чтобы видеть объекты и отмечать работу, нужен аккаунт. После входа приглашение останется открытым.</p>}
                    {bad && <p className="tm-bad" role="alert">{bad}</p>}
                    <p className="tm-p muted">Что хранится в аккаунте, написано в <a href={PRIVACY_URL} target="_blank" rel="noopener">политике данных</a>.</p>
                  </div>
                )}
    </Sheet>
  );
}
