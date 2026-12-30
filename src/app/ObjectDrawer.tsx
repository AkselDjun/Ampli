import '../styles/drawer.css';
import { Sheet } from '../ui/common';
import { Button } from '../ui/kit';
import { StageBar } from '../ui/StageBar';
import { MenuButton } from '../ui/MenuButton';
import { IconChev, IconDown, IconDownload, IconLink, IconPlus, IconSend, IconShare, IconUser } from '../ui/Icons';
import { useNow } from '../ui/now';
import { isArchived } from '../core/projlist';
import { initials, insideLabel, recentProjects, whenLabel } from '../core/recent';
import { STAGES, showsStage, stageNext, stageOf } from '../core/stage';
import { stageCtx } from '../core/todo';
import { waitInfo } from '../core/nudge';
import { canShareProject, shareProjectFile } from '../ui/projectFile';
import { netLine } from '../core/netline';
import { RECENT_LIMIT } from './drawerItems';
import type { ObjectDrawerProps } from './types';
import '../styles/send.css';

export function ObjectDrawer({ open, onClose, p, calc, list, cur, nav, onStage, onStageAct, onLink, onFile, onTeam, onExpand }: ObjectDrawerProps) {
  const now = useNow();
  const go = (f: () => void) => () => { onClose(); f(); };
  const name = p.name || 'Без названия';
  const net = p.part ? 'Частичные работы' : netLine(calc.c);
  const n = stageOf(p);
  const ctx = stageCtx(calc, waitInfo(p, now));
  const staged = showsStage(p) && p.lines.length > 0;
  const { next, act } = stageNext(n, ctx);
  const others = recentProjects(list.filter(x => !isArchived(x)), cur, RECENT_LIMIT + 1).filter(x => x.id !== cur).slice(0, RECENT_LIMIT - 1);
  const sendMenu = [
    ...(p.part ? [] : [{ id: 'client', items: [{ id: 'client', label: 'Смета заказчику', hint: 'Смета, этапы и оплата по ссылке', icon: <IconLink />, run: go(onLink) }] }]),
    {
      id: 'file',
      items: [
        { id: 'save', label: 'Сохранить в файл', hint: 'Проект целиком, без фото', icon: <IconDownload />, run: go(onFile) },
        ...(canShareProject(p) ? [{ id: 'send', label: 'Отправить файл', hint: 'Через мессенджер или почту', icon: <IconShare />, run: go(() => { void shareProjectFile(p); }) }] : [])
      ]
    }
  ];
  return (
    <Sheet
      open={open}
      onClose={onClose}
      kind="drawer"
      name="drawer"
      title="Проект"
    >
      <div className="od">
        <section className="od-obj" aria-labelledby="od-obj">
          <h3 id="od-obj" className="od-k">Этот объект</h3>
          <p className="od-name">{name}</p>
          <dl className="od-dl">
            {p.address && <div><dt>Адрес</dt><dd>{p.address}</dd></div>}
            {p.client && <div><dt>Заказчик</dt><dd>{p.client}</dd></div>}
            {p.part ? <div><dt>Проект</dt><dd>{net}</dd></div> : <div><dt>Сеть</dt><dd><span>{net}</span><button type="button" className="od-a" aria-label="Изменить параметры сети" onClick={go(nav.network)}>Изменить</button></dd></div>}
          </dl>
          {staged && (
            <div className="od-stage" data-stage={n}>
              <div className="od-st-h">
                <StageBar n={n} ctx={ctx} sentAt={p.sent ? whenLabel(p.sent.at, now) : undefined} onStage={onStage} onAct={a => { onClose(); onStageAct(a); }} />
                <span className="od-st-n">этап {n + 1} из {STAGES.length}</span>
              </div>
              <div className="od-bars" aria-hidden="true">{STAGES.map((s, i) => <i key={s.name} className={i <= n ? 'on' : undefined} />)}</div>
              <p className="od-next">{next}</p>
              {act && <Button variant="tonal" size="sm" onClick={() => { onClose(); onStageAct(act); }}>{act.label}</Button>}
            </div>
          )}
          <div className="od-acts">
            <MenuButton className="btn sm tonal send-b" label="Отправить проект" trigger={<><IconSend />Отправить<IconDown className="dd-c" /></>} groups={sendMenu} />
            {p.part && onExpand && <Button size="sm" onClick={go(onExpand)}>Расширить до полного</Button>}
            {onTeam && !p.part && <Button size="sm" onClick={go(onTeam)}><IconUser />{p.team?.who.length ? 'Бригада: ' + p.team.who.length : 'Дать бригаде'}</Button>}
          </div>
        </section>
        <section aria-labelledby="od-pj">
          <div className="od-kh">
            <h3 id="od-pj" className="od-k">Другие проекты</h3>
            <button type="button" className="od-a" onClick={go(nav.projects)}>Все проекты</button>
          </div>
          <ul className="od-list">
            {others.map(x => (
              <li key={x.id}>
                <button type="button" className="od-pr" onClick={go(() => nav.project(x.id))}>
                  <span className="od-av" aria-hidden="true">{initials(x.name || 'Без названия')}</span>
                  <span className="od-pt">
                    <b>{x.name || 'Без названия'}</b>
                    <small>{insideLabel(x) + (stageOf(x) ? ' · ' + STAGES[stageOf(x)].name : '') + ' · ' + whenLabel(x.updated, now)}</small>
                  </span>
                  <IconChev className="od-chev" />
                </button>
              </li>
            ))}
            <li>
              <button type="button" className="od-pr od-new" onClick={go(nav.newProject)}>
                <span className="od-av" aria-hidden="true"><IconPlus /></span>
                <span className="od-pt"><b>Новый проект</b><small>По фото, описанию или вручную</small></span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </Sheet>
  );
}
