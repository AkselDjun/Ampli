import { cloudHand, setCloudView, useCloudView } from '../store/cloudstate';
import type { CloudView } from '../store/cloudstate';
import { readLibCloud, saveLibCloud } from '../store/libcloud';
import { saveConsent, useAccount } from './account';
import { Button } from './kit';

const TEXT: Record<CloudView['lib'], string> = {
  off: '',
  ask: '',
  ok: '«Мои данные» тоже в аккаунте',
  big: '«Мои данные» слишком большие для аккаунта и остались только здесь. Удалите лишние шаблоны или цены',
  newer: '«Мои данные» сохранены в новой версии Ampli. Обновите страницу',
  error: 'Не удалось сохранить «Мои данные» в аккаунт. Повторим сами'
};

export const libCloudText = (v: CloudView): string => TEXT[v.lib];

const syncNow = (): void => { void cloudHand()?.flush(); };

export function LibConsent() {
  const account = useAccount();
  const v = useCloudView();
  if (!account || v.lib !== 'ask') return null;
  const agree = () => {
    saveConsent();
    setCloudView({ lib: 'off' });
    syncNow();
  };
  return (
    <section className="md-acc md-ask" aria-label="«Мои данные» в аккаунте">
      <span>Реквизиты, цены, шаблоны и магазины есть только на этом устройстве. Их можно хранить в аккаунте Google Firebase, сервер в Варшаве. Подпись и печать отправляются только по отдельной отметке. <a href="./privacy.html" target="_blank" rel="noopener">Какие данные хранятся</a></span>
      <Button size="sm" variant="primary" onClick={agree}>Согласиться и сохранять</Button>
    </section>
  );
}

export function ImagesInCloud() {
  const account = useAccount();
  const v = useCloudView();
  if (!account || v.lib === 'off' || v.lib === 'ask') return null;
  const flip = (on: boolean) => {
    const s = readLibCloud();
    if (!s) return;
    saveLibCloud({ ...s, want: on });
    setCloudView({ img: on });
    syncNow();
  };
  return (
    <label className="md-check">
      <input type="checkbox" checked={v.img} onChange={e => flip(e.target.checked)} aria-describedby="mdImgCloudH" />
      <span>Хранить подпись и печать в аккаунте<small id="mdImgCloudH">{v.img ? 'Они появятся на всех ваших устройствах. Снимите отметку, и из аккаунта они удалятся' : 'Сейчас они есть только на этом устройстве'}</small></span>
    </label>
  );
}
