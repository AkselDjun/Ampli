import { useEffect, useRef, useState } from 'react';
import type { Project } from '../core/types';
import { plural } from '../core/format';
import { clearLocation } from '../app/location';
import { cloudHand, cloudView, useCloudView } from '../store/cloudstate';
import { useLib } from '../store/LibContext';
import { libData, libSummary } from '../store/libfile';
import { clearDevice, crewUnsent, libIsFrom, notInCloud, photosHere } from '../store/cleardevice';
import { folderInfo } from '../store/autobackup';
import { forgetAccount, readAccount } from './account';
import { Sheet } from './common';
import { backupText, exportBackup } from './download';
import { NeedNet } from './NeedNet';
import { Button } from './kit';
import '../styles/clearsheet.css';

const NOTE_KEY = 'ampli-cleared-note';

export function takeClearedNote(): string {
  try {
    const note = sessionStorage.getItem(NOTE_KEY) ?? '';
    sessionStorage.removeItem(NOTE_KEY);
    return note;
  } catch (e) {
    void e;
    return '';
  }
}

const leaveNote = (text: string): void => {
  try {
    sessionStorage.setItem(NOTE_KEY, text);
  } catch (e) {
    void e;
  }
};

const KEPT = ' Проекты остались на устройстве.';
const WHY: Record<string, string> = {
  offline: 'Нет связи, поэтому последние правки не проверить. Подключитесь к интернету и повторите.' + KEPT,
  full: 'В браузере закончилось место, последние правки не ушли в аккаунт. Удалите лишние проекты и повторите.' + KEPT,
  'signed-out': 'Вход устарел. Войдите в аккаунт ещё раз и повторите.' + KEPT,
  unverified: 'Сначала подтвердите почту по ссылке из письма: без этого проекты не сохраняются в аккаунт.' + KEPT
};
const FAILED = 'Не удалось сохранить последние правки в аккаунт. Повторите через минуту.' + KEPT;
const PARTLY = 'Вы вышли из аккаунта, но убрать удалось не всё. Повторите или очистите данные сайта в настройках браузера.';

type Step = '' | 'copy' | 'save' | 'erase';

export function ClearSheet({ list, onClose }: { list: Project[]; onClose: () => void }) {
  const { lib } = useLib();
  const [account] = useState(readAccount);
  const [photos, setPhotos] = useState(0);
  const [folder, setFolder] = useState('');
  const [withLib, setWithLib] = useState(false);
  const [step, setStep] = useState<Step>('');
  const [left, setLeft] = useState(false);
  const [bad, setBad] = useState('');
  const [copied, setCopied] = useState(false);
  const latest = useRef(list);
  useEffect(() => { latest.current = list; }, [list]);
  const own = list.filter(p => !p.sample);
  const fromAccount = libIsFrom(lib, account);
  const view = useCloudView();
  const inCloud = view.lib === 'ok';
  const images = view.img || (!lib.brand.sign && !lib.brand.stamp);

  useEffect(() => {
    let live = true;
    void photosHere(latest.current.filter(p => !p.sample)).then(n => live && setPhotos(n), () => undefined);
    void folderInfo().then(f => live && setFolder(f?.name ?? ''), () => undefined);
    return () => { live = false; };
  }, []);

  const copy = async () => {
    setStep('copy');
    setBad('');
    const done = await exportBackup(latest.current, Date.now(), libData(lib));
    setCopied(!!done);
    if (!done) setBad('Не удалось подготовить резервную копию. Повторите или освободите место на устройстве.');
    else if (done.over) setBad(backupText(done) + '. С этого устройства эти фото удалятся навсегда. Если они нужны, нажмите «Остаться».');
    setStep('');
  };

  const saved = async (): Promise<string> => {
    const hand = cloudHand();
    if (!hand) return cloudView().phase === 'other-tab' ? 'Проекты сохраняет другая вкладка Ampli. Закройте её и повторите.' + KEPT : FAILED;
    const code = await hand.flush();
    if (code) return WHY[code] ?? FAILED;
    const names = await notInCloud(latest.current);
    if (names.length) return 'Не сохранены в аккаунт: ' + names.map(n => '«' + n + '»').join(', ') + '. Сохраните их файлом и удалите или выйдите обычной кнопкой «Выйти».' + KEPT;
    if (await crewUnsent()) return 'Отметки по объектам бригады ещё не отправлены. Повторите через минуту.' + KEPT;
    if (withLib && inCloud && cloudView().lib !== 'ok') return 'Не удалось сохранить последние правки «Моих данных» в аккаунт. Повторите через минуту или снимите отметку.' + KEPT;
    return (await hand.leave()) ? '' : FAILED;
  };

  const go = async () => {
    setBad('');
    if (!left) {
      setStep('save');
      const why = await saved().catch(() => FAILED);
      if (why) {
        setBad(why);
        setStep('');
        return;
      }
      setLeft(true);
    }
    setStep('erase');
    try {
      await clearDevice(withLib || fromAccount);
    } catch (e) {
      void e;
      setBad(PARTLY);
      setStep('');
      return;
    }
    forgetAccount();
    leaveNote('Вы вышли. Проекты убраны с этого устройства и остались в аккаунте');
    clearLocation();
    window.location.reload();
  };

  const busy = step !== '';
  return (
    <Sheet open onClose={() => { if (!busy) onClose(); }} title="Выйти и убрать проекты?" kind="dialog" footer={
      <>
        <Button variant="quiet" disabled={busy || left} onClick={onClose}>Остаться</Button>
        <Button variant="danger" busy={step === 'save' || step === 'erase'} disabled={step === 'copy'} onClick={() => void go()}>{step === 'save' ? 'Сохраняем в аккаунт…' : step === 'erase' ? 'Убираем…' : 'Выйти и убрать'}</Button>
      </>
    }>
      <div className="clr">
        <NeedNet>Перед выходом Ampli проверяет, что все проекты сохранены в аккаунт. Для этого нужна связь.</NeedNet>
        <p>{own.length ? own.length + ' ' + plural(own.length, ['проект останется', 'проекта останутся', 'проектов останутся']) + ' в аккаунте ' : 'Вы выйдете из аккаунта '}{account?.email}. С этого устройства исчезнут проекты, фото и автокопии.</p>
        {photos > 0 && (
          <div className="clr-warn">
            <p>Фото ({photos}) есть только на этом устройстве и удалятся навсегда. Если они нужны, сначала сохраните копию.</p>
            <Button variant="tonal" busy={step === 'copy'} disabled={left || step === 'save' || step === 'erase'} onClick={() => void copy()}>{step === 'copy' ? 'Готовим копию…' : copied ? 'Сохранить копию ещё раз' : 'Сохранить резервную копию'}</Button>
          </div>
        )}
        {!fromAccount && (
          <label className="clr-lib">
            <input type="checkbox" checked={withLib} disabled={busy} onChange={e => setWithLib(e.target.checked)} />
            <span>Удалить и «Мои данные»: реквизиты, подпись, цены и шаблоны ({libSummary(lib)}). {inCloud ? (images ? 'В аккаунте они останутся' : 'В аккаунте они останутся, кроме подписи и печати') : 'В аккаунте их нет'}</span>
          </label>
        )}
        {folder && <p className="clr-note">Файлы автокопий в папке «{folder}» останутся на диске.</p>}
        <div role="alert">{bad && <p className="clr-bad">{bad}</p>}</div>
        <div role="status" className="vh">{copied && !busy ? 'Резервная копия подготовлена' : ''}</div>
      </div>
    </Sheet>
  );
}
