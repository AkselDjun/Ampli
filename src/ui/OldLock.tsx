import { useEffect, useState } from 'react';
import type { FieldErr } from '../core/limits';
import { Err, errAttrs } from './common';
import { Button, Field } from './kit';
import { LOCK_KEY, WrongPassword, oldLockPresent, removeOldLock } from '../store/oldlock';

const bad = (msg: string): FieldErr => ({ msg, hard: true });

export function OldLock({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'pass' | 'code'>('pass');
  const [pass, setPass] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState<FieldErr | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!oldLockPresent()) {
      onDone();
      return;
    }
    const onStorage = (e: StorageEvent) => {
      if ((e.key === LOCK_KEY || e.key === null) && !oldLockPresent()) onDone();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [onDone]);
  const byCode = mode === 'code';
  const secret = byCode ? code : pass;
  const submit = async () => {
    if (busy) return;
    if (!secret) {
      setErr(bad(byCode ? 'Введите код восстановления' : 'Введите пароль'));
      document.getElementById(byCode ? 'lockCode' : 'lockPass')?.focus();
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await removeOldLock(secret, byCode);
    } catch (e) {
      setBusy(false);
      if (e instanceof WrongPassword) setErr(bad(byCode ? 'Код не подходит. Проверьте буквы и цифры' : 'Пароль не подходит. Проверьте раскладку и регистр'));
      else setErr(bad('Не удалось открыть данные на этом устройстве. Обновите страницу и попробуйте ещё раз'));
      return;
    }
    onDone();
  };
  const swap = (m: 'pass' | 'code') => {
    setMode(m);
    setErr(null);
  };
  return (
    <main className="lock" aria-labelledby="lock-t">
      <form className="lock-card" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <h1 id="lock-t">{byCode ? 'Откройте данные по коду' : 'Введите пароль замка'}</h1>
        <p>{byCode ? 'Введите код восстановления, который вы сохранили при включении замка.' : 'Замка на устройстве в Ampli больше нет. Введите пароль последний раз: проекты, замеры и фото расшифруются и дальше будут открываться без пароля.'}</p>
        {byCode ? (
          <Field id="lockCode" label="Код восстановления">
            <input id="lockCode" type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus maxLength={40} value={code} onChange={e => { setCode(e.target.value); setErr(null); }} {...errAttrs(err, 'lockCodeErr')} />
            <Err e={err} id="lockCodeErr" />
          </Field>
        ) : (
          <Field id="lockPass" label="Пароль замка">
            <input id="lockPass" type="password" autoComplete="current-password" autoFocus maxLength={128} value={pass} onChange={e => { setPass(e.target.value); setErr(null); }} {...errAttrs(err, 'lockPassErr')} />
            <Err e={err} id="lockPassErr" />
          </Field>
        )}
        <div className="lock-act">
          <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Расшифровываю…' : 'Открыть данные'}</Button>
          <Button variant="ghost" onClick={() => swap(byCode ? 'pass' : 'code')}>{byCode ? 'Назад' : 'Забыли пароль?'}</Button>
        </div>
      </form>
    </main>
  );
}
