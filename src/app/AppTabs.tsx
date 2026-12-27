import { IconCart, IconCheck, IconDown, IconList, IconPanel, IconTools } from '../ui/Icons';
import { MenuButton } from '../ui/MenuButton';
import type { MenuGroup } from '../ui/MenuButton';
import { useScrollHide } from '../ui/useScrollHide';
import { toolGroups } from './drawerItems';
import type { DrawerItem } from './drawerItems';
import { allCalcs } from '../core/boards';
import { APP_SHEET, APP_VIEW } from './types';
import type { AppTabsProps } from './types';

const item = (x: DrawerItem) => ({ id: x.id, label: x.label, hint: x.ext ? 'Откроются в новой вкладке' : x.id === 'fresh' ? x.hint : undefined, icon: x.icon, run: x.run });

export function AppTabs({ nav, calc, view, page, open, onGroups, onPanel, onWork, onEstimate }: AppTabsProps) {
  const hide = useScrollHide(page === APP_SHEET.ESTIMATE || page === APP_SHEET.WORK || page === APP_SHEET.PANEL || view === APP_VIEW.GROUPS, 120, true);
  const cur = page === APP_SHEET.PROJECTS || page === APP_SHEET.TEAM ? '' : page === APP_SHEET.WORK ? 'work' : page === APP_SHEET.ESTIMATE ? 'estimate' : page === APP_SHEET.PANEL ? 'panel' : 'groups';
  const at = (k: string) => (cur === k ? 'page' : undefined);
  const fresh = !!nav.whatsNew;
  const marks = allCalcs(calc).flatMap(x => x.rows).filter(x => !x.r.empty).map(x => x.r.status);
  const mark = marks.includes('bad') ? 'нарушения' : marks.includes('warn') ? 'замечания' : '';
  const groups = (): MenuGroup[] => toolGroups(nav).map(g => ({ ...g, items: g.items.map(item) }));
  return (
    <nav className={'tabs' + (hide ? ' hide' : '')} aria-label="Разделы" data-tour="reports">
      <button className="tab" type="button" data-tour="groups" onClick={onGroups} aria-current={at('groups')}>
        <IconList />
        <span>Группы</span>
        {mark && <em className={'tab-dot' + (mark === 'замечания' ? ' warn' : '')} data-tip={'Есть ' + mark}><span className="vh">, есть {mark}</span></em>}
      </button>
      <button className="tab" type="button" data-tour="panel" onClick={onPanel} aria-current={at('panel')}>
        <IconPanel />
        <span>Щиток</span>
      </button>
      <button className="tab" type="button" data-tour="estimate" onClick={onEstimate} aria-current={at('estimate')}>
        <IconCart />
        <span>Смета</span>
      </button>
      <button className="tab" type="button" data-tour="work" onClick={onWork} aria-current={at('work')} aria-label={open > 0 ? 'Приёмка, не отмечено: ' + open : undefined}>
        <IconCheck />
        <span>Приёмка</span>
      </button>
      <MenuButton
        className="tab tab-tools"
        box="tab-tl"
        label="Инструменты"
        named
        trigger={<><IconTools /><span className="tl-l">Инструменты</span><span className="tl-s">Ещё</span><IconDown className="tl-chev" />{fresh && <><span className="ab-dot" aria-hidden="true" /><span className="vh">, есть новое</span></>}</>}
        menuClass="tl-menu"
        groups={groups}
      />
    </nav>
  );
}
