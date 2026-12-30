import type { Project } from '../core/types';
import { newSignCode, showCode } from '../core/signcode';
import { Tip } from './common';
import { Button } from './kit';
import { toast, toastOk } from './toast';
import '../styles/client.css';

export function SignCode({ p, busy = false, onNew }: { p: Project; busy?: boolean; onNew?: (code: string) => void }) {
  const code = p.signCode;
  if (!code) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toastOk('Код скопирован. Отправьте его отдельно от ссылки');
    } catch (e) {
      void e;
      toast('Код: ' + showCode(code));
    }
  };
  return (
    <div className="code-box" role="group" aria-label="Код для согласования">
      <div className="live-h">
        <span className="code-t">Код для согласования <Tip label="Зачем нужен код">По ссылке смету может открыть любой, кому её переслали. Согласовать смету или изменения можно только с кодом. Заказчику нужен один и тот же код на весь объект. Если код узнал посторонний, создайте новый: прежний перестанет подходить.</Tip></span>
        <b className="code-n">{showCode(code)}</b>
      </div>
      <p className="muted">Сообщите код заказчику лично или по телефону, а не вместе со ссылкой.</p>
      <div className="data-row">
        <Button size="sm" variant="tonal" onClick={() => void copy()}>Скопировать код</Button>
        {onNew && <Button size="sm" variant="quiet" disabled={busy} onClick={() => onNew(newSignCode(code))}>Создать новый код</Button>}
      </div>
    </div>
  );
}
