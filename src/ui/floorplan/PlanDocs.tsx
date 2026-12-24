import type { CSSProperties } from 'react';
import type { Calc, Line, Project } from '../../core/types';
import type { PlanLevel } from '../../core/planpoints';
import { PLAN_GRID } from '../../core/planpoints';
import type { Route } from '../../core/floorplan';
import { isRoute, planRoutes, unitMm, wayOf } from '../../core/floorplan';
import { WAY_NAME, itemText, planItems, planTotals } from '../../core/planlist';
import { boardName, docNo, numbered } from '../../core/boards';
import { cableName } from '../../core/protection';
import { fmt, pn } from '../../core/format';
import { usePhotoUrls } from '../PhotoStrip';
import type { GlyphKind } from './PlanArt';
import { GapShapes, Glyph, MARKS, MARK_NAME, MetreGrid, RoomShapes, RouteLines } from './PlanArt';
import '../../styles/floorplan.css';

const PAGE_W = 182;
const PAGE_H = 175;
const MARK = 30;
const TEXT = 19;

function Sym({ k, x, y, t, no, s }: { k: GlyphKind; x: number; y: number; t?: string; no?: string; s: number }) {
  const r = MARK * s;
  return (
    <g className="pd-mk" data-t={t}>
      <circle cx={x} cy={y} r={r / 2} />
      <svg x={x - r * 0.36} y={y - r * 0.36} width={r * 0.72} height={r * 0.72}><Glyph k={k} /></svg>
      {no && <text x={x} y={y + r / 2 + TEXT * s * 0.85} fontSize={TEXT * s} textAnchor="middle">{no}</text>}
    </g>
  );
}

function Drawing({ lv, i, url, lines, docs, routes }: { lv: PlanLevel; i: number; url?: string; lines: Line[]; docs: Map<string, string>; routes: Map<string, Route> | null }) {
  const mm = Math.min(PAGE_W, PAGE_H / lv.ratio);
  const s = PAGE_W / mm;
  const line = (id: string) => lines.find(l => l.id === id);
  return (
    <figure className="pd-plan" style={{ width: mm + 'mm' } as CSSProperties}>
      {url && <img src={url} alt="" />}
      <svg viewBox={'0 0 ' + PLAN_GRID + ' ' + PLAN_GRID * lv.ratio} style={{ height: mm * lv.ratio + 'mm' }}>
        {!lv.img && <MetreGrid lv={lv} mm={unitMm(lv)} />}
        {lv.rooms && <RoomShapes rooms={lv.rooms} />}
        {lv.gaps && <GapShapes gaps={lv.gaps} />}
        {routes && lines.map(l => {
          const r = routes.get(l.id);
          return r ? <RouteLines key={l.id} legs={r.legs} lv={i} t={l.type} /> : null;
        })}
        {routes && lines.map(l => {
          const b = routes.get(l.id)?.box;
          return b && b.lv === i ? <Sym key={l.id} k="box" x={b.x} y={b.y} t={l.type} no={docs.get(l.id)} s={s} /> : null;
        })}
        {lv.pts.map(p => {
          const l = line(p.line);
          return l ? <Sym key={p.id} k={p.k} x={p.x} y={p.y} t={l.type} no={(docs.get(l.id) ?? '') + ((p.n ?? 1) > 1 ? ' ×' + p.n : '')} s={s} /> : null;
        })}
        {lv.riser && <Sym k="riser" x={lv.riser[0]} y={lv.riser[1]} no="Стояк" s={s} />}
        {lv.panels.map(q => {
          const l = q.board ? line(q.board) : undefined;
          return q.board && !l ? null : <Sym key={q.board} k="panel" x={q.x} y={q.y} no={l ? boardName(l) : 'Щиток'} s={s} />;
        })}
      </svg>
    </figure>
  );
}

function Legend({ lv, work }: { lv: PlanLevel; work: boolean }) {
  const kinds: [GlyphKind, string][] = [
    ...MARKS.filter(k => lv.pts.some(p => p.k === k)).map((k): [GlyphKind, string] => [k, MARK_NAME[k].toLowerCase()]),
    ...(lv.panels.length ? [['panel', 'щиток'] as [GlyphKind, string]] : []),
    ...(work ? [['box', 'распределительная коробка'] as [GlyphKind, string]] : []),
    ...(lv.riser ? [['riser', 'стояк'] as [GlyphKind, string]] : [])
  ];
  return <p className="pd-legend">{kinds.map(([k, name]) => <span key={k}><Glyph k={k} />{name}</span>)}</p>;
}

export function FloorPlanDoc({ p, a }: { p: Project; a: Calc }) {
  const plan = p.plan;
  const urls = usePhotoUrls((plan?.levels ?? []).flatMap(l => (l.img ? [l.img] : [])));
  if (!plan) return <p>Плана пока нет. Откройте «План» и поставьте щиток и точки групп.</p>;
  const rows = numbered(a);
  const docs = new Map(rows.map(n => [n.x.l.id, docNo(n.no)]));
  const routes = new Map([...planRoutes(plan, p.lines)].flatMap(([id, r]) => (isRoute(r) ? [[id, r] as [string, Route]] : [])));
  const head = [p.name || 'Без названия', p.address].filter(Boolean).join(', ');
  const title = (lv: PlanLevel): string => (plan.levels.length > 1 ? ': ' + lv.name : '');
  const drawn = rows.filter(n => n.x.l.byPlan && routes.has(n.x.l.id));
  const floors = plan.levels.map((lv, i) => ({ lv, i })).filter(x => x.lv.pts.length || x.lv.panels.length || x.lv.rooms);
  return (
    <>
      {floors.map(({ lv, i }) => (
        <section key={lv.id} className="pd-page">
          <h1>План розеток, выключателей и светильников{title(lv)}</h1>
          <p className="pd-sub">{head}{planTotals(lv) ? '. На плане: ' + planTotals(lv) : ''}</p>
          <Drawing lv={lv} i={i} url={lv.img && urls[lv.img]} lines={p.lines} docs={docs} routes={null} />
          <Legend lv={lv} work={false} />
          <table>
            <thead><tr><th>Группа</th><th>Название</th><th>Что стоит</th></tr></thead>
            <tbody>
              {rows.map(({ x: { l } }) => {
                const items = planItems(lv, l.id);
                return items.length ? <tr key={l.id}><td className="nw">{docs.get(l.id)}</td><td>{l.name || 'Без названия'}</td><td>{items.map(itemText).join('; ')}</td></tr> : null;
              })}
            </tbody>
          </table>
        </section>
      ))}
      {drawn.length > 0 && floors.map(({ lv, i }, k) => (
        <section key={lv.id} className="pd-page">
          <h1>План прокладки кабелей{title(lv)}</h1>
          <p className="pd-sub">{head}</p>
          <Drawing lv={lv} i={i} url={lv.img && urls[lv.img]} lines={p.lines} docs={docs} routes={routes} />
          <Legend lv={lv} work />
          {k === floors.length - 1 && (
            <>
              <table>
                <thead><tr><th>Группа</th><th>Название</th><th>Кабель</th><th className="r">От щитка, м</th><th className="r">Отводы, м</th><th className="r">Всего, м</th></tr></thead>
                <tbody>
                  {drawn.map(({ x: { l, r } }) => {
                    const br = l.byPlan?.br ?? [];
                    const sum = br.reduce((s, m) => s + m, 0);
                    return (
                      <tr key={l.id}>
                        <td className="nw">{docs.get(l.id)}</td>
                        <td>{l.feed ? 'Питание: ' + boardName(l) : l.name || 'Без названия'}{plan.loops?.includes(l.id) && !br.length ? ', шлейф' : ''}{l.byPlan && wayOf(plan, l) !== 'ceil' ? ', ' + WAY_NAME[wayOf(plan, l)] : ''}{routes.get(l.id)?.part ? ' (часть напрямик)' : ''}</td>
                        <td>{r.empty || !r.S ? '—' : cableName(r)}</td>
                        <td className="r">{fmt(pn(l.len, 0), 1)}</td>
                        <td className="r">{br.length ? br.map(m => fmt(m, 1)).join(' + ') : '—'}</td>
                        <td className="r">{fmt(pn(l.len, 0) + sum, 1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="pd-note">Трассы показаны параллельно стенам. Если у группы не указано другое, кабель идёт по потолку со спусками к точкам. Длины посчитаны по масштабу плана без запаса. Перед штроблением сверьте места с хозяином и другими коммуникациями.</p>
            </>
          )}
        </section>
      ))}
    </>
  );
}
