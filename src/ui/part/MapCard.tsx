import type { Part } from '../../core/partdata';
import type { SitePlan } from '../../core/planpoints';
import { spotsOf } from '../../core/partmap';
import { Button } from '../kit';
import '../../styles/part.css';

export function MapCard({ p, plan, onOpen }: { p: Part; plan: SitePlan | undefined; onOpen: () => void }) {
  const total = p.points.reduce((s, q) => s + q.n, 0);
  const done = spotsOf(p, plan).length;
  return (
    <section className="box pm-card" aria-labelledby="pmCard">
      <div className="box-h"><h2 id="pmCard">План</h2>{plan && <span className="num">{done} из {total}</span>}</div>
      <div className="pw-b">
        <p className="muted">{plan ? 'Точки на плане видны в «Порядке»: что делать сейчас и что ещё под напряжением.' : 'Не обязательно. С планом видно, что было и что станет, и какие точки отключены на каждом шаге.'}</p>
        <Button variant="tonal" onClick={onOpen}>{plan ? 'Открыть план' : 'Добавить план'}</Button>
      </div>
    </section>
  );
}
