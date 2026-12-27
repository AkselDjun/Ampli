import { useEffect, useState } from 'react';
import { IconDownload } from './Icons';
import { Button } from './kit';
import { NeedNet } from './NeedNet';
import { canKeepReader, keepReader, readerReady } from './ocrCache';
import { isOnline, useOnline } from './online';
import { toastBad, toastOk } from './toast';

export function ReaderBlock() {
  const online = useOnline();
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void readerReady().then(x => { if (live) setReady(x); });
    return () => { live = false; };
  }, []);
  const load = async () => {
    setBusy(true);
    const ok = await keepReader().catch(() => false);
    setBusy(false);
    setReady(ok);
    if (ok) toastOk('Чтение планировок загружено и работает без интернета');
    else toastBad(isOnline() ? 'Не удалось загрузить чтение планировок. Попробуйте ещё раз' : 'Интернет пропал, загрузка остановилась. Нажмите ещё раз, когда появится связь');
  };
  if (ready === null) return null;
  if (ready) return <p>Чтение планировок с фото и PDF загружено и работает без интернета.</p>;
  if (!canKeepReader()) return <p>Чтение планировок с фото и PDF загрузится при первом использовании, для этого нужен интернет.</p>;
  return (
    <>
      <p>Чтение планировок с фото и PDF ещё не загружено. Загрузите его заранее, если на объекте не будет связи.</p>
      {online || busy ? <Button disabled={busy} onClick={() => void load()}><IconDownload /> {busy ? 'Загружаем…' : 'Загрузить, около 15 МБ'}</Button> : null}
      <NeedNet>Загрузить можно, когда появится связь.</NeedNet>
    </>
  );
}
