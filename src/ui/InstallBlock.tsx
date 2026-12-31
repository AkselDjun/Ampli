import { IconDownload } from './Icons';
import { Button } from './kit';
import { IOS_STEPS, install, update, usePwa } from './pwa';

function InstallText() {
  const s = usePwa();
  if (s.standalone) return <p>Ampli установлен на это устройство и работает без интернета.</p>;
  if (s.can) {
    return (
      <>
        <p>Установите Ampli, и он будет открываться с экрана устройства как обычное приложение. Проекты останутся на этом устройстве.</p>
        <Button onClick={() => { void install(); }}><IconDownload /> Установить приложение</Button>
      </>
    );
  }
  if (s.ios) return <p>На iPhone и iPad добавьте Ampli на экран «Домой», чтобы открывать его как приложение. {IOS_STEPS}</p>;
  return <p>После первой загрузки Ampli открывается без интернета в этом браузере.</p>;
}

export function InstallBlock() {
  const s = usePwa();
  return (
    <>
      {s.fresh && (
        <>
          <p>Вышла новая версия Ampli. Проекты и правки сохранятся.</p>
          <Button variant="primary" onClick={update}>Обновить</Button>
        </>
      )}
      <InstallText />
    </>
  );
}
