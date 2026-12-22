import { useEffect, useRef } from 'react';
import { Button } from './kit';
import { setStatsChoice, track, trackPage, useStatsChoice } from './stats';
import '../styles/stats.css';

export interface StatsProps {
  page: string;
  ask: boolean;
  print?: string;
  stage?: { id: string; n: number };
}

export function StatsAsk({ page, ask, print, stage }: StatsProps) {
  const choice = useStatsChoice();
  useEffect(() => {
    trackPage(page);
  }, [page, choice]);
  useEffect(() => {
    if (print) track('print_document', { kind: print });
  }, [print]);
  const id = stage?.id;
  const n = stage?.n;
  const seen = useRef({ id, n });
  useEffect(() => {
    const was = seen.current;
    seen.current = { id, n };
    if (n !== undefined && was.id === id && was.n !== n) track('project_stage', { stage: n });
  }, [id, n]);
  if (choice || !ask) return null;
  return (
    <section className="stats-ask" aria-label="Статистика использования">
      <p><b>Разрешить статистику использования?</b></p>
      <p>Google Analytics посчитает, какие разделы открывают и что печатают. Проекты, адреса и цены не отправляются.</p>
      <div className="stats-ask-a">
        <Button onClick={() => setStatsChoice('no')}>Отклонить</Button>
        <Button onClick={() => setStatsChoice('yes')}>Разрешить</Button>
      </div>
    </section>
  );
}
