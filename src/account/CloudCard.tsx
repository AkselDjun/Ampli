import { useState } from 'react';
import { cloudOwner, readCloud, startCloud, stopCloud } from '../store/cloudstate';
import { saveConsent } from '../ui/account';
import { Button, Pill } from '../ui/kit';
import type { Account } from './auth';

export function CloudCard({ account }: { account: Account }) {
  const [on, setOn] = useState(() => readCloud()?.uid === account.id);
  const owner = cloudOwner();
  const foreign = !!owner && owner !== account.id;
  const turnOn = () => {
    saveConsent();
    startCloud(account.id, true);
    setOn(true);
  };
  const turnOff = () => {
    stopCloud(account.id);
    setOn(false);
  };
  return (
    <section className="ac-cloud" aria-labelledby="acCloudT">
      <header><h2 id="acCloudT">Проекты на всех устройствах</h2>{on && account.verified && <Pill tone="ok">Включено</Pill>}</header>
      {on ? (
        <>
          <p>{account.verified
            ? 'Проекты с этого устройства сами сохраняются в аккаунт. На другом телефоне или компьютере просто войдите в него.'
            : 'Проекты начнут сохраняться в аккаунт, как только вы подтвердите почту. Больше ничего включать не нужно.'}</p>
          <p>Фото и «Мои данные» остаются на устройстве.</p>
          <Button onClick={turnOff}>Выключить на этом устройстве</Button>
        </>
      ) : (
        <>
          <p>{foreign
            ? 'Проекты на этом устройстве сохранялись в другой аккаунт. Если включить, все они попадут и в этот.'
            : 'Проекты с этого устройства в аккаунт не сохраняются. Если включить, туда попадут все, кроме примеров.'}</p>
          <p>Включая, вы соглашаетесь хранить проекты с данными заказчиков в Google Firebase. <a href="./privacy.html#cloud" target="_blank" rel="noopener">Что хранится и кто это видит</a></p>
          <Button variant="primary" onClick={turnOn}>Включить</Button>
        </>
      )}
    </section>
  );
}
