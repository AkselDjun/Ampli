import { useState } from 'react';
import { freshCloud } from '../core/cloudtypes';
import { readCloud, saveCloud, saveCloudConsent } from '../store/cloudstate';
import { Button, Pill } from '../ui/kit';
import { checkCloud } from './auth';
import type { Account } from './auth';
import { authError } from './errors';

export function CloudCard({ account }: { account: Account }) {
  const [on, setOn] = useState(() => readCloud()?.uid === account.id);
  const [agreed, setAgreed] = useState(false);
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const turnOn = async () => {
    if (!agreed) {
      setBad('Без согласия проекты в аккаунт не отправляются. Отметьте его и нажмите ещё раз.');
      document.getElementById('acCloud')?.focus();
      return;
    }
    setBusy(true);
    setBad('');
    try {
      const uid = await checkCloud();
      saveCloudConsent();
      saveCloud(freshCloud(uid));
      window.dispatchEvent(new StorageEvent('storage'));
      setOn(true);
    } catch (e) {
      setBad(authError(e));
    }
    setBusy(false);
  };
  const turnOff = () => {
    saveCloud(null);
    window.dispatchEvent(new StorageEvent('storage'));
    setAgreed(false);
    setOn(false);
  };
  return (
    <section className="ac-cloud" aria-labelledby="acCloudT">
      <header><h2 id="acCloudT">Проекты на всех устройствах</h2>{on && <Pill tone="ok">Включено</Pill>}</header>
      {on ? (
        <>
          <p>Проекты с этого устройства сохраняются в аккаунт. На другом телефоне или компьютере войдите в этот же аккаунт и тоже включите проекты.</p>
          <p>Фото и «Мои данные» остаются на устройстве.</p>
          <Button onClick={turnOff}>Выключить на этом устройстве</Button>
        </>
      ) : !account.verified ? (
        <p>Сначала подтвердите почту: по ней вы вернёте доступ к проектам, если забудете пароль.</p>
      ) : (
        <>
          <p>Начните расчёт на компьютере и продолжите на объекте с телефона. В аккаунт попадут все проекты с этого устройства, кроме примеров. Фото и «Мои данные» останутся здесь.</p>
          <div className="ac-consent">
            <label htmlFor="acCloud">
              <input id="acCloud" type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} aria-invalid={!!bad && !agreed} aria-describedby={bad ? 'acCloudErr' : undefined} />
              <span>Согласен хранить проекты в Google Firebase. Заказчики, чьи имена, адреса и телефоны есть в проектах, на это согласны</span>
            </label>
            <a href="./privacy.html#cloud" target="_blank" rel="noopener">Что хранится и кто это видит</a>
          </div>
          <div role="alert" id="acCloudErr">{bad && <p className="ac-msg bad">{bad}</p>}</div>
          <Button variant="primary" disabled={busy} onClick={() => void turnOn()}>{busy ? 'Включаем…' : 'Включить'}</Button>
        </>
      )}
    </section>
  );
}
