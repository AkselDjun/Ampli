import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { emailErr } from '../core/limits';
import { PROFILE_MAX } from '../core/profile';
import { clearConsent, hasConsent, readAccount, saveAccount, saveConsent } from '../ui/account';
import { SYNC_LOCK, forgetCloud } from '../store/cloudstate';
import { tellHost } from './host';
import { Button, Field, Pill } from '../ui/kit';
import { leave, prepareGoogle, refresh, remove, resetPassword, sendVerify, signIn, signInGoogle, signUp, watch } from './auth';
import type { Account } from './auth';
import { PASSWORD_MIN, authError } from './errors';
import googleLogo from './google.svg';
import { PanelArt } from './PanelArt';

type Mode = 'in' | 'up' | 'reset';
type Bad = 'email' | 'pass' | 'consent' | '';

const FIELD: Record<Exclude<Bad, ''>, string> = { email: 'acEmail', pass: 'acPass', consent: 'acConsent' };
const TITLE: Record<Mode, string> = { in: 'Вход в Ampli', up: 'Новый аккаунт', reset: 'Восстановление пароля' };
const LEAD: Record<Mode, string> = {
  in: 'Проекты из аккаунта откроются здесь, а проекты с этого устройства сохранятся в аккаунт.',
  up: 'Проекты будут сами сохраняться в аккаунт и открываться на телефоне и на компьютере.',
  reset: 'Пришлём на почту ссылку, по которой можно задать новый пароль.'
};
const DO: Record<Mode, string> = { in: 'Войти', up: 'Создать аккаунт', reset: 'Отправить письмо' };
async function alone(job: () => Promise<void>): Promise<void> {
  const locks = navigator.locks as LockManager | undefined | null;
  if (locks) await locks.request(SYNC_LOCK, job);
  else await job();
}

const WAIT: Record<Mode, string> = { in: 'Входим…', up: 'Создаём…', reset: 'Отправляем…' };

function Password({ id, label, value, onChange, fresh, bad, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; fresh?: boolean; bad?: string; hint?: string }) {
  const [shown, setShown] = useState(false);
  const about = [hint && id + 'Hint', bad && id + 'Err'].filter(Boolean).join(' ');
  return (
    <Field id={id} label={label}>
      <span className="ac-pass">
        <input id={id} name={fresh ? 'new-password' : 'current-password'} type={shown ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} required minLength={fresh ? PASSWORD_MIN : undefined} autoCapitalize="none" spellCheck={false} value={value} onChange={e => onChange(e.target.value)} aria-invalid={!!bad} aria-describedby={about || undefined} />
        <Button variant="quiet" size="sm" aria-pressed={shown} aria-label="Показать пароль" onClick={() => setShown(s => !s)}>{shown ? 'Скрыть' : 'Показать'}</Button>
      </span>
      {hint && <small id={id + 'Hint'}>{hint}</small>}
      {bad && <small id={id + 'Err'} className="f-err">{bad}</small>}
    </Field>
  );
}

function SignForm({ gone, onSent }: { gone: string; onSent: (ok: boolean) => void }) {
  const [mode, setMode] = useState<Mode>(() => (window.location.hash.endsWith('#new') ? 'up' : 'in'));
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [agreed, setAgreed] = useState(hasConsent);
  const [asked, setAsked] = useState(false);
  const [bad, setBad] = useState<{ at: Bad; text: string }>({ at: '', text: '' });
  const [note, setNote] = useState(gone);
  const [busy, setBusy] = useState<'' | 'mail' | 'google'>('');
  const [known] = useState(hasConsent);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  useEffect(() => {
    if (bad.at) document.getElementById(FIELD[bad.at])?.focus();
  }, [bad]);
  useEffect(() => {
    if (agreed) prepareGoogle();
  }, [agreed]);
  useEffect(() => tellHost({ title: TITLE[mode] }), [mode]);
  const askConsent = !known && (mode === 'up' || asked);
  const at = (k: Bad): string => (bad.at === k ? bad.text : '');

  const turn = (m: Mode, move = true) => {
    setMode(m);
    setPass('');
    setAsked(false);
    setBad({ at: '', text: '' });
    setNote('');
    if (move) head.current?.focus();
  };
  const stop = (k: Bad, text: string): void => {
    setBad({ at: k, text });
    setNote('');
  };
  const consent = (): boolean => {
    if (agreed) {
      saveConsent();
      return true;
    }
    setAsked(true);
    stop('consent', 'Без согласия аккаунт создать нельзя. Отметьте его и нажмите ещё раз.');
    return false;
  };
  const run = async (kind: 'mail' | 'google', job: () => Promise<void>) => {
    setBusy(kind);
    setBad({ at: '', text: '' });
    setNote('');
    try {
      await job();
    } catch (e) {
      setBad({ at: '', text: authError(e) });
    }
    setBusy('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const mail = email.trim();
    const wrong = mail ? emailErr(mail)?.msg : 'Введите почту';
    if (wrong) return stop('email', wrong);
    if (mode === 'reset') {
      return void run('mail', async () => {
        await resetPassword(mail);
        setNote('Если аккаунт с почтой ' + mail + ' есть, письмо со ссылкой придёт в течение нескольких минут. Проверьте и папку «Спам».');
      });
    }
    if (!pass) return stop('pass', 'Введите пароль');
    if (mode === 'in') return void run('mail', () => signIn(mail, pass));
    if (pass.length < PASSWORD_MIN) return stop('pass', 'Нужно не меньше ' + PASSWORD_MIN + ' знаков, сейчас ' + pass.length);
    if (consent()) void run('mail', async () => onSent(await signUp(mail, pass, name.trim())));
  };
  const byGoogle = () => {
    if (consent()) void run('google', signInGoogle);
  };

  return (
    <>
      {mode !== 'reset' && (
        <div className="seg" role="radiogroup" aria-label="Вход или регистрация" data-n="2">
          {(['in', 'up'] as const).map(m => (
            <label key={m}>
              <input type="radio" name="acMode" value={m} checked={mode === m} onChange={() => turn(m, false)} />
              <span>{m === 'in' ? 'Вход' : 'Регистрация'}</span>
            </label>
          ))}
        </div>
      )}
      <h1 ref={head} tabIndex={-1}>{TITLE[mode]}</h1>
      <p className="ac-lead">{LEAD[mode]}</p>
      <form onSubmit={submit} noValidate aria-busy={!!busy}>
        {mode !== 'reset' && (
          <>
            <Button className="ac-google" disabled={!!busy} onClick={byGoogle}><img src={googleLogo} alt="" width="20" height="20" />{busy === 'google' ? 'Ждём Google…' : 'Продолжить с Google'}</Button>
            <p className="ac-or"><span>или по почте</span></p>
          </>
        )}
        {mode === 'up' && (
          <Field id="acName" label="Фамилия, имя, отчество">
            <input id="acName" name="name" autoComplete="name" maxLength={PROFILE_MAX.name} value={name} onChange={e => setName(e.target.value)} aria-describedby="acNameHint" />
            <small id="acNameHint">По желанию, для смет и актов</small>
          </Field>
        )}
        <Field id="acEmail" label="Почта">
          <input id="acEmail" name="email" type="email" autoComplete="username" required spellCheck={false} value={email} onChange={e => setEmail(e.target.value)} aria-invalid={!!at('email')} aria-describedby={at('email') ? 'acEmailErr' : undefined} />
          {at('email') && <small id="acEmailErr" className="f-err">{at('email')}</small>}
        </Field>
        {mode !== 'reset' && <Password key={mode} id="acPass" label="Пароль" value={pass} onChange={setPass} fresh={mode === 'up'} bad={at('pass')} hint={mode === 'up' ? 'Не меньше ' + PASSWORD_MIN + ' знаков' : undefined} />}
        {askConsent && (
          <div className="ac-consent">
            <label htmlFor="acConsent">
              <input id="acConsent" type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} aria-invalid={!!at('consent')} aria-describedby={at('consent') ? 'acConsentErr' : undefined} />
              <span>Согласен на передачу почты и имени (серверы в США) и проектов (сервер в Варшаве) в Google Firebase. Заказчики, чьи данные есть в проектах, на это согласны</span>
            </label>
            <a href="./privacy.html" target="_blank" rel="noopener">Какие данные хранятся и как их удалить</a>
            {at('consent') && <small id="acConsentErr" className="f-err">{at('consent')}</small>}
          </div>
        )}
        <div role="alert">{bad.at === '' && bad.text && <p className="ac-msg bad">{bad.text}</p>}</div>
        <div role="status">{note && <p className="ac-msg">{note}</p>}</div>
        <Button type="submit" variant="primary" disabled={!!busy}>{busy === 'mail' ? WAIT[mode] : DO[mode]}</Button>
      </form>
      {mode === 'in' && <Button variant="ghost" className="ac-alt" onClick={() => turn('reset')}>Забыли пароль?</Button>}
      {mode === 'reset' && <Button variant="ghost" className="ac-alt" onClick={() => turn('in')}>Вернуться ко входу</Button>}
    </>
  );
}

function Profile({ account, sent, onGone }: { account: Account; sent: boolean | null; onGone: (text: string) => void }) {
  const [note, setNote] = useState('');
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [pass, setPass] = useState('');
  const head = useRef<HTMLHeadingElement>(null);
  const ask = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  useEffect(() => tellHost({ title: 'Аккаунт' }), []);
  useEffect(() => {
    if (removing) ask.current?.focus();
  }, [removing]);
  const run = async (job: () => Promise<void>, done: string) => {
    setBusy(true);
    setBad('');
    setNote('');
    try {
      await job();
      setNote(done);
    } catch (e) {
      setBad(authError(e, removing));
    }
    setBusy(false);
  };
  const drop = (e: FormEvent) => {
    e.preventDefault();
    if (account.password && !pass) {
      setBad('Введите пароль, чтобы удалить аккаунт.');
      return;
    }
    void run(async () => {
      const was = readAccount();
      saveAccount(null);
      try {
        await alone(() => remove(pass));
      } catch (e) {
        saveAccount(was);
        throw e;
      }
      clearConsent();
      forgetCloud();
      onGone('Аккаунт и проекты в нём удалены. Проекты на этом устройстве остались.');
    }, '');
  };
  const alert = <div role="alert">{bad && <p className="ac-msg bad">{bad}</p>}</div>;
  const letter = 'Письмо отправлено на ' + account.email + '. Откройте ссылку из него. Если письма нет, проверьте папку «Спам».';
  const first = sent === false ? 'Аккаунт создан, но письмо не отправилось. Отправьте его ещё раз.' : 'Подтвердите почту по ссылке из письма: после этого проекты начнут сохраняться в аккаунт.';
  return (
    <>
      <h1 ref={head} tabIndex={-1}>Аккаунт</h1>
      <div className="ac-id">
        <span className="ac-av" aria-hidden="true">{(account.name || account.email).slice(0, 1).toUpperCase()}</span>
        <div>
          {account.name && <b>{account.name}</b>}
          <span>{account.email}</span>
          <Pill tone={account.verified ? 'ok' : 'warn'}>{account.verified ? 'Почта подтверждена' : 'Почта не подтверждена'}</Pill>
        </div>
      </div>
      {!account.verified && (
        <div className="ac-msg warn">
          <p>{first}</p>
          <Button variant="tonal" disabled={busy} onClick={() => void run(sendVerify, letter)}>Отправить письмо ещё раз</Button>
        </div>
      )}
      {!removing && alert}
      <div role="status">{note && <p className="ac-msg">{note}</p>}</div>
      {account.verified && <p className="ac-lead">Проекты сами сохраняются в аккаунт. На другом телефоне или компьютере войдите в него, и они откроются там.</p>}
      <dl className="ac-facts"><div><dt>Способ входа</dt><dd>{[account.google && 'Google', account.password && 'почта и пароль'].filter(Boolean).join(', ')}</dd></div></dl>
      <div className="ac-rows">
        {account.password && <Button variant="ghost" disabled={busy} onClick={() => void run(() => resetPassword(account.email), 'Ссылка для смены пароля отправлена на ' + account.email + '.')}>Сменить пароль</Button>}
        <Button variant="ghost" disabled={busy} onClick={() => void run(async () => {
          await leave();
          onGone('Вы вышли из аккаунта. Проекты остались на этом устройстве.');
        }, '')}>Выйти</Button>
        {!removing && <Button variant="danger" disabled={busy} onClick={() => {
          setBad('');
          setNote('');
          setRemoving(true);
        }}>Удалить аккаунт</Button>}
      </div>
      {removing && (
        <form className="ac-del" onSubmit={drop} noValidate>
          <h2 ref={ask} tabIndex={-1}>Удалить аккаунт?</h2>
          <p>Почта, имя, способ входа и проекты в аккаунте удалятся, вернуть их нельзя. Проекты на ваших устройствах останутся.</p>
          {account.password
            ? <><input type="email" autoComplete="username" value={account.email} readOnly hidden /><Password id="acDelPass" label="Пароль для подтверждения" value={pass} onChange={setPass} /></>
            : <p>Для подтверждения откроется окно Google.</p>}
          {alert}
          <div className="ac-acts">
            <Button type="submit" variant="danger" disabled={busy}>{busy ? 'Удаляем…' : 'Удалить навсегда'}</Button>
            <Button disabled={busy} onClick={() => {
              setRemoving(false);
              setPass('');
              setBad('');
              head.current?.focus();
            }}>Оставить аккаунт</Button>
          </div>
        </form>
      )}
    </>
  );
}

export function AccountPage() {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [sent, setSent] = useState<boolean | null>(null);
  const [gone, setGone] = useState('');
  const seen = useRef(false);
  const id = account?.id;
  const verified = account?.verified;
  useEffect(() => watch(a => {
    if (seen.current) {
      if (a) tellHost({ entered: a.verified });
    }
    seen.current = true;
    setAccount(a);
    saveAccount(a);
    if (a) setGone('');
  }), []);
  useEffect(() => {
    if (!id || verified) return;
    const look = () => {
      if (document.visibilityState === 'visible') void refresh().then(a => a && setAccount(a), () => undefined);
    };
    document.addEventListener('visibilitychange', look);
    window.addEventListener('focus', look);
    return () => {
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('focus', look);
    };
  }, [id, verified]);
  return (
    <>
      <PanelArt live={!!account} />
      <div className="ac-main">
        {account === undefined && <p className="ac-wait" role="status">Проверяем вход…</p>}
        {account && <Profile key={account.id} account={account} sent={sent} onGone={setGone} />}
        {account === null && <SignForm key={gone} gone={gone} onSent={ok => {
          setSent(ok);
          void refresh().then(a => {
            if (!a) return;
            setAccount(a);
            saveAccount(a);
          }, () => undefined);
        }} />}
      </div>
    </>
  );
}
