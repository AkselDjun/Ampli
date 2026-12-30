import { useState } from 'react';
import { NOTE_MAX } from '../core/problem';
import { dfmt } from '../core/format';
import { clearErrors, readErrors } from '../store/errlog';
import { ArmButton, Sheet } from './common';
import { download } from './download';
import { Button, Field, buttonClass } from './kit';
import { IconDownload } from './Icons';
import { NeedNet } from './NeedNet';
import { problemFile, shareProblem } from './problem';
import { canShareFile } from './shareFile';
import { SUPPORT_URL } from './release';
import { toastBad, toastOk } from './toast';

const countText = (n: number): string => {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return n + ' ошибка';
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return n + ' ошибки';
  return n + ' ошибок';
};

export function ProblemSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [log, setLog] = useState(readErrors);
  const [note, setNote] = useState('');
  const [share] = useState(() => canShareFile('ampli.txt', 'Ampli'));
  const [busy, setBusy] = useState(false);
  const last = log.length ? log.reduce((a, b) => (b.t > a.t ? b : a)) : null;
  const save = async () => {
    setBusy(true);
    try {
      const f = await problemFile(note);
      download(f.name, f.text, 'text/plain;charset=utf-8');
      toastOk('Отчёт скачан. Приложите файл к сообщению разработчику');
    } catch (e) {
      void e;
      toastBad('Не удалось подготовить отчёт. Попробуйте ещё раз');
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    setBusy(true);
    try {
      const f = await problemFile(note);
      if ((await shareProblem(f.name, f.text)) === 'sent') toastOk('Отчёт отправлен');
    } catch (e) {
      void e;
      toastBad('Не удалось отправить отчёт. Скачайте его и отправьте файлом');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Сообщить о проблеме" kind="dialog" footer={(
      <>
        <span className="foot-st">Проектов, адресов и контактов в отчёте нет</span>
        <Button variant={share ? 'default' : 'primary'} busy={busy} onClick={() => void save()}><IconDownload />Скачать отчёт</Button>
        {share && <Button variant="primary" busy={busy} onClick={() => void send()}>Отправить отчёт</Button>}
      </>
    )}>
      <p className="muted" role="status">
        {last ? 'На этом устройстве записано: ' + countText(log.length) + ', последняя ' + dfmt(last.t) + '.' : 'Ошибок на этом устройстве не записано.'}
      </p>
      <div className="meta-grid">
        <Field id="problemNote" label="Что случилось, необязательно" wide hint="Например: после добавления группы не открывается смета">
          <textarea id="problemNote" rows={3} maxLength={NOTE_MAX} value={note} onChange={e => setNote(e.target.value)} />
        </Field>
      </div>
      <NeedNet>Скачайте отчёт и отправьте его, когда появится связь.</NeedNet>
      <div className="data-row problem-act">
        <a className={buttonClass('tonal')} href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">Написать разработчику</a>
        {log.length > 0 && <ArmButton variant="quiet" label="Очистить журнал" armedLabel="Очистить? Нажмите ещё раз" onRun={() => { clearErrors(); setLog([]); toastOk('Журнал ошибок очищен'); }} />}
      </div>
    </Sheet>
  );
}
