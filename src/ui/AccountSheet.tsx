import { useEffect, useRef, useState } from 'react';
import type { HostMessage } from '../account/host';
import type { AccountMode } from './accountDialog';
import { Sheet } from './common';
import { Button } from './kit';
import '../styles/accountsheet.css';

const SLOW_MS = 12_000;

export function AccountSheet({ mode, onClose, onClear, onEntered }: { mode: AccountMode; onClose: () => void; onClear: () => void; onEntered: (verified: boolean) => void }) {
  const [title, setTitle] = useState('Аккаунт');
  const [height, setHeight] = useState(0);
  const [slow, setSlow] = useState(() => !navigator.onLine);
  const [turn, setTurn] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent<HostMessage>) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== window.location.origin) return;
      const m: HostMessage | string | null = e.data;
      if (typeof m !== 'object' || !m) return;
      if ('height' in m) setHeight(m.height);
      else if ('title' in m) setTitle(m.title);
      else if ('close' in m) onClose();
      else if ('clear' in m) onClear();
      else if ('leave' in m) frame.current?.closest('.sheet-panel')?.querySelector<HTMLElement>('button')?.focus();
      else if ('entered' in m) onEntered(m.entered);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onClose, onClear, onEntered]);
  useEffect(() => {
    if (height) return;
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [height, turn]);
  return (
    <Sheet open onClose={onClose} title={title} kind="dialog">
      <div className="acf">
        {!height && slow && <Button onClick={() => { setSlow(false); setTurn(n => n + 1); }}>Загрузить ещё раз</Button>}
        {!height && <p className="acf-wait" role="status">{slow ? 'Форма входа не загрузилась. Проверьте интернет и попробуйте ещё раз.' : 'Открываем форму…'}</p>}
        <iframe key={turn} ref={frame} tabIndex={0} title={title} src={'./account.html' + (mode === 'up' ? '#new' : '')} height={height} />
      </div>
    </Sheet>
  );
}
