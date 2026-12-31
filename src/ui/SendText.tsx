import { TELEGRAM_MAX, linkApart, telegramUrl, viberUrl } from '../core/message';
import { toast, toastOk } from './toast';
import { NeedNet } from './NeedNet';
import { Button } from './kit';

export function SendText({ id, text, url = '', onText, onSent }: { id: string; text: string; url?: string; onText: (t: string) => void; onSent?: () => void }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toastOk('Текст скопирован');
      onSent?.();
    } catch (e) {
      void e;
      toast('Выделите текст и скопируйте его вручную');
    }
  };
  const apart = linkApart(text, url);
  const viber = async () => {
    onSent?.();
    if (!apart) return;
    try {
      await navigator.clipboard.writeText(url);
      toastOk('Ссылка скопирована, вставьте её в чат Viber вторым сообщением');
    } catch (e) {
      void e;
      toast('Скопируйте ссылку из текста и вставьте её в чат Viber вторым сообщением');
    }
  };
  const other = async () => {
    try {
      await navigator.share({ text });
      onSent?.();
    } catch (e) {
      void e;
    }
  };
  return (
    <div className="send">
      <label className="lbl" htmlFor={id}>Текст сообщения</label>
      <textarea id={id} className="send-text" value={text} onChange={e => onText(e.target.value)} />
      <NeedNet>Скопируйте текст и отправьте его, когда появится связь.</NeedNet>
      {apart && <p className="muted">{url.length > TELEGRAM_MAX ? 'Ссылка длинная. Telegram разделит её на части, и она не откроется: отправьте её почтой. ' : ''}В Viber ссылка не помещается в готовое сообщение: Ampli скопирует её, вставьте её вторым сообщением.</p>}
      <div className="data-row">
        <a className="btn tonal send-viber" href={viberUrl(text, url)} onClick={() => void viber()}>Viber</a>
        <a className="btn tonal send-tg" href={telegramUrl(text, url)} target="_blank" rel="noopener noreferrer" onClick={onSent}>Telegram</a>
        {typeof navigator.share === 'function' && <Button onClick={() => void other()}>Другое приложение</Button>}
        <Button onClick={() => void copy()}>Копировать текст</Button>
      </div>
    </div>
  );
}
