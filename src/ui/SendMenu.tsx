import { Suspense, useEffect, useRef, useState } from 'react';
import { IconClose, IconDown, IconDownload, IconLink, IconQr, IconSend, IconShare } from './Icons';
import { MenuButton } from './MenuButton';
import type { MenuItem } from './MenuButton';
import { IconButton } from './kit';
import { Qr } from './parts';
import { SendText } from './SendText';
import { toast, toastOk } from './toast';
import '../styles/send.css';

export interface SendFile {
  name: string;
  save: () => void;
  send?: () => void;
}

type Shown = { k: 'text'; url: string; own: string | null } | { k: 'qr' | 'link'; url: string };

export function SendMenu({ id, label, face = label, url, text, link = 'Ссылка', linkHint, qr, first = [], file, main, shown, onShare }: {
  id: string;
  label: string;
  face?: string;
  url: () => string;
  text: (url: string) => string;
  link?: string;
  linkHint?: string;
  qr?: { label: string; big: string };
  first?: MenuItem[];
  file?: SendFile;
  main?: boolean;
  shown?: boolean;
  onShare?: () => void;
}) {
  const [on, setOn] = useState<Shown | null>(() => (shown ? { k: 'text', url: url(), own: null } : null));
  const ta = useRef<HTMLTextAreaElement>(null);
  const manual = on?.k === 'link';
  useEffect(() => {
    if (!manual || !ta.current) return;
    ta.current.focus();
    ta.current.select();
  }, [manual]);
  const copy = async () => {
    const u = url();
    try {
      await navigator.clipboard.writeText(u);
      setOn(null);
      onShare?.();
      toastOk('Ссылка скопирована');
    } catch (e) {
      void e;
      setOn({ k: 'link', url: u });
      onShare?.();
      toast('Ссылка выделена, скопируйте её вручную');
    }
  };
  const share: MenuItem[] = [
    { id: 'copy', label: 'Скопировать ссылку', hint: linkHint, icon: <IconLink />, run: () => void copy() },
    { id: 'text', label: 'Viber или Telegram', hint: 'Ссылка с текстом сообщения', icon: <IconSend />, run: () => { setOn({ k: 'text', url: url(), own: null }); onShare?.(); } },
    ...(qr ? [{ id: 'qr', label: 'QR-код', hint: 'Для телефона рядом с вами', icon: <IconQr />, run: () => { setOn({ k: 'qr', url: url() }); onShare?.(); } }] : [])
  ];
  const files: MenuItem[] = file ? [
    { id: 'save', label: 'Сохранить в файл', hint: file.name, icon: <IconDownload />, run: file.save },
    ...(file.send ? [{ id: 'send', label: 'Отправить файл', hint: 'Через мессенджер или почту', icon: <IconShare />, run: file.send }] : [])
  ] : [];
  return (
    <>
      <MenuButton
        className={'btn send-b ' + (main ? 'primary' : 'tonal')}
        label={label}
        trigger={<><IconSend />{face}<IconDown className="dd-c" /></>}
        groups={[{ id: 'first', items: first }, { id: 'share', items: share }, { id: 'file', items: files }]}
      />
      {on && (
        <div className="send-p">
          <IconButton className="send-x" label="Скрыть" onClick={() => setOn(null)}><IconClose /></IconButton>
          {on.k === 'link' && <textarea ref={ta} readOnly value={on.url} aria-label={link} />}
          {on.k === 'qr' && qr && <Suspense fallback={null}><Qr text={on.url} label={qr.label} tooBig={qr.big} /></Suspense>}
          {on.k === 'text' && <SendText id={id} text={on.own ?? text(on.url)} url={on.url} onText={own => setOn({ ...on, own })} />}
        </div>
      )}
    </>
  );
}
