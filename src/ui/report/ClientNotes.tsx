import type { Calc } from '../../core/types';
import { clientNotes, notesText } from '../../core/explain';
import { Tip } from '../common';
import { Button } from '../kit';
import { toast, toastOk } from '../toast';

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
    <section className="box rep-more cn" aria-labelledby="cn-t">
      <div className="lbl-row">
        <h3 className="sec-t" id="cn-t">Пояснения заказчику</h3>
        <Tip label="О пояснениях">Готовые ответы на вопросы заказчика с числами этого проекта. Прочитайте текст перед отправкой: сам он никуда не уходит и в ссылку на смету не попадает.</Tip>
      </div>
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
    </section>
  );
}
