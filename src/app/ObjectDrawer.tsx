import '../styles/drawer.css';
import { Sheet } from '../ui/common';
import { Button } from '../ui/kit';
import { StageBar } from '../ui/StageBar';
import { IconChev, IconDownload, IconLink, IconPlus } from '../ui/Icons';
import { useNow } from '../ui/now';
import { plural } from '../core/format';
import { initials, recentProjects, whenLabel } from '../core/recent';
import { STAGES, showsStage, stageNext, stageOf } from '../core/stage';
import { netLine } from '../core/netline';
import { RECENT_LIMIT, helpItems, toolItems } from './drawerItems';
import type { ObjectDrawerProps } from './types';

export function ObjectDrawer({ open, onClose, p, calc, list, cur, nav, onStage, onStageAct, onLink, onFile }: ObjectDrawerProps) {
  const now = useNow();
  const go = (f: () => void) => () => { onClose(); f(); };
  const name = p.name || 'Без названия';
  const net = netLine(calc.c);
  const n = stageOf(p);
  const rows = calc.rows.filter(x => !x.r.empty);
  const ctx = { live: rows.length, bad: rows.filter(x => x.r.status === 'bad').length };
  const staged = showsStage(p) && p.lines.length > 0;
  const { next, act } = stageNext(n, ctx);
  const others = recentProjects(list, cur, RECENT_LIMIT + 1).filter(x => x.id !== cur).slice(0, RECENT_LIMIT - 1);
  const help = helpItems(nav);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      kind="drawer"
      name="drawer"
      title="Объект и инструменты"
      footer={
        <nav className="od-ft" aria-label="Справка">
          {help.map(x => (
            <button key={x.id} type="button" className={'od-fb' + (x.id === 'fresh' ? ' fresh' : '')} data-tip={x.hint} onClick={go(x.run)}>
              {x.icon}<span>{x.label}</span>
            </button>
          ))}
        </nav>
      }
    >
      <div className="od">
        <section className="od-obj" aria-labelledby="od-obj">
          <h3 id="od-obj" className="od-k">Этот объект</h3>
          <p className="od-name">{name}</p>
          <dl className="od-dl">
            {p.address && <div><dt>Адрес</dt><dd>{p.address}</dd></div>}
            {p.client && <div><dt>Заказчик</dt><dd>{p.client}</dd></div>}
            <div><dt>Сеть</dt><dd><span>{net}</span><button type="button" className="od-a" aria-label="Изменить параметры сети" onClick={go(nav.network)}>Изменить</button></dd></div>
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
            <Button size="sm" onClick={go(onLink)}><IconLink />Ссылка заказчику</Button>
            <Button size="sm" onClick={go(onFile)}><IconDownload />Файл проекта</Button>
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
                    <small>{x.lines.length + ' ' + plural(x.lines.length, ['группа', 'группы', 'групп']) + (stageOf(x) ? ' · ' + STAGES[stageOf(x)].name : '') + ' · ' + whenLabel(x.updated, now)}</small>
                  </span>
                  <IconChev className="od-chev" />
                </button>
              </li>
            ))}
            <li>
              <button type="button" className="od-pr od-new" onClick={go(nav.newProject)}>
                <span className="od-av" aria-hidden="true"><IconPlus /></span>
                <span className="od-pt"><b>Новый проект</b><small>По планировке или вручную</small></span>
              </button>
            </li>
          </ul>
        </section>
        <section aria-labelledby="od-tl">
          <h3 id="od-tl" className="od-k">Инструменты</h3>
          <ul className="od-tl">
            {toolItems(nav).map(x => (
              <li key={x.id}>
                <button type="button" className="od-tool" data-tip={x.hint} onClick={go(x.run)}>
                  {x.icon}<span>{x.label}</span>{x.ext && <span className="od-ext" aria-hidden="true">↗</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Sheet>
  );
}
