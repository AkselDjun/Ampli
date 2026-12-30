import { useEffect, useState } from 'react';
import { IconDownload } from './Icons';
import { Button } from './kit';
import { NeedNet } from './NeedNet';
import { canKeepReader, keepPanel, keepReader, keepVoice, panelNetReady, readerReady, voiceReady } from './ocrCache';
import { isOnline, useOnline } from './online';
import { toastBad, toastOk } from './toast';

const PACKS = {
  plan: { name: 'Чтение планировок с фото и PDF', short: 'чтение планировок', button: 'Загрузить, около 15 МБ', ready: readerReady, keep: keepReader },
  panel: { name: 'Чтение щитка по фото', short: 'чтение щитка', button: 'Загрузить чтение щитка, около 13 МБ', ready: panelNetReady, keep: keepPanel },
  voice: { name: 'Распознавание диктовки', short: 'распознавание диктовки', button: 'Загрузить диктовку, около 25 МБ', ready: voiceReady, keep: keepVoice }
};

export function ReaderBlock({ what = 'plan' }: { what?: keyof typeof PACKS }) {
  const { name, short, button, ready: check, keep } = PACKS[what];
  const online = useOnline();
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void check().then(x => { if (live) setReady(x); });
    return () => { live = false; };
  }, [check]);
  const load = async () => {
    setBusy(true);
    const ok = await keep().catch(() => false);
    setBusy(false);
    setReady(ok);
    if (ok) toastOk(name + ' загружено и работает без интернета');
    else toastBad(isOnline() ? 'Не удалось загрузить ' + short + '. Попробуйте ещё раз' : 'Интернет пропал, загрузка остановилась. Нажмите ещё раз, когда появится связь');
  };
  if (ready === null) return null;
  if (ready) return <p>{name} загружено и работает без интернета.</p>;
  if (!canKeepReader()) return <p>{name} загрузится при первом использовании, для этого нужен интернет.</p>;
  return (
    <>
      <p>{name} ещё не загружено.{what === 'plan' ? ' Загрузите его заранее, если на объекте не будет связи.' : ''}</p>
      {online || busy ? <Button disabled={busy} onClick={() => void load()}><IconDownload /> {busy ? 'Загружаем…' : button}</Button> : null}
      {what === 'plan' && <NeedNet>Загрузить можно, когда появится связь.</NeedNet>}
    </>
  );
}
