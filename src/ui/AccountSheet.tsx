import { useEffect, useRef, useState } from 'react';
import type { HostMessage } from '../account/host';
import type { AccountMode } from './accountDialog';
import { Sheet } from './common';
import '../styles/accountsheet.css';

const SLOW_MS = 12_000;

export function AccountSheet({ mode, onClose, onEntered }: { mode: AccountMode; onClose: () => void; onEntered: (verified: boolean) => void }) {
  const [title, setTitle] = useState('Аккаунт');
  const [height, setHeight] = useState(0);
  const [slow, setSlow] = useState(() => !navigator.onLine);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent<HostMessage>) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== window.location.origin) return;
      const m = e.data;
      if ('height' in m) setHeight(m.height);
      else if ('title' in m) setTitle(m.title);
      else if ('close' in m) onClose();
      else if ('leave' in m) frame.current?.closest('.sheet-panel')?.querySelector<HTMLElement>('button')?.focus();
      else if ('entered' in m) onEntered(m.entered);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onClose, onEntered]);
  useEffect(() => {
    if (height) return;
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [height]);
  return (
    <Sheet open onClose={onClose} title={title} kind="dialog">
      <div className="acf">
        {!height && <p className="acf-wait" role="status">{slow ? 'Форма входа не загрузилась. Проверьте интернет и откройте её ещё раз.' : 'Открываем форму…'}</p>}
        <iframe ref={frame} tabIndex={0} title={title} src={'./account.html' + (mode === 'up' ? '#new' : '')} height={height} />
      </div>
    </Sheet>
  );
}
