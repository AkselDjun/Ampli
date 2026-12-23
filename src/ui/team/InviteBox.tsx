import { useId, useState } from 'react';
import type { TeamRole } from '../../core/team';
import type { LeadDoc, TeamInvite } from '../../core/teamtypes';
import { CREW_MAX, PERSON_MAX } from '../../core/team';
import { INVITE_DAYS } from '../../core/teamtypes';
import { ROLES, ROLE_TEXT, roleName } from '../../core/teamwork';
import { inviteText } from '../../core/teamedit';
import { teamUrl } from '../../core/links';
import { dfmt } from '../../core/format';
import { execShort } from '../../core/profile';
import { cancelInvite, invite } from '../../cloud/team';
import { useLib } from '../../store/LibContext';
import { ArmButton } from '../common';
import { Button, Field } from '../kit';
import { useNow } from '../now';
import { toastBad, toastOk } from '../toast';
import { SendText } from '../SendText';
import { NeedNet } from '../NeedNet';
import { TEAM_FAIL } from './words';

export function InviteBox({ lead, uid }: { lead: LeadDoc; uid: string }) {
  const id = useId();
  const now = useNow();
  const { lib } = useLib();
  const [role, setRole] = useState<TeamRole>('work');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<{ code: string; text: string } | null>(null);
  const alive = lead.invites.filter(x => x.till > now);
  const full = lead.people.length + alive.length >= CREW_MAX;
  const urlOf = (code: string) => teamUrl({ lead: uid, code }, window.location.href);
  const open = (x: TeamInvite) => setShown(shown?.code === x.code ? null : { code: x.code, text: inviteText(lead.name, x.role, x.till, urlOf(x.code)) });
  const create = async () => {
    setBusy(true);
    const r = await invite(role, lead.name, execShort(lib.brand.name).slice(0, PERSON_MAX));
    setBusy(false);
    if (!r.ok) {
      toastBad(TEAM_FAIL[r.code]);
      return;
    }
    setShown({ code: r.value, text: inviteText(lead.name, role, Date.now() + INVITE_DAYS * 86_400_000, urlOf(r.value)) });
  };
  const cancel = async (code: string) => {
    const r = await cancelInvite(code);
    if (r.ok) toastOk('Приглашение отменено');
    else toastBad(TEAM_FAIL[r.code]);
  };
  return (
    <section className="box wk-sec" aria-labelledby={id + 'h'}>
      <div className="wk-sec-h"><h3 id={id + 'h'}>Пригласить</h3></div>
      <div className="tm-pad">
        <NeedNet>Пригласить человека или отменить приглашение можно, когда появится связь.</NeedNet>
        {full ? <p className="tm-p muted">В бригаде не больше {CREW_MAX} человек вместе с приглашениями.</p> : (
          <div className="tm-inv">
            <Field id={id + 'r'} label="Роль" hint={ROLE_TEXT[role]}>
              <select id={id + 'r'} value={role} onChange={e => setRole(e.target.value as TeamRole)}>{ROLES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
            </Field>
            <Button variant={lead.people.length ? 'default' : 'primary'} disabled={busy} onClick={() => void create()}>{busy ? 'Создаём ссылку…' : 'Создать приглашение'}</Button>
          </div>
        )}
        {alive.length > 0 && (
          <ul className="tm-invs" aria-label="Неиспользованные приглашения">
            {alive.map(x => (
              <li key={x.code}>
                <div className="tm-inv-r">
                  <span>{roleName(x.role)}<small>ждёт до {dfmt(x.till)}</small></span>
                  <Button size="sm" variant="tonal" aria-expanded={shown?.code === x.code} onClick={() => open(x)}>{shown?.code === x.code ? 'Скрыть ссылку' : 'Отправить'}</Button>
                  <ArmButton size="sm" variant="quiet" label="Отменить" armedLabel="Отменить приглашение?" onRun={() => void cancel(x.code)} />
                </div>
                {shown?.code === x.code && <SendText id={id + x.code} text={shown.text} url={urlOf(x.code)} onText={text => setShown({ code: x.code, text })} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
