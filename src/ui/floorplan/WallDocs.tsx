import type { CSSProperties } from 'react';
import type { Calc, Project } from '../../core/types';
import type { WallView } from '../../core/wallview';
import type { WallFrame } from './WallArt';
import { drawnRooms, guessedHoles, hasDrawings, isBare, roomViews } from '../../core/wallview';
import { roomGaps } from '../../core/roomplan';
import { docNo, numbered } from '../../core/boards';
import { Sym } from './PlanDocs';
import { MARK_NAME } from './PlanArt';
import { LEFT, RIGHT, RoomMini, WallArt, WallTable, cutTexts, wallFrame, wallTitle } from './WallArt';
import '../../styles/floorplan.css';

const PAGE = 688;
const HIGH = 330;
const SCALE = 0.075;
const BESIDE = 400;
const MARK_S = 0.74;

function fitted(v: WallView): WallFrame {
  const f = wallFrame(v, Math.min(PAGE, LEFT + v.len * SCALE + RIGHT), Math.min(HIGH, v.ceil * SCALE + 75));
  return { ...f, h: f.low };
}

function Sheet({ v, p, docs }: { v: WallView; p: Project; docs: Map<string, string> }) {
  const f = fitted(v);
  const typeOf = (id: string) => p.lines.find(l => l.id === id)?.type;
  const cuts = p.cfg.method === 'open' ? 'Кабель по стене' : 'Штробы';
  return (
    <div className="pd-keep">
      <h2>{wallTitle(v)}</h2>
      <div className={f.w <= BESIDE ? 'pd-wall-b' : undefined}>
        <figure className="pd-wall" style={{ width: f.w + 'px', aspectRatio: f.w + '/' + f.h } as CSSProperties}>
          <WallArt v={v} f={f} typeOf={typeOf}>
            {v.marks.map(m => <Sym key={m.id} m={{ id: m.id, k: m.k, x: f.x(m.x), y: f.y(m.h), t: typeOf(m.line), text: (docs.get(m.line) ?? '') + (m.n > 1 ? ' ×' + m.n : '') }} spot={{ x: f.x(m.x), y: f.y(m.h) - 14, at: 'middle' }} s={MARK_S} />)}
          </WallArt>
        </figure>
        <div>
          {v.marks.length > 0 && <WallTable v={v} nos={docs} />}
          {v.cuts.length > 0 && <p>{cuts}. {cutTexts(v, docs).map(c => c.text).join('. ')}.</p>}
        </div>
      </div>
    </div>
  );
}

export function WallDrawingsDoc({ p, a }: { p: Project; a: Calc }) {
  const plan = p.plan;
  if (!plan || !hasDrawings(plan, p.lines)) return <p>Чертежей пока нет. Обведите комнаты на плане, задайте масштаб и поставьте точки у стен.</p>;
  const docs = new Map(numbered(a).map(n => [n.x.l.id, docNo(n.no)]));
  const head = [p.name || 'Без названия', p.address].filter(Boolean).join(', ');
  return (
    <>
      {plan.levels.flatMap((lv, i) => {
        const views = roomViews(plan, i, p.lines);
        const rooms = drawnRooms(views);
        return rooms.map((r, k) => {
          const room = lv.rooms?.find(q => q.id === r.id);
          return (
            <section key={lv.id + r.id} className="pd-page">
              <div className="pd-wall-h">
                <div>
                  <h1>Чертежи стен: {r.name || 'Без названия'}</h1>
                  <p className="pd-sub">{head}{plan.levels.length > 1 ? ', ' + lv.name : ''}</p>
                  <p className="pd-note">Размеры в сантиметрах: от левого и правого угла, если смотреть на стену из комнаты, и от пола до середины точки. Они сняты с плана: сверьте их по месту и проверьте стену прибором на скрытые коммуникации перед штроблением.{guessedHoles(r.walls) ? ' Высота дверей и окон на рисунке типовая.' : ''}</p>
                </div>
                <RoomMini r={r} gaps={room ? roomGaps(lv, room) : []} />
              </div>
              {r.walls.filter(v => !isBare(v)).map(v => <Sheet key={v.no} v={v} p={p} docs={docs} />)}
              {k === rooms.length - 1 && views.away.length > 0 && <p>Не у стены, размеров на чертежах нет: {views.away.map(q => (docs.get(q.line) ?? '') + ' ' + (q.t?.trim() || MARK_NAME[q.k].toLowerCase())).join('; ')}.</p>}
            </section>
          );
        });
      })}
    </>
  );
}
