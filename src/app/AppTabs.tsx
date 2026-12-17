import { IconCart, IconCheck, IconList, IconMenu, IconPanel } from '../ui/Icons';
import { useScrollHide } from '../ui/useScrollHide';
import { APP_SHEET, APP_VIEW } from './types';
import type { AppTabsProps } from './types';

export function AppTabs({ calc, drawer, fresh, onDrawer, view, page, open, onGroups, onPanel, onWork, onEstimate }: AppTabsProps) {
  const hide = useScrollHide(page === APP_SHEET.ESTIMATE || page === APP_SHEET.WORK || page === APP_SHEET.PANEL || view === APP_VIEW.GROUPS, 120, true);
  const cur = page === APP_SHEET.PROJECTS ? '' : page === APP_SHEET.WORK ? 'work' : page === APP_SHEET.ESTIMATE ? 'estimate' : page === APP_SHEET.PANEL ? 'panel' : 'groups';
  const at = (k: string) => (cur === k ? 'page' : undefined);
  return (
    <nav className={'tabs' + (hide ? ' hide' : '')} aria-label="Разделы" data-tour="reports">
      <button className="tab" type="button" onClick={onGroups} aria-current={at('groups')}>
        <IconList />
        <span>Группы</span>
        {calc.issues > 0 && <em className="tab-dot" data-tip="Есть нарушения"><span className="vh">, есть нарушения</span></em>}
      </button>
      <button className="tab" type="button" data-tour="panel" onClick={onPanel} aria-current={at('panel')}>
        <IconPanel />
        <span>Щиток</span>
      </button>
      <button className="tab" type="button" data-tour="estimate" onClick={onEstimate} aria-current={at('estimate')}>
        <IconCart />
        <span>Смета</span>
      </button>
      <button className="tab" type="button" data-tour="work" onClick={onWork} aria-current={at('work')}>
        <IconCheck />
        <span>Приёмка</span>
        {open > 0 && <span className="vh">, не отмечено: {open}</span>}
      </button>
      <button className="tab tab-more" type="button" aria-expanded={drawer} aria-haspopup="dialog" aria-label={'Ещё: объект и инструменты' + (fresh ? ', есть новое' : '')} onClick={onDrawer}>
        <IconMenu />
        {fresh && <span className="ab-dot" aria-hidden="true" />}
        <span aria-hidden="true">Ещё</span>
      </button>
    </nav>
  );
}
