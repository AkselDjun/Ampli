import { useMemo, useState } from 'react';
import type { Calc, Project } from '../../core/types';
import { flatLevels } from '../../core/roomplan';
import { groupTags } from './groups';
import { FlatList, FlatView } from './FlatView';
import '../../styles/cabinet.css';

export function CabFlat({ p, a }: { p: Project; a: Calc }) {
  const levels = flatLevels(p.plan);
  const [at, setAt] = useState(levels[0] ?? 0);
  const [sel, setSel] = useState('');
  const groups = useMemo(() => groupTags(a), [a]);
  const plan = p.plan;
  if (!plan) return null;
  const go = (i: number) => {
    setAt(i);
    setSel('');
  };
  return (
    <div className="cab-sec v3-cab">
      <h2>{p.cfg.obj === 'house' ? 'Дом в 3D' : 'Квартира в 3D'}</h2>
      <p className="pp-note">Комнаты, розетки, выключатели, свет и кабель по плану мастера. Мебель, отделка и свет из окон показаны для примера. Если точка нужна в другом месте, скажите мастеру до начала работ.</p>
      {levels.length > 1 && (
        <div className="v3-floors" role="group" aria-label="Этажи">
          {levels.map(i => <button key={i} type="button" className="chip" aria-pressed={i === at} onClick={() => go(i)}>{plan.levels[i].name}</button>)}
        </div>
      )}
      <div className="v3-frame"><FlatView plan={plan} i={at} lines={p.lines} groups={groups} sel={sel} onSel={setSel} bare={p.cfg.method === 'open'} /></div>
      <FlatList plan={plan} i={at} lines={p.lines} groups={groups} sel={sel} onSel={setSel} />
    </div>
  );
}
