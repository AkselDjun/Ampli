import { Button } from './kit';
import { useBackOnline } from './online';
import '../styles/client.css';

export interface WaitText {
  title: string;
  text: string;
  net?: boolean;
  retry?: string;
}

export function LinkWait({ className, wait, fail, onRetry, onClose }: { className?: string; wait: string; fail: WaitText | null; onRetry: () => void; onClose: () => void }) {
  useBackOnline(() => { if (fail?.net) onRetry(); });
  return (
    <main className={'owner' + (className ? ' ' + className : '')}>
      <div className="live-wait" role="status">
        <h1>{fail ? fail.title : wait}</h1>
        <p>{fail ? fail.text : 'Это займёт несколько секунд.'}</p>
        {fail && (
          <div className="owner-act">
            {fail.retry && <Button variant="primary" onClick={onRetry}>{fail.retry}</Button>}
            <Button variant="ghost" onClick={onClose}>Открыть Ampli</Button>
          </div>
        )}
      </div>
    </main>
  );
}
