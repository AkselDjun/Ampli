import { useId, useRef, useState } from 'react';
import { fmt } from '../core/format';
import { readCode } from '../core/signcode';
import { Sheet } from './common';
import { Button, Field } from './kit';

export interface Signing {
  title: string;
  what: string;
  total: number;
  reply: string;
  text: (url: string) => string;
  done: string;
}

export function SignSheet({ s, live, onSign, onClose }: { s: Signing; live: boolean; onSign: (code: string) => Promise<string | null>; onClose: () => void }) {
  const id = useId();
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const submit = async () => {
    if (busy) return;
    const code = readCode(text);
    if (!code) {
      setErr('Введите 6 цифр кода');
      input.current?.focus();
      return;
    }
    setBusy(true);
    setErr('');
    const fail = await onSign(code).catch(() => 'Не удалось проверить код. Нажмите ещё раз');
    setBusy(false);
    if (fail === null) {
      onClose();
      return;
    }
    setErr(fail);
    input.current?.focus();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={s.title}
      kind="dialog"
      historyLayer={false}
      footer={
        <>
          <span className="foot-st" />
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button variant="primary" type="submit" form={id + 'f'} disabled={busy}>{busy ? 'Проверяем код…' : live ? 'Согласовать' : 'Отправить мастеру'}</Button>
        </>
      }
    >
      <form id={id + 'f'} noValidate onSubmit={e => { e.preventDefault(); void submit(); }}>
        <p className="sign-what">{s.what}</p>
        {s.total > 0 && <p className="appr-sum">{fmt(s.total, 2)} BYN</p>}
        <Field id={id + 'c'} label="Код от мастера" hint={<span id={id + 'h'}>6 цифр. Мастер сообщает код отдельно от ссылки.</span>}>
          <input
            ref={input}
            id={id + 'c'}
            className="sign-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={12}
            value={text}
            aria-invalid={err ? true : undefined}
            aria-describedby={id + 'e ' + id + 'h'}
            onChange={e => { setText(e.target.value); setErr(''); }}
          />
        </Field>
        <p id={id + 'e'} className="f-err" role="alert">{err}</p>
        {!live && <p className="muted">Дальше выберите мессенджер и отправьте мастеру готовое сообщение. Без него мастер не узнает о согласовании.</p>}
      </form>
    </Sheet>
  );
}
