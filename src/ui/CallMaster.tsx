import { useId, useState } from 'react';
import type { CallReason, PassPage } from '../core/panelpass';
import { CALL_NOTE_MAX, CALL_REASONS, callText, mailUrl, smsUrl, telUrl, telegramChat, viberChat } from '../core/panelpass';
import { ChoiceField } from './fields';
import { Field, Button } from './kit';
import { NeedNet } from './NeedNet';
import { toast, toastOk } from './toast';

const REASONS = CALL_REASONS.map(r => [r.id, r.label] as [CallReason, string]);

const copyText = async (text: string, done: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(text);
    toastOk(done);
  } catch (e) {
    void e;
    toast('Не удалось скопировать. Выделите текст сообщения и скопируйте его вручную');
  }
};

export function CallMaster({ page, groups }: { page: PassPage; groups: string[] }) {
  const id = useId();
  const { master } = page;
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<CallReason>('trip');
  const [group, setGroup] = useState('');
  const [note, setNote] = useState('');
  const tel = telUrl(master.phone);
  const msg = callText(page, reason, group, note);
  const mail = mailUrl(master.email, msg);
  const share = async () => {
    try {
      await navigator.share({ text: msg });
    } catch (e) {
      void e;
    }
  };
  return (
    <section className="pp-master" aria-labelledby={id + 'h'}>
      <div className="pp-m-h">
        <h2 id={id + 'h'}>Вызвать мастера</h2>
        {(master.name || master.phone) && <p>{master.name}{master.name && master.phone && ', '}{master.phone && <span className="pp-tel">{master.phone}</span>}</p>}
      </div>
      <div className="pp-m-a">
        {tel && <a className="btn primary" href={tel}>Позвонить</a>}
        <Button variant={tel ? 'default' : 'primary'} aria-expanded={open} aria-controls={id + 'f'} onClick={() => setOpen(!open)}>Написать</Button>
      </div>
      {open && (
        <div className="pp-m-f" id={id + 'f'}>
          <ChoiceField<CallReason> name={id + 'r'} label="Что случилось" value={reason} items={REASONS} onChange={setReason} />
          {groups.length > 0 && (
            <Field id={id + 'g'} label="Группа">
              <select id={id + 'g'} value={group} onChange={e => setGroup(e.target.value)}>
                <option value="">Не знаю</option>
                {groups.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </Field>
          )}
          <Field id={id + 'n'} label="Подробности">
            <textarea id={id + 'n'} rows={3} maxLength={CALL_NOTE_MAX} value={note} placeholder="Например: выключается, когда работает чайник" onChange={e => setNote(e.target.value)} />
          </Field>
          <div className="pp-m-msg">
            <span id={id + 'm'}>Сообщение мастеру</span>
            <p aria-labelledby={id + 'm'}>{msg}</p>
          </div>
          <NeedNet>{tel ? 'Позвоните или отправьте СМС: для них нужна только мобильная связь.' : 'Скопируйте сообщение и отправьте его, когда появится связь.'}</NeedNet>
          <div className="pp-m-send">
            {tel && <a className="btn" href={smsUrl(master.phone, msg)}>СМС</a>}
            {tel && <a className="btn" href={viberChat(master.phone)} onClick={() => { void copyText(msg, 'Текст скопирован. Вставьте его в чат Viber'); }}>Viber</a>}
            {tel && <a className="btn" href={telegramChat(master.phone, msg)} target="_blank" rel="noopener noreferrer">Telegram</a>}
            {mail && <a className="btn" href={mail}>Почта</a>}
            {typeof navigator.share === 'function' && <Button onClick={() => void share()}>Другое приложение</Button>}
            <Button onClick={() => void copyText(msg, 'Текст скопирован')}>Скопировать текст</Button>
          </div>
        </div>
      )}
    </section>
  );
}
