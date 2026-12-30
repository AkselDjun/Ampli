import { Brand, IconBack, IconBell, IconDown, IconTick, IconUser } from '../ui/Icons';
import { useLib } from '../store/LibContext';
import { execInitials, execTitle, profileBasicsMissing } from '../core/profile';
import { Button } from '../ui/kit';
import { ACCOUNT_ON, useAccount } from '../ui/account';
import { openAccount } from '../ui/accountDialog';
import { useNoticeCount } from '../ui/noticeCount';
import { plural } from '../core/format';
import { netLine } from '../core/netline';
import type { AppHeaderProps } from './types';

const SAVE: Record<AppHeaderProps['saveStatus'], string> = { saving: 'Сохранение…', saved: 'Сохранено', conflict: 'Конфликт вкладок', error: 'Ошибка сохранения проектов' };

export function AppHeader({ name, nav, selected, selectedIndex, card, backTo, saveStatus, calc, net: own, drawer, tabs, onBack, onDone, onDrawer }: AppHeaderProps) {
  const title = name || 'Без названия';
  const net = own ?? netLine(calc.c);
  const { lib } = useLib();
  const news = useNoticeCount();
  const account = useAccount();
  const me = execTitle(lib.brand) || account?.email;
  const ini = execInitials(lib.brand) || account?.email.slice(0, 1).toUpperCase();
  const missing = profileBasicsMissing(lib.brand);
  const bad = saveStatus === 'error' || saveStatus === 'conflict';
  return (
    <header className="appbar">
      <div className="in">
        <div className="ab-edit">
          <button className="ab-back" type="button" onClick={onBack} aria-label={backTo ? 'Назад: ' + backTo : 'Группы, назад к списку'}><IconBack /><span aria-hidden="true">{backTo ? 'Назад' : 'Группы'}</span></button>
          <div className="ab-tw">
            <h1 className="ab-title">{card ? card : selected?.feed ? 'Подщиток' : selected ? 'Группа ' + String(selectedIndex + 1).padStart(2, '0') : ''}</h1>
            <div id="ab-sub" className="ab-sub" />
          </div>
          <Button variant="primary" size="sm" onClick={onDone ?? onBack}>Готово</Button>
        </div>
        <div className="ab-main">
          <span className="logo" aria-hidden="true"><Brand /></span>
          <h1 className="vh">Ampli</h1>
          <button type="button" className="pj-btn" aria-label={'Проект: ' + title + ', ' + net + '. Открыть проект'} aria-expanded={drawer} aria-haspopup="dialog" onClick={onDrawer}>
            <span className="pj-l"><span className="pj-name">{title}</span><IconDown className="pj-chev" /></span>{' '}
            <span className="pj-net">{net}</span>
          </button>
          <span className="ab-sep" aria-hidden="true" />
          {tabs}
          <span className="grow" />
          <span className={'save-indicator' + (bad ? ' bad' : '') + (saveStatus === 'saved' ? ' ok' : '')} aria-live="polite"><IconTick wait={saveStatus === 'saving'} /><span className="save-t">{SAVE[saveStatus]}</span></span>
          {ACCOUNT_ON && !account && <Button variant="tonal" size="sm" className="ab-in" onClick={() => openAccount('in')}>Войти</Button>}
          <button type="button" className="ab-ib ab-bell" aria-label={'Уведомления' + (news ? ': ' + news + ' ' + plural(news, ['непрочитанное', 'непрочитанных', 'непрочитанных']) : '')} aria-haspopup="dialog" data-tip="Уведомления" onClick={nav.notices}>
            <IconBell />
            {news > 0 && <span className="ab-n" aria-hidden="true">{news > 99 ? '99+' : news}</span>}
          </button>
          <button type="button" className={'ab-me' + (ini ? '' : ' empty')} aria-label={'Мои данные' + (me ? ': ' + me : '') + (missing ? ', заполните реквизиты' : '')} data-tip={missing ? 'Мои данные: заполните реквизиты' : 'Мои данные'} onClick={nav.library}>
            {ini ? <span aria-hidden="true">{ini}</span> : <IconUser />}
            {missing && <span className="me-dot" aria-hidden="true" />}
          </button>
        </div>
      </div>
      <div id="ab-note" aria-live="polite" />
    </header>
  );
}
