import { Suspense, useState } from 'react';
import { panelView } from '../../core/boards';
import { PanelPick } from '../PanelPick';
import { execTitle } from '../../core/profile';
import type { Calc, Project } from '../../core/types';
import { inOf } from '../../core/protection';
import { useLib } from '../../store/LibContext';
import { Schematic } from '../Schematic';
import { DrawingA3 } from '../parts';
import { Button, Pill, SumCard } from '../kit';
import { Facts } from '../Facts';
import { Tip } from '../common';
import { RepLayout } from './RepLayout';

export function SchemeTab({ p: whole, a: all }: { p: Project; a: Calc }) {
  const [board, setBoard] = useState('');
  const { p, a } = panelView(whole, all, board);
  const [a3, setA3] = useState(false);
  const { lib } = useLib();
  const company = execTitle(lib.brand);
  return (
    <RepLayout side={(
      <SumCard title="Лист А3" pill={<Pill tone="none">ГОСТ 21.613-2014</Pill>} className="rep-card rep-after">
        <Facts items={[
          ['Групп', a.rows.filter(x => x.r.In).length],
          ['УЗО', a.uzos.length || 'нет'],
          ['Вводной автомат', inOf(a)],
          ['Организация', company || 'не указана', !company]
        ]} />
        <Button variant="tonal" aria-expanded={a3} onClick={() => setA3(v => !v)}>{a3 ? 'Скрыть лист А3' : 'Показать лист А3'}</Button>
      </SumCard>
    )}>
      <PanelPick lines={whole.lines} a={all} cur={all.subs?.some(s => s.l.id === board) ? board : ''} onPick={setBoard} />
      <h3 className="sec-t">Однолинейная схема<Tip label="О листе А3">На листе А3 схема, таблица групп и основная надпись. Организация берётся из «Моих данных», разработчик из карточки проекта.</Tip></h3>
      <p className="muted schem-hint">Схема шире экрана: листайте её вбок или поверните телефон.</p>
      <div className="schem-wrap" role="region" aria-label="Однолинейная схема, прокручивается" tabIndex={0}><Schematic a={a} /></div>
      {a3 && (
        <section className="a3-prev" aria-labelledby="a3-h">
          <h3 className="sec-t" id="a3-h">Лист А3 со штампом</h3>
          <div className="a3-wrap"><Suspense fallback={null}><DrawingA3 p={p} a={a} company={company} /></Suspense></div>
        </section>
      )}
    </RepLayout>
  );
}
