import { IconCart, IconCheck, IconDown, IconList, IconPanel, IconTools } from '../ui/Icons';
import { MenuButton } from '../ui/MenuButton';
import { navMenus } from './navLoad';
import { useScrollHide } from '../ui/useScrollHide';
import { APP_SHEET, APP_VIEW } from './types';
import type { AppTabsProps } from './types';

export function AppTabs({ nav, calc, view, page, open, onGroups, onPanel, onWork, onEstimate }: AppTabsProps) {
  const hide = useScrollHide(page === APP_SHEET.ESTIMATE || page === APP_SHEET.WORK || page === APP_SHEET.PANEL || view === APP_VIEW.GROUPS, 120, true);
  const cur = page === APP_SHEET.PROJECTS ? '' : page === APP_SHEET.WORK ? 'work' : page === APP_SHEET.ESTIMATE ? 'estimate' : page === APP_SHEET.PANEL ? 'panel' : 'groups';
  const at = (k: string) => (cur === k ? 'page' : undefined);
  return (
    <nav className={'tabs' + (hide ? ' hide' : '')} aria-label="Разделы" data-tour="reports">
      <button className="tab" type="button" onClick={onGroups} aria-current={at('groups')}>
        <IconList />
        <span>Группы</span>
        {calc.rows.length > 0 && <em className={'cnt' + (calc.issues > 0 ? ' bad' : '')}><span className="vh">: </span>{calc.rows.length}</em>}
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
        {open > 0 && <em className="cnt"><span className="vh">, не отмечено: </span>{open}</em>}
      </button>
      <MenuButton
        className="tab tab-tools"
        box="tab-tl"
        label="Инструменты"
        tip="Комнаты, сравнение, тёплый пол, закупка"
        trigger={<><IconTools /><span className="tl-l">Инструменты</span><span className="tl-s" aria-hidden="true">Ещё</span><IconDown className="dd" /></>}
        menuClass="tl-menu"
        groups={() => navMenus.get()?.toolsMenu(nav) ?? null}
        load={navMenus.load}
        up
        end
      />
    </nav>
  );
}
