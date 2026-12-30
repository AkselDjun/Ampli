import { useEffect, useState } from 'react';
import type { Project } from '../core/types';
import { AUTO_KEEP } from '../core/autobackup';
import { dfmt, plural } from '../core/format';
import { whenLabel } from '../core/recent';
import { allowFolder, autoBackup, autoCopies, autoCopyText, chooseFolder, folderInfo, folderSupported, forgetFolder, oldSamples } from '../store/autobackup';
import type { AutoCopy, FolderPerm } from '../store/autobackup';
import { ArmButton, DoneFoot, Sheet } from './common';
import { download } from './download';
import { SecTitle } from './fields';
import { Button } from './kit';
import { IconDownload, IconFolder } from './Icons';
import { toastBad, toastOk } from './toast';
import '../styles/autobackup.css';

const two = (n: number): string => String(n).padStart(2, '0');
const time = (t: number): string => {
  const d = new Date(t);
  return two(d.getHours()) + ':' + two(d.getMinutes());
};
const size = (b: number): string => (b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' КБ' : (b / 1048576).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' МБ');
const readState = () => Promise.all([autoCopies(), folderInfo(), oldSamples()]);
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

export function copyTitle(c: AutoCopy, now: number): string {
  return cap(whenLabel(c.at, now)) + ', ' + time(c.at);
}

export function copySub(c: AutoCopy): string {
  const parts = [c.projects + ' ' + plural(c.projects, ['проект', 'проекта', 'проектов'])];
  if (c.photos) parts.push(c.photos + ' фото');
  parts.push(size(c.size));
  return parts.join(' · ');
}

export function AutoBackupSheet({ open, onClose, list, onRestore }: { open: boolean; onClose: () => void; list: Project[]; onRestore: (text: string) => void | Promise<void> }) {
  const [copies, setCopies] = useState<AutoCopy[] | null>(null);
  const [folder, setFolder] = useState<{ name: string; perm: FolderPerm } | null>(null);
  const [old, setOld] = useState<(AutoCopy & { text: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const can = folderSupported();
  const reload = () => readState().then(([c, f, o]) => {
    setCopies(c);
    setOld(o);
    setFolder(f);
    setNow(Date.now());
  });
  useEffect(() => {
    if (!open) return;
    let live = true;
    void readState().then(([c, f, o]) => {
      if (!live) return;
      setCopies(c);
      setOld(o);
      setFolder(f);
      setNow(Date.now());
    });
    return () => { live = false; };
  }, [open]);
  const own = list.some(p => !p.sample);
  const makeNow = async () => {
    setBusy(true);
    const r = await autoBackup(list, Date.now(), true);
    setBusy(false);
    await reload();
    if (!r) toastBad('Не удалось сохранить копию в браузере');
    else if (r.folder === 'written') toastOk('Копия сохранена в браузере и в папке');
    else if (r.folder === 'failed') toastBad('Копия сохранена в браузере, а в папку записать не удалось');
    else toastOk('Копия сохранена в браузере');
  };
  const pick = async () => {
    const f = await chooseFolder();
    if (!f) return;
    toastOk('Копии будут сохраняться в папку «' + f.name + '»');
    await makeNow();
  };
  const allow = async () => {
    if (await allowFolder()) await makeNow();
    else {
      toastBad('Запись в папку не разрешена. Копии остаются в браузере');
      await reload();
    }
  };
  const restore = async (c: AutoCopy) => {
    const text = await autoCopyText(c.day);
    if (text) await onRestore(text);
    else toastBad('Копия не найдена. Обновите список');
  };
  const save = async (c: AutoCopy) => {
    const text = await autoCopyText(c.day);
    if (text) download('ampli-backup-' + c.day + '.json', text, 'application/json');
    else toastBad('Копия не найдена. Обновите список');
  };
  const status = copies === null ? 'Загружаю копии…' : copies.length ? 'Копий: ' + copies.length + ' из ' + AUTO_KEEP : 'Копий пока нет';
  return (
    <Sheet open={open} onClose={onClose} title="Автокопии" kind="dialog" footer={<DoneFoot onDone={onClose} status={status} />}>
      <div className="abk">
        <p className="abk-lead">Ampli сам сохраняет копию всех проектов, фото и «Моих данных» после изменений, не чаще раза в час. Хранится последняя копия каждого дня за {AUTO_KEEP} дней.</p>
        {can && (
          <section className="abk-sec" aria-labelledby="abkFolderT">
            <SecTitle id="abkFolderT">Папка на компьютере</SecTitle>
            {!folder && <p className="abk-none">Копии в браузере пропадут, если очистить его данные. Выберите папку, и Ampli будет сам класть в неё файл копии.</p>}
            {folder && folder.perm === 'granted' && <p className="abk-none">Копии сохраняются в папку «{folder.name}». Файлы старше {AUTO_KEEP} дней Ampli удаляет сам.</p>}
            {folder && folder.perm !== 'granted' && <p className="abk-none">Папка «{folder.name}» выбрана, но браузер просит разрешить запись после перезапуска.</p>}
            <div className="data-row">
              {!folder && <Button variant="tonal" onClick={() => void pick()}><IconFolder />Выбрать папку</Button>}
              {folder && folder.perm !== 'granted' && <Button variant="tonal" onClick={() => void allow()}>Разрешить запись в папку</Button>}
              {folder && <Button variant="ghost" onClick={() => void pick()}>Выбрать другую папку</Button>}
              {folder && <ArmButton variant="quiet" label="Не сохранять в папку" armedLabel="Не сохранять? Нажмите ещё раз" onRun={() => { void forgetFolder().then(reload); toastOk('Копии сохраняются только в браузере'); }} />}
            </div>
          </section>
        )}
        <section className="abk-sec" aria-labelledby="abkListT">
          <SecTitle id="abkListT">Копии в браузере</SecTitle>
          {copies && copies.length === 0 && <p className="abk-none">{own ? 'Первая копия появится вскоре после изменений в проекте.' : 'Копии появятся, когда вы создадите свой проект.'}</p>}
          {copies && copies.length > 0 && (
            <ul className="abk-list" aria-label="Автокопии">
              {copies.map(c => (
                <li key={c.day}>
                  <div className="abk-when"><b>{copyTitle(c, now)}</b><span>{copySub(c)}</span></div>
                  <div className="abk-act">
                    <ArmButton size="sm" label="Вернуть удалённые" armedLabel="Вернуть? Нажмите ещё раз" onRun={() => void restore(c)} />
                    <Button size="sm" variant="ghost" aria-label={'Скачать копию: ' + copyTitle(c, now)} onClick={() => void save(c)}><IconDownload />Скачать</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="abk-none">«Вернуть удалённые» добавляет проекты из копии, которых нет на устройстве. Проекты, которые есть, не меняются.</p>
          {own && <div className="data-row"><Button busy={busy} onClick={() => void makeNow()}>{busy ? 'Сохраняю…' : 'Сохранить копию сейчас'}</Button></div>}
        </section>
        {old && (
          <section className="abk-sec" aria-labelledby="abkOldT">
            <SecTitle id="abkOldT">Прежние примеры</SecTitle>
            <p className="abk-none">Копия сделана {dfmt(old.at)} перед заменой на новые примеры. После возврата они станут обычными проектами.</p>
            <div className="data-row">
              <Button size="sm" onClick={() => void onRestore(old.text)}>Вернуть прежние примеры</Button>
              <Button size="sm" variant="ghost" aria-label="Скачать копию прежних примеров" onClick={() => download('ampli-old-examples.json', old.text, 'application/json')}><IconDownload />Скачать</Button>
            </div>
          </section>
        )}
      </div>
    </Sheet>
  );
}
