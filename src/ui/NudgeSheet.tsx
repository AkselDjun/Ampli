import { useState } from 'react';
import type { Project } from '../core/types';
import type { Action } from '../store/reducer';
import { nudgeText, waitInfo, waitLabel } from '../core/nudge';
import { dfmt, fmt } from '../core/format';
import { Sheet } from './common';
import { Button } from './kit';
import { SendText } from './SendText';
import { useNow } from './now';
import '../styles/client.css';

export function NudgeSheet({ p, dispatch, onClose }: { p: Project; dispatch: (a: Action) => void; onClose: () => void }) {
  const now = useNow();
  const [text, setText] = useState(() => nudgeText(p));
  const w = waitInfo(p, now);
  const facts = [p.sent ? 'отправлена ' + dfmt(p.sent.at) : '', p.sent?.total ? fmt(p.sent.total, 2) + ' BYN' : ''].filter(Boolean).join(', ');
  return (
    <Sheet
      open
      onClose={onClose}
      title="Напомнить о смете"
      kind="dialog"
      historyLayer={false}
      footer={<><span className="foot-st" /><Button variant="primary" onClick={onClose}>Готово</Button></>}
    >
      <p><b>{p.name || 'Без названия'}</b>{facts && ': ' + facts}</p>
      {w && <p className="muted" role="status">{waitLabel(w)}</p>}
      <div className="share">
        <SendText id="nudge-text" text={text} onText={setText} onSent={() => dispatch({ t: 'nudged', id: p.id, at: Date.now() })} />
      </div>
    </Sheet>
  );
}
