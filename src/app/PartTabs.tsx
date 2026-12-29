import { IconCart, IconDone, IconDoc, IconList, IconPanel } from '../ui/Icons';
import type { PartTab } from '../ui/part/PartHome';

export function PartTabs({ tab, onTab }: { tab: PartTab | null; onTab: (t: PartTab) => void }) {
  return (
    <nav className="tabs" aria-label="Разделы">
      <button className="tab" type="button" aria-current={tab === 'work' ? 'page' : undefined} onClick={() => onTab('work')}><IconList /><span>Работы</span></button>
      <button className="tab" type="button" aria-current={tab === 'panel' ? 'page' : undefined} onClick={() => onTab('panel')}><IconPanel /><span>Щиток</span></button>
      <button className="tab" type="button" aria-current={tab === 'plan' ? 'page' : undefined} onClick={() => onTab('plan')}><IconCart /><span>Решение</span></button>
      <button className="tab" type="button" aria-current={tab === 'steps' ? 'page' : undefined} onClick={() => onTab('steps')}><IconDone /><span>Порядок</span></button>
      <button className="tab" type="button" aria-current={tab === 'report' ? 'page' : undefined} onClick={() => onTab('report')}><IconDoc /><span>Отчёт</span></button>
    </nav>
  );
}
