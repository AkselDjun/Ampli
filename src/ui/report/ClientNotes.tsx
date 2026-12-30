import type { Calc } from '../../core/types';
import { clientNotes, notesText } from '../../core/explain';
import { Button } from '../kit';
import { toast, toastOk } from '../toast';
import '../../styles/fold.css';

const copy = async (text: string, done: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toastOk(done);
  } catch (e) {
    void e;
    toast(text);
  }
};

export function ClientNotes({ a, skip }: { a: Calc; skip: ReadonlySet<string> }) {
  const list = clientNotes(a, skip);
  if (!list.length) return null;
  return (
    <details className="box est-f cn">
      <summary><h3>Пояснения заказчику <span className="sec-n">{list.length}</span></h3></summary>
      <div className="est-f-b">
      <p className="muted">Готовые ответы с числами этого проекта. В ссылку на смету они не попадают, прочитайте текст перед отправкой.</p>
      <div className="cn-list">
        {list.map(x => (
          <details key={x.id}>
            <summary>{x.title}</summary>
            <p>{x.text}</p>
            <Button size="sm" variant="tonal" aria-label={'Скопировать: ' + x.title} onClick={() => void copy(x.text, 'Пояснение скопировано')}>Скопировать</Button>
          </details>
        ))}
      </div>
      <Button size="sm" onClick={() => void copy(notesText(list), 'Скопированы все пояснения: ' + list.length)}>Скопировать все</Button>
      </div>
    </details>
  );
}
