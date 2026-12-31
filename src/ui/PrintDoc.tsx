import type { JSX } from 'react';
import { MAIN_PANEL, allCalcs, boardName, numbered, panels } from '../core/boards';
import type { Trace, Photo, Calc, Project, SubCalc } from '../core/types';
import { dfmt, fmt, fmtQty, fs, plural, pn, ymd } from '../core/format';
import { deliveredAt } from '../core/stage';
import { RCD_STD_REF, ROWLEN, STATUS, rcdTripMs } from '../core/norms';
import { buildSpec, estimate } from '../core/spec';
import { dropSet } from '../core/deal';
import type { SignRole } from '../core/signs';
import { grandTotal, laborEstimate, unitQty } from '../core/labor';
import { useLib } from '../store/LibContext';
import { cableName, inCableName, inOf, protMode, protName, spdType } from '../core/protection';
import { dropText } from '../core/report';
import { Schematic, schemParts } from './Schematic';
import { Assumptions, assumptionsOf } from './Assumptions';
import { cfgN, phaseKey, shieldCount } from '../core/calc';
import { stickerRows } from '../core/stickers';
import { VERDICT, hasMeasurements, protocolLeaks, protocolRows } from '../core/protocol';
import type { PrintMode } from './WorkSheet';
import { CHECK_ITEMS } from '../core/checklist';
import { PHOTO_TAG_LABEL, actPhotos, groupPhotos, photoCaption } from '../core/photos';
import { wallCaption, wallPhotos } from '../core/traces';
import { refText } from '../core/wallsize';
import { RefShape, TraceNums, TraceOverlay, TraceSizes } from './TraceOverlay';
import { usePhotoUrls } from './PhotoStrip';
import { DoorSticker, PassportDoc } from './Passport';
import { DrawingA3, drawCode } from './DrawingA3';
import { OBS_LABEL, OBS_LEVELS, OLD_EMPTY, OLD_SIGNS, obsCounts, oldVerdict } from '../core/oldwire';
import { UTP_MAX, WEAK_KINDS, portsText } from '../core/weak';
import { BATH_REF, FLOOR_SYS, FLOOR_USES, UZO_REF, floorCalc } from '../core/floor';
import { actDate, actsOf, hiddenMaterials, hiddenWorks, ruDate, warrantyText } from '../core/acts';
import { useNow } from './now';
import { normsEdition, stamp } from '../core/version';
import { AssemblyView } from './AssemblyView';
import { PartDocBody } from './part/PartDoc';
import { BuildStepsDoc } from './BuildSteps';
import { FloorPlanDoc } from './floorplan/PlanDocs';
import { WallDrawingsDoc } from './floorplan/WallDocs';
import { usePriceBook } from './priceBook';
import { execContacts, execInPerson, execReqs, execSigner, execTitle } from '../core/profile';
import type { Signs as SignSet } from '../core/signs';
import { extraSum, billExtras, extrasTotal } from '../core/changes';
import type { Extra } from '../core/changes';
import { NO_ZONE, WALK_CHECKS, walkPoints, walkStats } from '../core/walk';
import { CALL_CAUSES, CALL_SYM_TEXT, callVerdict, markLabel } from '../core/callout';
import { GRID_CAT_DEF, gridLoad } from '../core/grid';
import { houseChecks, houseSpec } from '../core/house';

function ProtoTable({ a }: { a: Calc }) {
  const rows = protocolRows(a);
  const leaks = protocolLeaks(a);
  return (
    <>
      <table>
        <thead>
          <tr><th>№</th><th>Группа</th><th>Защита</th><th className="r">Петля, Ом</th><th className="r">Iк / нужно, А</th><th className="r">Изоляция, МОм</th><th className="r">Утечка / допуск, мА</th><th className="r">УЗО / допуск, мс</th><th>Итог</th></tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.no}>
              <td>{r.no}</td>
              <td>{r.name}</td>
              <td className="nw">{r.prot}</td>
              <td className="r">{r.zs === null ? '—' : fmt(r.zs, 2)}</td>
              <td className="r">{r.ik === null ? '—' : fmt(r.ik, 0) + ' / ' + fmt(r.need, 0)}</td>
              <td className="r">{r.ins === null ? '—' : fmt(r.ins, 2)}</td>
              <td className="r">{r.leak === null ? '—' : fmt(r.leak, 1) + ' / ' + (r.leakLim > 0 ? fmt(r.leakLim, 1) : '—')}</td>
              <td className="r">{r.rcdT === null ? '—' : fmt(r.rcdT, 0) + ' / ' + fmt(r.rcdLim, 0)}</td>
              <td className="nw">{VERDICT[r.verdict]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {leaks.length > 0 && (
        <>
          <p>Суммарная утечка групп на одном УЗО:</p>
          <ul>
            {leaks.map(l => (
              <li key={l.zone}>УЗО «{l.zone}» {l.ma} мА: {fmt(l.sum, 1)} мА при допуске {fmt(l.lim, 1)} мА, измерено групп {l.n} из {l.of}. {!l.ok ? VERDICT.bad : l.n < l.of ? 'Вывод после замера всех групп' : VERDICT.ok}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function BrandHead() {
  const { lib } = useLib();
  const b = lib.brand;
  const title = execTitle(b);
  const contacts = execContacts(b);
  const reqs = execReqs(b).filter(r => !r.startsWith('р/с '));
  if (!title && !contacts && !reqs.length) return null;
  return (
    <div className="pd-brand">
      <div>
        {title && <b>{title}</b>}
        {reqs.length > 0 && <span>{reqs.join(', ')}</span>}
        {contacts && <span>{contacts}</span>}
      </div>
    </div>
  );
}

function DocFoot({ p }: { p: Project }) {
  return <div className="pd-foot">{stamp(dfmt(useNow()), deliveredAt(p))}</div>;
}

function SignBlock({ p }: { p: Project }) {
  const { lib } = useLib();
  const b = lib.brand;
  const img = p.signs?.master;
  return (
    <div className="pd-sign">
      <span>{execSigner(b) || p.author || 'Исполнитель'} ______________________</span>
      <span>Подпись {img ? <img className="sig-img" src={img} alt="" /> : '______________'}{b.stamp && <img className="stamp-img" src={b.stamp} alt="" />}</span>
    </div>
  );
}

function Meta({ p }: { p: Project }) {
  const now = useNow();
  return (
    <div className="pd-meta">
      {p.address && <div><span>Объект: </span>{p.address}</div>}
      {p.client && <div><span>Заказчик: </span>{p.client}</div>}
      {p.author && <div><span>Исполнитель: </span>{p.author}</div>}
      <div><span>Дата: </span>{dfmt(now)}</div>
    </div>
  );
}

function PhotoSheet({ p }: { p: Project }) {
  const photos = groupPhotos(p.photos);
  const urls = usePhotoUrls(photos.map(x => x.id));
  if (!photos.length) return null;
  return (
    <>
      <h2>Фотофиксация</h2>
      <div className="pd-photos">
        {photos.map(ph => (
          <figure key={ph.id} className="pd-photo" data-photo-wait={urls[ph.id] === undefined || undefined}>
            {urls[ph.id] && <img src={urls[ph.id]} alt={photoCaption(ph, p.lines)} />}
            <figcaption>{photoCaption(ph, p.lines)}</figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}

function ProtoDoc({ p, a }: { p: Project; a: Calc }) {
  const now = useNow();
  const pr = p.proto ?? { date: '', device: '', by: '' };
  return (
    <>
      <BrandHead />
      <h1>Протокол замеров</h1>
      <p className="pd-sub">{p.name || 'Без названия'}</p>
      <Meta p={p} />
      <div className="pd-meta">
        <div><span>Дата замеров: </span>{pr.date ? ymd(pr.date) : '—'}</div>
        <div><span>Измерения выполнил: </span>{pr.by || '—'}</div>
        <div><span>Прибор: </span>{pr.device || '—'}</div>
      </div>
      <ProtoTable a={a} />
      <PhotoSheet p={p} />
      <h2>Приёмка</h2>
      <ul className="pd-ck">
        {CHECK_ITEMS.map(it => (
          <li key={it.id}>{(p.checks ?? {})[it.id] ? '☑' : '☐'} {it.title}</li>
        ))}
      </ul>
      <p className="pd-note">
        Допустимые значения: ток однофазного замыкания не меньше тока мгновенного срабатывания защиты (5×In для кривой B, 10×In для C, 20×In для кривой D) при времени отключения 0,4 с для 230 В (ТКП 339-2022, п. 4.3.5.4, п. 4.4.28.5); сопротивление изоляции не менее 0,5 МОм (п. 4.4.26.1, табл. 4.4.46); ток утечки не более трети уставки УЗО (СН 4.04.01-2019, п. 16.3.7); время отключения УЗО при номинальном дифференциальном токе не более {rcdTripMs(30)} мс, при уставке выше 30 мА не более {rcdTripMs(100)} мс ({RCD_STD_REF}). Предел {rcdTripMs(30)} мс строже 0,5 с, которые для 30 мА допускает табл. 4.4.48 ТКП 339-2022 в редакции изм. № 1.
      </p>
      <SignBlock p={p} />
      <div className="pd-foot">{stamp(dfmt(now), deliveredAt(p))}</div>
    </>
  );
}

const STK_KIND: Record<string, string> = { light: 'Свет', socket: 'Розетки', power: 'Силовая', in: 'Ввод', uzo: 'УЗО', vr: 'Реле U', spd: 'УЗИП', prio: 'Приоритет' };

function StkIcon({ k }: { k: string }) {
  const d: Record<string, JSX.Element> = {
    light: <><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" /></>,
    socket: <><circle cx="12" cy="12" r="8" /><circle cx="9" cy="12" r="1.2" /><circle cx="15" cy="12" r="1.2" /></>,
    power: <path d="M13 2 5 13h6l-1 9 8-11h-6z" />,
    in: <><path d="M4 12h12" /><path d="m12 7 5 5-5 5" /><path d="M20 4v16" /></>,
    uzo: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="M12 8v5M12 16v.01" /></>,
    spd: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m13 7-3 5h4l-3 5" /></>,
    vr: <><circle cx="12" cy="12" r="8" /><path d="m8.5 9 3.5 7 3.5-7" /></>,
    prio: <><path d="M4 7h10M4 12h7M4 17h4" /><path d="m15 14 3 3 3-3M18 17V7" /></>
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d[k]}</svg>;
}

function StickersDoc({ p, a }: { p: Project; a: Calc }) {
  return <>{allCalcs(a).filter(q => q === a || live(q)).map((q, i) => <StickersPart key={i} p={p} a={q} />)}</>;
}

function StickersPart({ p, a }: { p: Project; a: Calc }) {
  const rl = ROWLEN[a.size];
  const rows = stickerRows(a);
  return (
    <>
      <h1>Наклейки для {a.c.sub ? 'подщитка «' + a.c.sub.name + '»' : 'щитка'}</h1>
      <p className="pd-sub">{p.name || 'Без названия'}. Наклейки разложены по рядам щитка на {a.size} {plural(a.size, ['модуль', 'модуля', 'модулей'])}: каждую полосу можно вырезать целиком, длинные ряды разбиты на части по ширине листа. Ширина ячейки равна ширине аппарата (1 модуль = 17,5 мм).{rows.some(r => r.some(x => x.rcd)) ? ' На наклейке автомата указано УЗО, от которого он питается, на наклейке УЗО его группы.' : ''}</p>
      <div className="stk-legend">
        {['in', 'vr', 'spd', 'prio', 'uzo', 'light', 'socket', 'power'].filter(k => rows.some(r => r.some(x => x.k === k))).map(k => (
          <span key={k} className={'stk-k k-' + k}><StkIcon k={k} />{STK_KIND[k]}</span>
        ))}
      </div>
      {rows.map((r, n) => {
        const used = r.reduce((s, x) => s + x.mod, 0);
        const cells: { x: (typeof r)[number] | null; mod: number }[] = r.map(x => ({ x, mod: x.mod }));
        for (let free = rl - used; free > 0; free -= STK_MAX) cells.push({ x: null, mod: Math.min(STK_MAX, free) });
        const strips: (typeof cells)[] = [[]];
        cells.forEach(c => {
          const cur = strips[strips.length - 1];
          if (cur.length && cur.reduce((s2, y) => s2 + y.mod, 0) + c.mod > STK_MAX) strips.push([c]);
          else cur.push(c);
        });
        return strips.map((st, k) => (
          <div className="stk-row" key={n + '-' + k} style={{ width: st.reduce((s2, y) => s2 + y.mod, 0) * 17.5 + 'mm' }}>
            <span className="stk-rn">Ряд {n + 1}{strips.length > 1 ? ', часть ' + (k + 1) + ' из ' + strips.length : ''}</span>
            {st.map((c, i) => c.x ? (
              <div className={'stk-i k-' + c.x.k} key={i} style={{ width: c.mod * 17.5 + 'mm' }}>
                <span className="stk-top"><StkIcon k={c.x.k} /><b>{c.x.no}</b></span>
                <span className="stk-nm">{c.x.nm}</span>
                {(c.x.rcd || c.x.grp) && <span className="stk-u">{c.x.rcd ? 'от ' + c.x.rcd : c.x.grp}</span>}
                <small>{c.x.sub}</small>
              </div>
            ) : (
              <div className="stk-i stk-free" key={i} style={{ width: c.mod * 17.5 + 'mm' }}><small>резерв</small></div>
            ))}
          </div>
        ));
      })}
    </>
  );
}

function AssemblyDoc({ p, a }: { p: Project; a: Calc }) {
  const now = useNow();
  return (
    <>
      <h1>Сборка щитка</h1>
      <p className="pd-sub">{p.name || 'Без названия'}{p.address ? ', ' + p.address : ''}. Монтажная схема, порядок аппаратов, гребёнки, шины и подключение кабелей групп.</p>
      {allCalcs(a).filter(live).map((q, i) => (
        <div key={i}>
          {a.subs && <h2>{q.c.sub ? 'Подщиток «' + q.c.sub.name + '»' : MAIN_PANEL}</h2>}
          <AssemblyView a={q} />
        </div>
      ))}
      <div className="pd-foot">{stamp(dfmt(now), deliveredAt(p))}</div>
    </>
  );
}

const STK_MAX = 10;

function TagsDoc({ p, a }: { p: Project; a: Calc }) {
  const rows = numbered(a).filter(o => !o.x.r.empty && o.x.r.In);
  return (
    <>
      <h1>Бирки кабелей</h1>
      <p className="pd-sub">{p.name || 'Без названия'}. На каждую группу по две бирки: для щитка и для конца линии.</p>
      <div className="tag-grid">
        {rows.flatMap(({ x, doc }) => [0, 1].map(k => (
          <div className="tag" key={x.l.id + k}>
            <b>{doc} {x.l.name.trim() || 'Без названия'}</b>
            <span>{cableName(x.r)}</span>
            {x.l.zone?.trim() && <span>{x.l.zone.trim()}</span>}
            <small>{k === 0 ? 'Конец у щитка' : 'Конец у потребителя'}{x.r.len ? ' · до дальней точки ' + fmt(x.r.len, 0) + ' м' : ''}</small>
          </div>
        )))}
      </div>
    </>
  );
}

export function PrintDoc({ p, a, mode = 'report' }: { p: Project; a: Calc; mode?: PrintMode }) {
  if (p.part && (mode === 'part' || (mode === 'report' && !p.lines.length))) return <div className="printdoc" aria-hidden="true"><BrandHead /><h1>Отчёт о работах</h1><p className="pd-sub">{p.name || 'Без названия'}</p><Meta p={p} /><PartDocBody p={{ ...p, part: p.part }} /><SignBlock p={p} /><DocFoot p={p} /></div>;
  if (mode === 'proto') return <div className="printdoc" aria-hidden="true"><ProtoDoc p={p} a={a} /></div>;
  if (mode === 'stickers') return <div className="printdoc" aria-hidden="true"><StickersDoc p={p} a={a} /></div>;
  if (mode === 'passport') return <div className="printdoc" aria-hidden="true"><BrandHead /><PassportDoc p={p} a={a} /><DocFoot p={p} /></div>;
  if (mode === 'door') return <div className="printdoc" aria-hidden="true"><DoorSticker p={p} /></div>;
  if (mode === 'tags') return <div className="printdoc" aria-hidden="true"><TagsDoc p={p} a={a} /></div>;
  if (mode === 'a3') return <A3Doc p={p} a={a} />;
  if (mode === 'hidden') return <div className="printdoc act" aria-hidden="true"><HiddenDoc p={p} a={a} /><DocFoot p={p} /></div>;
  if (mode === 'wiring') return <div className="printdoc" aria-hidden="true"><BrandHead /><WiringDoc p={p} /></div>;
  if (mode === 'plan') return <div className="printdoc" aria-hidden="true"><BrandHead /><FloorPlanDoc p={p} a={a} /></div>;
  if (mode === 'walls') return <div className="printdoc" aria-hidden="true"><BrandHead /><WallDrawingsDoc p={p} a={a} /></div>;
  if (mode === 'old') return <div className="printdoc act" aria-hidden="true"><OldDoc p={p} a={a} /><DocFoot p={p} /></div>;
  if (mode === 'steps') return <div className="printdoc" aria-hidden="true"><BrandHead />{allCalcs(a).map((q, i) => <BuildStepsDoc key={i} p={p} a={q} />)}<DocFoot p={p} /></div>;
  if (mode === 'assembly') return <div className="printdoc" aria-hidden="true"><BrandHead /><AssemblyDoc p={p} a={a} /></div>;
  if (mode === 'accept') return <div className="printdoc act" aria-hidden="true"><AcceptDoc p={p} a={a} /><DocFoot p={p} /></div>;
  if (mode === 'order') return <div className="printdoc act" aria-hidden="true"><OrderDoc p={p} /></div>;
  if (mode === 'walk') return <div className="printdoc act" aria-hidden="true"><WalkDoc p={p} /><DocFoot p={p} /></div>;
  if (mode === 'call') return <div className="printdoc act" aria-hidden="true"><CallDoc p={p} a={a} /><DocFoot p={p} /></div>;
  if (mode === 'res') return <div className="printdoc act" aria-hidden="true"><ResDoc p={p} a={a} /><DocFoot p={p} /></div>;
  if (mode === 'gegn') return <div className="printdoc act" aria-hidden="true"><GegnDoc p={p} a={a} /><DocFoot p={p} /></div>;
  if (mode === 'estimate') return <EstimateDoc p={p} a={a} />;
  return <ReportDoc p={p} a={a} />;
}

function ActLine({ label, value, sub }: { label: string; value?: string; sub?: string }) {
  return (
    <div className="act-ln">
      <span className="act-k">{label}</span>
      <span className="act-v">{value || '\u00a0'}{sub && <small>{sub}</small>}</span>
    </div>
  );
}

function Signs({ who, p, signs }: { who: [string, string, SignRole?][]; p: Project; signs?: SignSet }) {
  const { lib } = useLib();
  const stamp = lib.brand.stamp;
  const set = signs ?? p.signs;
  return (
    <div className="act-sig">
      {who.map(([role, name, r], i) => {
        const img = r ? set?.[r] : undefined;
        return (
          <div key={i}>
            <span>{role}</span>
            <span className="act-sl">{img ? <img className="sig-img" src={img} alt="" /> : '______________'}{r === 'master' && stamp && <img className="stamp-img" src={stamp} alt="" />}{name ? ' ' + name : img ? '' : ' / ______________'}</span>
          </div>
        );
      })}
    </div>
  );
}

function HiddenDoc({ p, a }: { p: Project; a: Calc }) {
  const { lib } = useLib();
  const b = lib.brand;
  const x = actsOf(p.acts);
  const works = hiddenWorks(a, p.work);
  const mats = hiddenMaterials(a);
  const title = execTitle(b);
  const named = b.name.trim() !== '' && title.includes(b.name.trim());
  const doer = [title, named ? b.post.trim() : execSigner(b) || p.author].filter(Boolean).join(', ');
  const next = a.c.method === 'wall' ? 'заделке штроб и отделочным работам' : 'монтажу кабель-каналов, установке электроустановочных изделий';
  return (
    <>
      <BrandHead />
      <h1 className="act-h">Акт освидетельствования скрытых работ</h1>
      <p className="act-c">монтаж групповых электрических сетей {a.c.house ? 'жилого дома' : 'квартиры'}</p>
      <div className="act-top"><span>{p.address || p.name || '—'}</span><span>{actDate(p.acts)}</span></div>
      <p>Комиссия в составе:</p>
      <ActLine label="представителя исполнителя (производителя работ)" value={doer} />
      <ActLine label="представителя заказчика" value={p.client} />
      <ActLine label="представителя технического надзора" sub="при наличии" />
      <p>произвела осмотр работ, выполненных {execTitle(b) || p.author || '________________'}, и составила настоящий акт о нижеследующем.</p>
      <ol className="act-ol">
        <li>
          К освидетельствованию предъявлены следующие работы:
          <ul>{works.length ? works.map((w, i) => <li key={i}>{w}</li>) : <li>групповые линии не заданы</li>}</ul>
        </li>
        <li>Работы выполнены по проектной документации: однолинейная схема щитка {drawCode(p.created)}, расчёт групп Ampli по ТКП 339-2022 и СН 4.04.01-2019.</li>
        <li>
          При выполнении работ применены:
          <ul>{mats.map((m, i) => <li key={i}>{m}</li>)}</ul>
          документы о качестве: сертификаты или декларации о соответствии изготовителя.
        </li>
        <li>При выполнении работ отклонения от проектной документации: не допущены.</li>
        <li>Даты: начала работ {ruDate(x.start) || '«___» ________ 20__ г.'}, окончания работ {ruDate(x.end) || '«___» ________ 20__ г.'}</li>
      </ol>
      <p><b>Решение комиссии.</b> Работы выполнены в соответствии с проектной документацией, требованиями ТКП 339-2022 и СН 4.04.01-2019 и отвечают требованиям их приёмки. Разрешается производство последующих работ по {next}.</p>
      <Signs p={p} who={[['Исполнитель', execSigner(b) || p.author, 'master'], ['Заказчик', p.client, 'client'], ['Технический надзор', '']]} />
      <p className="pd-note">Акт составлен по форме акта освидетельствования скрытых работ СН 1.03.04-2020 «Организация строительного производства». {actPhotos(p.photos, p.lines).length ? 'Приложение: фотофиксация скрытых работ на следующих листах.' : 'Перед заделкой штроб рекомендуется приложить фото трасс с привязкой к стенам.'}</p>
      <ActAppendix p={p} />
    </>
  );
}

function TraceItem({ t, ph }: { t: Trace; ph: Photo }) {
  return (
    <li>
      {t.note || (ph.ref ? 'привязка по фото' : 'привязка не указана')}
      <TraceSizes t={t} wall={ph.ref} />
    </li>
  );
}

function RefNote({ ph }: { ph: Photo }) {
  if (ph.tag !== 'wall' || !ph.ref || !ph.traces?.length) return null;
  return <p className="pd-note">Размеры посчитаны по фото, они приблизительные. Эталон обведён пунктиром: {refText(ph.ref)}. Перед сверлением проверьте место искателем проводки.</p>;
}

function ActAppendix({ p }: { p: Project }) {
  const list = actPhotos(p.photos, p.lines);
  const urls = usePhotoUrls(list.map(x => x.ph.id));
  if (!list.length) return null;
  return (
    <section className="act-app">
      <h2>Приложение к акту. Фотофиксация скрытых работ</h2>
      <p className="pd-sub">{[p.address || p.name, list.length + ' фото'].filter(Boolean).join(', ')}. Трассы кабелей показаны красным, цифры совпадают с привязками под фото.</p>
      {list.map(({ ph, room, group }, i) => (
        <figure key={ph.id} className="wd-wall act-ph">
          <div className="wd-img" data-photo-wait={urls[ph.id] === undefined || undefined}>
            {urls[ph.id] && <img src={urls[ph.id]} alt={'Фото ' + (i + 1)} />}
            {ph.tag === 'wall' && <RefShape pts={ph.ref?.pts} />}
            {ph.tag === 'wall' && <TraceOverlay traces={ph.traces ?? []} />}
            {ph.tag === 'wall' && <TraceNums traces={ph.traces ?? []} />}
          </div>
          <figcaption>
            <b>Фото {i + 1}.</b> {[room, group, ph.note].filter(Boolean).join(', ') || PHOTO_TAG_LABEL[ph.tag]}{ph.at ? ', ' + dfmt(ph.at) : ''}
          </figcaption>
          {ph.tag === 'wall' && (ph.traces ?? []).length > 0 && (
            <ol className="wd-list">
              {(ph.traces ?? []).map((t, k) => <TraceItem key={k} t={t} ph={ph} />)}
            </ol>
          )}
          <RefNote ph={ph} />
        </figure>
      ))}
    </section>
  );
}

function WiringDoc({ p }: { p: Project }) {
  const walls = wallPhotos(p.photos);
  const urls = usePhotoUrls(walls.map(x => x.id));
  return (
    <>
      <h1>Карта скрытой проводки</h1>
      <p className="pd-sub">{[p.name || 'Без названия', p.address].filter(Boolean).join(', ')}. Фото стен сделаны до штукатурки и отделки, красным показаны трассы кабелей, цифры совпадают с привязками под фото.</p>
      {!walls.length && <p>Фото стен пока нет. Добавьте фото «Стена» в карточке группы и разметьте трассы.</p>}
      {walls.map(ph => (
        <figure key={ph.id} className="wd-wall">
          <div className="wd-img" data-photo-wait={urls[ph.id] === undefined || undefined}>
            {urls[ph.id] && <img src={urls[ph.id]} alt={wallCaption(ph, p.lines)} />}
            <RefShape pts={ph.ref?.pts} />
            <TraceOverlay traces={ph.traces ?? []} />
            <TraceNums traces={ph.traces ?? []} />
          </div>
          <figcaption>{wallCaption(ph, p.lines)}</figcaption>
          {ph.traces?.length ? (
            <ol className="wd-list">
              {ph.traces.map((t, i) => <TraceItem key={i} t={t} ph={ph} />)}
            </ol>
          ) : <p className="pd-note">Трассы на этом фото не размечены.</p>}
          <RefNote ph={ph} />
        </figure>
      ))}
      <p className="pd-note">Не сверлите и не штробите стены над трассами и рядом с ними. Положение трасс показано по фото, размеры из привязок проверяйте рулеткой или детектором проводки.</p>
    </>
  );
}

function AcceptDoc({ p, a }: { p: Project; a: Calc }) {
  const { lib } = useLib();
  const b = lib.brand;
  const x = actsOf(p.acts);
  const skip = dropSet(p.deal);
  const book = usePriceBook(p, a);
  const le = laborEstimate(a, p.work, book.labor, skip);
  const works = le.rows.filter(r => r.qty > 0);
  const est = estimate(buildSpec(a), book.sale, skip);
  const extras = billExtras(p);
  const priced = le.priced || extras.some(e => e.price !== null);
  const workSum = le.total + extrasTotal(extras);
  const mats = Object.keys(book.sale).length > 0 ? est.total : 0;
  const total = grandTotal(mats, workSum);
  return (
    <>
      <BrandHead />
      <h1 className="act-h">Акт сдачи-приёмки выполненных работ</h1>
      <div className="act-top"><span>{p.address || p.name || '—'}</span><span>{actDate(p.acts)}</span></div>
      <p>
        Исполнитель {execTitle(b) || p.author || '________________'}{execInPerson(b)}, с одной стороны, и заказчик {p.client || '________________'}, с другой стороны, составили настоящий акт о том, что исполнитель выполнил, а заказчик принял работы по монтажу электропроводки и {cfgN(p.cfg).house ? 'щитка дома' : 'квартирного щитка'}{p.address ? ' по адресу: ' + p.address : ''}.
      </p>
      {(x.start || x.end) && <p>Сроки выполнения: {ruDate(x.start) || '…'} – {ruDate(x.end) || '…'}.</p>}
      <table>
        <thead>
          <tr><th>№</th><th>Работа</th><th>Ед. изм.</th><th className="r">Количество</th>{priced && <th className="r">Цена, BYN</th>}{priced && <th className="r">Сумма, BYN</th>}</tr>
        </thead>
        <tbody>
          {works.map((r, i) => (
            <tr key={r.def.key}>
              <td>{i + 1}</td>
              <td>{r.def.name}</td>
              <td>{r.def.unit}</td>
              <td className="r">{fmtQty(r.qty)}</td>
              {priced && <td className="r">{r.rate === null ? '—' : fmt(r.rate, 2)}</td>}
              {priced && <td className="r">{r.sum === null ? '—' : fmt(r.sum, 2)}</td>}
            </tr>
          ))}
          {extras.map((e, i) => (
            <tr key={e.id}>
              <td>{works.length + i + 1}</td>
              <td>{e.name}</td>
              <td>{e.unit}</td>
              <td className="r">{fmtQty(e.qty)}</td>
              {priced && <td className="r">{e.price === null ? '—' : fmt(e.price, 2)}</td>}
              {priced && <td className="r">{e.price === null ? '—' : fmt(extraSum(e), 2)}</td>}
            </tr>
          ))}
        </tbody>
        {priced && (
          <tfoot>
            <tr><td colSpan={5}>Работы</td><td className="r">{fmt(workSum, 2)}</td></tr>
            {mats > 0 && <tr><td colSpan={5}>Материалы по спецификации</td><td className="r">{fmt(mats, 2)}</td></tr>}
            {mats > 0 && <tr><td colSpan={5}>Итого</td><td className="r">{fmt(total, 2)}</td></tr>}
          </tfoot>
        )}
      </table>
      <p>Работы выполнены в полном объёме{priced ? ' на сумму ' + fmt(mats > 0 ? total : workSum, 2) + ' BYN' : ''}. Заказчик претензий по объёму, качеству и срокам выполнения работ не имеет.</p>
      {x.warranty > 0 && <p>Гарантийный срок на выполненные работы: {warrantyText(x.warranty)} с даты подписания акта. Гарантия не распространяется на повреждения, вызванные вмешательством третьих лиц и нарушением правил эксплуатации.</p>}
      <p>Заказчику переданы: однолинейная схема щитка, протокол замеров, паспорт щитка с назначением автоматов.</p>
      {execReqs(b).length > 0 && <p>Реквизиты исполнителя: {execReqs(b).join('; ')}.</p>}
      <Signs p={p} who={[['Работы сдал, исполнитель', execSigner(b) || p.author, 'master'], ['Работы принял, заказчик', p.client, 'client']]} />
    </>
  );
}

function ExtraTable({ list }: { list: Extra[] }) {
  return (
    <table>
      <thead><tr><th>№</th><th>Работа</th><th>Ед. изм.</th><th className="r">Количество</th><th className="r">Цена, BYN</th><th className="r">Сумма, BYN</th></tr></thead>
      <tbody>
        {list.map((e, i) => (
          <tr key={e.id}>
            <td>{i + 1}</td>
            <td>{e.name || '—'}</td>
            <td>{e.unit}</td>
            <td className="r">{fmtQty(e.qty)}</td>
            <td className="r">{e.price === null ? '—' : fmt(e.price, 2)}</td>
            <td className="r">{e.price === null ? '—' : fmt(extraSum(e), 2)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const signed = (v: number): string => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), 2);

function OrderDoc({ p }: { p: Project }) {
  const { lib } = useLib();
  const b = lib.brand;
  const list = p.orders ?? [];
  if (!list.length) return <p>Изменения к смете ещё не записаны.</p>;
  return (
    <>
      {list.map(o => (
        <section key={o.n} className="pd-page">
          <BrandHead />
          <h1 className="act-h">Изменения к смете № {o.n}</h1>
          <div className="act-top"><span>{p.address || p.name || '—'}</span><span>{dfmt(o.at)}</span></div>
          <p>
            Исполнитель {execTitle(b) || p.author || '________________'}{execInPerson(b)} и заказчик {p.client || '________________'} согласовали изменения работ по монтажу электропроводки{p.address ? ' по адресу: ' + p.address : ''} после отправки сметы.
          </p>
          <h2>Что изменилось</h2>
          {o.lines.length ? <ul>{o.lines.map((t, i) => <li key={i}>{t}</li>)}</ul> : <p>Группы не менялись.</p>}
          <h2>Дополнительные работы</h2>
          {o.extras.length ? <ExtraTable list={o.extras} /> : <p>Дополнительных работ нет.</p>}
          <table className="pd-sum">
            <tbody>
              <tr><td>Сумма по смете до изменений</td><td className="r">{o.base === null ? 'не записана' : fmt(o.base, 2) + ' BYN'}</td></tr>
              <tr><td>Сумма с изменениями</td><td className="r">{fmt(o.total, 2)} BYN</td></tr>
              {o.base !== null && <tr><td>Разница</td><td className="r">{signed(o.total - o.base)} BYN</td></tr>}
            </tbody>
          </table>
          <p>Остальные условия сметы не меняются. Изменения выполняются после подписания этого документа обеими сторонами.</p>
          {o.ok && <p>Заказчик согласовал изменения по ссылке {dfmt(o.ok)}.</p>}
          <Signs p={p} signs={o.signs} who={[['Исполнитель', execSigner(b) || p.author, 'master'], ['Заказчик', p.client, 'client']]} />
        </section>
      ))}
    </>
  );
}

function WalkDoc({ p }: { p: Project }) {
  const { lib } = useLib();
  const b = lib.brand;
  const items = walkPoints(p.lines);
  const w = p.walk;
  const st = walkStats(w, items);
  const zones = [...new Set(items.map(i => i.zone))];
  const now = useNow();
  return (
    <>
      <BrandHead />
      <h1 className="act-h">Акт чернового обхода</h1>
      <p className="act-c">места точек и проверка проводки до штукатурки</p>
      <div className="act-top"><span>{p.address || p.name || '—'}</span><span>{dfmt(now)}</span></div>
      <p>Исполнитель {execTitle(b) || p.author || '________________'}{execInPerson(b)} и заказчик {p.client || '________________'} обошли объект после черновой прокладки кабеля и до штукатурки. Проверено точек: {st.done} из {st.total}, перенести: {st.move}, добавить: {st.adds}.</p>
      <table>
        <thead><tr><th>Помещение</th><th>Точка</th><th className="r">Шт</th><th>Решение</th></tr></thead>
        <tbody>
          {zones.flatMap(z => items.filter(i => i.zone === z).map(i => {
            const m = w?.pts?.[i.key];
            return (
              <tr key={i.key}>
                <td>{z === NO_ZONE ? '—' : z}</td>
                <td>{i.name}</td>
                <td className="r">{i.n}</td>
                <td>{!m ? 'не проверено' : m.s === 'ok' ? 'на месте' : 'перенести' + (m.note ? ': ' + m.note : '')}</td>
              </tr>
            );
          }))}
        </tbody>
      </table>
      {(w?.adds?.length ?? 0) > 0 && (
        <>
          <h2>Добавить точки</h2>
          <ol>{w?.adds?.map((t, i) => <li key={i}>{t}</li>)}</ol>
        </>
      )}
      <h2>Перед штукатуркой</h2>
      <ul>{WALK_CHECKS.map(c => <li key={c.key}>{c.label}: {w?.checks?.[c.key] ? 'да' : 'нет'}</li>)}</ul>
      <p>Переносы и новые точки выполняются по согласованию сторон и оформляются изменениями к смете.</p>
      <Signs p={p} signs={w?.signs} who={[['Исполнитель', execSigner(b) || p.author, 'master'], ['Заказчик', p.client, 'client']]} />
    </>
  );
}

const OLD_ANS: Record<string, Record<string, string>> = {
  metal: { cu: 'медь', al: 'алюминий' },
  pe: { yes: 'есть', no: 'нет, двухпроводная сеть', jumper: 'перемычка N и PE в розетках' },
  net: { tncs: 'есть отдельный PE (TN-C-S)', tnc: 'только PEN (TN-C)' },
  panel: { fuse: 'пробки', old: 'старые автоматы', mod: 'модульный' }
};

function ObsTable({ p }: { p: Project }) {
  const list = (p.old?.obs ?? []).filter(o => o.text.trim());
  const photos = (p.photos ?? []).filter(ph => ph.tag === 'old');
  const urls = usePhotoUrls(photos.map(x => x.id));
  if (!list.length) return null;
  const c = obsCounts(list);
  return (
    <>
      <h2>Замечания осмотра</h2>
      <p>{OBS_LEVELS.filter(([k]) => c[k]).map(([k, label]) => label + ': ' + c[k]).join('; ')}.</p>
      <table className="pd-obs">
        <thead><tr><th>№</th><th>Замечание</th><th>Где</th><th>Опасность</th></tr></thead>
        <tbody>
          {list.map((o, i) => (
            <tr key={o.id}>
              <td>{i + 1}</td>
              <td>
                {o.text}
                {photos.some(ph => ph.line === o.id) && (
                  <span className="pd-obs-ph" data-photo-wait={photos.some(ph => ph.line === o.id && urls[ph.id] === undefined) || undefined}>
                    {photos.filter(ph => ph.line === o.id).map(ph => urls[ph.id] && <img key={ph.id} src={urls[ph.id]} alt={'Фото к замечанию ' + (i + 1)} />)}
                  </span>
                )}
              </td>
              <td>{o.where || '—'}</td>
              <td>{OBS_LABEL[o.lvl]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function OldDoc({ p, a }: { p: Project; a: Calc }) {
  const o = p.old ?? OLD_EMPTY;
  const v = oldVerdict(p.old, a);
  const ans: [string, string][] = [
    ['Материал жил', OLD_ANS.metal[o.metal]],
    ['Сечение жил групп', o.sec ? fs(o.sec) + ' мм²' : ''],
    ['Защитный проводник PE', OLD_ANS.pe[o.pe]],
    ['Этажный щит', OLD_ANS.net[o.net]],
    ['Щиток квартиры', OLD_ANS.panel[o.panel]],
    ['Сопротивление изоляции', o.ins ? o.ins.replace('.', ',') + ' МОм' : ''],
    ['Возраст проводки', o.age ? o.age + ' ' + plural(pn(o.age, 0), ['год', 'года', 'лет']) : ''],
    ['При осмотре', OLD_SIGNS.filter(s => o.signs.includes(s[0])).map(s => s[1].toLowerCase()).join('; ')]
  ];
  return (
    <>
      <BrandHead />
      <h1>Заключение по состоянию электропроводки</h1>
      <p className="pd-sub">{p.name || 'Без названия'}</p>
      <Meta p={p} />
      <h2>Результаты осмотра</h2>
      <table>
        <tbody>
          {ans.map(([k, val]) => <tr key={k}><td>{k}</td><td>{val || 'не установлено'}</td></tr>)}
        </tbody>
      </table>
      <ObsTable p={p} />
      <h2>Вывод: {v.label.toLowerCase()}</h2>
      <ol className="act-ol">
        {v.findings.map(f => (
          <li key={f.id}><b>{f.title}.</b> {f.text} <i>({f.ref || 'по практике монтажа'})</i></li>
        ))}
      </ol>
      {v.groups.length > 0 && (
        <>
          <h2>Группы проекта</h2>
          <table>
            <thead><tr><th>№</th><th>Группа</th><th>Защита по расчёту</th><th>Старая линия</th></tr></thead>
            <tbody>
              {v.groups.map(g => <tr key={g.no}><td>{g.no}</td><td>{g.name}</td><td>{g.In} А, {fs(g.need)} мм² Cu</td><td>{g.fit ? 'можно оставить' : 'проложить новую'}</td></tr>)}
            </tbody>
          </table>
        </>
      )}
      <p className="pd-note">Заключение составлено по результатам визуального осмотра и замеров, указанных выше. Скрытые участки проводки не вскрывались. Пункты с пометкой «по практике монтажа» не следуют из прямой нормы.</p>
      <SignBlock p={p} />
    </>
  );
}

function CallDoc({ p, a }: { p: Project; a: Calc }) {
  const c = p.call;
  const v = callVerdict(c, a);
  const sym = c?.sym ?? 'rcd';
  const causes = CALL_CAUSES.filter(x => c?.causes?.includes(x.id));
  const notes = v.findings.filter(f => !f.id.startsWith('cause-'));
  return (
    <>
      <BrandHead />
      <h1>Заключение по вызову</h1>
      <p className="pd-sub">{p.name || 'Без названия'}</p>
      <Meta p={p} />
      <p><span className="pd-lb">Обращение: </span>{CALL_SYM_TEXT[sym]}{c?.date ? ', вызов ' + ruDate(c.date) : ''}.</p>
      <h2>Проверка групп</h2>
      <table>
        <thead><tr><th>№</th><th>Группа</th><th>Результат</th><th className="r">Изоляция, МОм</th><th className="r">Утечка, мА</th></tr></thead>
        <tbody>
          {numbered(a).map(({ x, doc }) => {
            const g = c?.lines?.[x.l.id];
            return (
              <tr key={x.l.id}>
                <td>{doc}</td>
                <td>{x.l.name || 'Группа'}{x.l.zone ? ', ' + x.l.zone : ''}</td>
                <td>{markLabel(sym, g?.m)}{g?.m === 'app' && g.app ? ': ' + g.app : ''}</td>
                <td className="r">{g?.ins ? g.ins.replace('.', ',') : '—'}</td>
                <td className="r">{g?.leak ? g.leak.replace('.', ',') : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h2>Причина</h2>
      {causes.length ? <ol className="act-ol">{causes.map(x => <li key={x.id}>{x.text}.</li>)}</ol> : <p>Причина не установлена.</p>}
      {notes.length > 0 && (
        <>
          <h2>Замечания по проверке</h2>
          <ol className="act-ol">{notes.map(f => <li key={f.id}><b>{f.title}.</b> {f.text}{f.ref ? <i> ({f.ref})</i> : null}</li>)}</ol>
        </>
      )}
      <h2>Что сделано и рекомендации</h2>
      <p>{c?.done?.trim() || '______________________________________________________________'}</p>
      <p className="pd-note">Заключение составлено по результатам проверки групп и замеров, указанных выше, на дату вызова. Скрытые участки проводки не вскрывались.</p>
      <SignBlock p={p} />
    </>
  );
}

function ResDoc({ p, a }: { p: Project; a: Calc }) {
  const g = p.grid;
  const load = gridLoad(a);
  const main = load.receivers.filter(r => r.kw >= 1);
  const rest = load.receivers.filter(r => r.kw < 1).reduce((s2, r) => s2 + r.kw, 0);
  return (
    <>
      <div className="pd-meta">
        <div><span>Куда: </span>{g?.res || '________________________ РЭС'}</div>
        <div><span>От: </span>{p.client || '________________________'}</div>
        <div><span>Адрес объекта: </span>{p.address || '________________________'}</div>
      </div>
      <h1>Обращение о выдаче технических условий</h1>
      <p>Прошу выдать технические условия на присоединение к электрическим сетям электроустановки жилого дома по адресу: {p.address || '________________________'}.</p>
      <table>
        <tbody>
          <tr><td>Вид нагрузки</td><td>{load.phases === 3 ? 'трёхфазная, 400 В' : 'однофазная, 230 В'}</td></tr>
          <tr><td>Расчётная электрическая нагрузка</td><td>{fs(load.ask)} кВт</td></tr>
          <tr><td>в том числе на отопление и горячее водоснабжение</td><td>{load.heat ? fs(load.heat) + ' кВт' : 'нет'}</td></tr>
          <tr><td>в том числе на пищеприготовление</td><td>{load.cook ? fs(load.cook) + ' кВт' : 'нет'}</td></tr>
          <tr><td>Установленная мощность электроприёмников</td><td>{fs(load.inst)} кВт</td></tr>
          <tr><td>Категория по надёжности электроснабжения</td><td>{g?.cat ?? GRID_CAT_DEF}</td></tr>
        </tbody>
      </table>
      <h2>Основные электроприёмники</h2>
      <table>
        <thead><tr><th>Электроприёмник</th><th className="r">Количество</th><th className="r">Мощность, кВт</th></tr></thead>
        <tbody>
          {main.map(r => <tr key={r.name}><td>{r.name}</td><td className="r">{r.n}</td><td className="r">{fs(Math.round(r.kw * 10) / 10)}</td></tr>)}
          {rest > 0 && <tr><td>Прочие приборы, освещение и розетки</td><td className="r">—</td><td className="r">{fs(Math.round(rest * 10) / 10)}</td></tr>}
        </tbody>
      </table>
      <p className="pd-note">Расчётная нагрузка определена по расчёту электрощита с коэффициентом одновременности {fs(a.c.ko)}. Результат предварительный: энергоснабжающая организация может запросить дополнительные сведения или свою форму заявления.</p>
      <div className="pd-sign">
        <span>Заявитель {p.client || ''} ______________________</span>
        <span>Дата ______________</span>
      </div>
    </>
  );
}

function GegnDoc({ p, a }: { p: Project; a: Calc }) {
  const g = p.grid;
  const load = gridLoad(a);
  const proto = protocolRows(a);
  const left = proto.filter(r => r.verdict === 'none');
  const bad = proto.filter(r => r.verdict === 'bad');
  const all = numbered(a);
  const kept = all.filter(({ x }) => (x.l.have ?? []).length > 0);
  const ground = houseSpec(a).filter(x => /ГЗШ|PEN|Электрод|Полоса/.test(x.name));
  return (
    <>
      <BrandHead />
      <h1>Электроустановка жилого дома: материалы для осмотра</h1>
      <p className="pd-sub">{p.name || 'Без названия'}</p>
      <Meta p={p} />
      <h2>1. Исходные данные</h2>
      <table>
        <tbody>
          <tr><td>Технические условия</td><td>{g?.tuNo ? '№ ' + g.tuNo : '№ ________'}{g?.tuDate ? ' от ' + ruDate(g.tuDate) : ' от ________'}</td></tr>
          <tr><td>Разрешённая мощность по ТУ</td><td>{g?.tuKw ? g.tuKw.replace('.', ',') + ' кВт' : '________ кВт'}</td></tr>
          <tr><td>Категория по надёжности</td><td>{g?.cat ?? GRID_CAT_DEF}</td></tr>
          <tr><td>Вид нагрузки</td><td>{load.phases === 3 ? 'трёхфазная, 400 В' : 'однофазная, 230 В'}</td></tr>
          <tr><td>Ввод</td><td>{a.house ? a.house.sip.name + (a.house.sip.S ? ' мм²' : '') + (a.house.sip.len > 0 ? ', ' + fs(a.house.sip.len) + ' м от опоры' : '') : (a.inS ? inCableName(a.c, a.inS) : '—')}</td></tr>
          <tr><td>Вводной автомат</td><td>{inOf(a)}</td></tr>
        </tbody>
      </table>
      <h2>2. Перечень электроприёмников по группам</h2>
      <table>
        <thead><tr><th>№</th><th>Группа</th><th>Электроприёмники</th><th className="r">Руст, кВт</th><th>Защита</th><th>Кабель</th></tr></thead>
        <tbody>
          {all.map(({ x, doc }) => (
            <tr key={x.l.id}>
              <td>{doc}</td>
              <td>{x.l.name || 'Группа'}{x.l.zone ? ', ' + x.l.zone : ''}</td>
              <td>{x.l.apps.filter(ap => ap.name.trim()).map(ap => ap.name.trim()).join(', ') || '—'}</td>
              <td className="r">{fmt(x.r.pInst / 1000, 2)}</td>
              <td>{x.r.In ? protName(x.r) : '—'}</td>
              <td>{x.r.In ? cableName(x.r) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>3. Расчётные нагрузки</h2>
      <p>Установленная мощность {fs(load.inst)} кВт, коэффициент одновременности {fs(a.c.ko)}, расчётная нагрузка {fs(load.P)} кВт{load.heat ? ', из неё отопление и ГВС ' + fs(load.heat) + ' кВт' : ''}{load.cook ? ', пищеприготовление ' + fs(load.cook) + ' кВт' : ''}. Ток ввода {fmt(a.Itot, 1)} А{a.phases ? ', по фазам L1 ' + fmt(a.phases.L1, 1) + ' А, L2 ' + fmt(a.phases.L2, 1) + ' А, L3 ' + fmt(a.phases.L3, 1) + ' А' : ''}.</p>
      <h2>4. Заземление и уравнивание потенциалов</h2>
      {a.house ? (
        <ul>{houseChecks(a).filter(x => !/УЗИП|Уличные|Котёл|Петля/.test(x.t)).map(x => <li key={x.t}>{x.t}</li>)}</ul>
      ) : <p>Система заземления TN-C-S: PEN разделяется на PE и N на вводе.</p>}
      {ground.length > 0 && (
        <table>
          <thead><tr><th>Элемент</th><th className="r">Количество</th><th>Примечание</th></tr></thead>
          <tbody>{ground.map(x => <tr key={x.name}><td>{x.name}</td><td className="r">{x.qty}</td><td>{x.note}</td></tr>)}</tbody>
        </table>
      )}
      <p>Проводники основной системы уравнивания потенциалов присоединены к ГЗШ от: ☐ водопровода, ☐ газопровода после изолирующей вставки, ☐ системы отопления, ☐ металлических конструкций здания, ☐ ванны или душевого поддона. Сечение проводников ______ мм².</p>
      <h2>5. Сверка расчёта, замеров и выполненных работ</h2>
      <ul>
        <li>Измерено групп: {proto.length - left.length} из {proto.length}{left.length ? '; без замеров: ' + left.map(r => r.no).join(', ') : ''}.</li>
        <li>{bad.length ? 'Не соответствуют по замерам: ' + bad.map(r => r.no).join(', ') + '. Устраните до осмотра.' : 'Замечаний по замерам нет.'}</li>
        <li>{haveText(a, kept.map(k => k.doc))}</li>
        <li>Однолинейная схема щитка А3 и протокол замеров приложены и совпадают с перечнем групп выше.</li>
      </ul>
      <p className="pd-note">Материалы собраны из расчёта электрощита и не заменяют проектную документацию, если её требуют технические условия. Результат предварительный.</p>
      <SignBlock p={p} />
    </>
  );
}

function haveText(a: Calc, kept: string[]): string {
  const old = [a.c.haveBox ? 'Корпус щитка существующий.' : '', a.c.haveIn ? 'Вводной автомат существующий.' : ''].filter(Boolean).join(' ');
  if (kept.length) return ['Существующее оборудование оставлено: ' + kept.join(', ') + '.', old].filter(Boolean).join(' ');
  return old ? old + ' Остальное оборудование щитка новое.' : 'Всё оборудование щитка новое.';
}

const live = (a: Calc): boolean => a.rows.some(x => !x.r.empty && !!x.r.In);

function feedText(a: Calc, s: SubCalc): string {
  const n = numbered(a).find(y => y.x.l.id === s.l.id);
  if (!n || n.x.r.empty || !n.x.r.In) return 'групп с приборами пока нет.';
  return 'питание от ' + n.doc + ', ' + protName(n.x.r).replace(/^[АД]/, s => s.toLowerCase()) + ', кабель ' + cableName(n.x.r) + ', ' + fmt(n.x.r.len, 0) + ' м, потеря напряжения ' + fmt(n.x.r.drop, 1) + ' %. Вводной автомат ' + inOf(s.a) + ', расчётная мощность ' + fmt(s.a.P / 1000, 1) + ' кВт, корпус на ' + s.a.size + ' ' + plural(s.a.size, ['модуль', 'модуля', 'модулей']) + '.';
}

function A3Doc({ p, a }: { p: Project; a: Calc }) {
  const { lib } = useLib();
  return <div className="printdoc a3doc" aria-hidden="true">{panels(p, a).filter(v => live(v.a)).map(v => <DrawingA3 key={v.id} p={v.p} a={v.a} company={execTitle(lib.brand)} author={lib.brand.name.trim() || p.author} />)}</div>;
}

function EstimatePart({ p, a }: { p: Project; a: Calc }) {
  const book = usePriceBook(p, a);
  const skip = dropSet(p.deal);
  const est = estimate(buildSpec(a), book.sale, skip);
  const priced = Object.keys(book.sale).length > 0;
  const le = laborEstimate(a, p.work, book.labor, skip);
  const works = le.rows.filter(r => r.qty > 0);
  const extras = billExtras(p);
  const noRate = works.filter(r => r.price === null).length + extras.filter(e => e.price === null).length;
  const workSum = le.total + extrasTotal(extras);
  return (
    <>
      <h2>Спецификация</h2>
      <table>
        <thead>
          <tr><th>Позиция</th><th className="r">Количество</th><th>Примечание</th>{priced && <th className="r">Цена, BYN</th>}{priced && <th className="r">Сумма, BYN</th>}</tr>
        </thead>
        <tbody>
          {est.rows.filter(r => !r.off).map(({ item, price, sum }, i) => (
            <tr key={i}>
              <td>{item.name}</td>
              <td className="r">{item.qty}</td>
              <td>{item.note}</td>
              {priced && <td className="r">{price === null ? '—' : fmt(price, 2)}</td>}
              {priced && <td className="r">{sum === null ? '—' : fmt(sum, 2)}</td>}
            </tr>
          ))}
        </tbody>
        {priced && (
          <tfoot>
            <tr><td colSpan={4}>{le.priced || extras.length > 0 ? 'Материалы' : 'Итого по смете'}</td><td className="r">{fmt(est.total, 2)}</td></tr>
          </tfoot>
        )}
      </table>
      {priced && est.missing > 0 && <p className="pd-note">Для {est.missing} поз. не задана цена или количество, они не входят в итог.</p>}
      {(le.priced || extras.length > 0) && (
        <>
          <h2>Работы</h2>
          <table>
            <thead>
              <tr><th>Работа</th><th className="r">Количество</th><th className="r">Цена, BYN</th><th className="r">Сумма, BYN</th></tr>
            </thead>
            <tbody>
              {works.map(r => (
                <tr key={r.def.key}>
                  <td>{r.def.name}</td>
                  <td className="r">{unitQty(r.qty, r.def.unit)}</td>
                  <td className="r">{r.rate === null ? '—' : fmt(r.rate, 2)}</td>
                  <td className="r">{r.sum === null ? '—' : fmt(r.sum, 2)}</td>
                </tr>
              ))}
              {extras.map(e => (
                <tr key={e.id}>
                  <td>{e.name}</td>
                  <td className="r">{fmtQty(e.qty) + ' ' + e.unit}</td>
                  <td className="r">{e.price === null ? '—' : fmt(e.price, 2)}</td>
                  <td className="r">{e.price === null ? '—' : fmt(extraSum(e), 2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={3}>Работы</td><td className="r">{fmt(workSum, 2)}</td></tr>
              <tr><td colSpan={3}>Итого: работы и материалы</td><td className="r">{fmt(grandTotal(est.total, workSum), 2)}</td></tr>
            </tfoot>
          </table>
          {noRate > 0 && <p className="pd-note">Для {noRate} {plural(noRate, ['работы', 'работ', 'работ'])} не задана цена, они не входят в итог.</p>}
        </>
      )}
    </>
  );
}

function EstimateDoc({ p, a }: { p: Project; a: Calc }) {
  return (
    <div className="printdoc" aria-hidden="true">
      <BrandHead />
      <h1>Смета</h1>
      <p className="pd-sub">{p.name || 'Без названия'}</p>
      <Meta p={p} />
      <EstimatePart p={p} a={a} />
      <p className="pd-note">Смета предварительная: ввод, мелкие материалы и точный расход кабеля уточняются по месту.</p>
      <SignBlock p={p} />
      <DocFoot p={p} />
    </div>
  );
}

function ReportDoc({ p, a }: { p: Project; a: Calc }) {
  const c = a.c;
  const boxes = shieldCount(a);
  const three = c.supply === 3;
  const now = dfmt(useNow());
  return (
    <div className="printdoc" aria-hidden="true">
      <BrandHead />
      <h1>Расчёт электрощита</h1>
      <p className="pd-sub">{p.name || 'Без названия'}</p>
      <div className="pd-meta">
        {p.address && <div><span>Объект: </span>{p.address}</div>}
        {p.client && <div><span>Заказчик: </span>{p.client}</div>}
        {p.author && <div><span>Исполнитель: </span>{p.author}</div>}
        <div><span>Дата: </span>{now}</div>
      </div>
      <p>
        <span className="pd-lb">Питание: </span>{three ? '3 фазы, 400 В' : '1 фаза, 230 В'}; <span className="pd-lb">прокладка: </span>{c.method === 'wall' ? 'скрытая' : 'открытая'}; <span className="pd-lb">потеря напряжения </span>{dropText(c.drop, c.feeder)}; <span className="pd-lb">Ко </span>{fs(c.ko)}; <span className="pd-lb">поправка </span>{fs(c.k)}
      </p>
      <h2>Группы линий</h2>
      <table>
        <thead>
          <tr>
            <th>№</th><th>Группа</th>{three && <th>Фаза</th>}<th className="r">Уст., Вт</th><th className="r">Ток, А</th><th>Защита</th><th>Кабель</th><th className="r">ΔU, %</th><th>Статус</th>
          </tr>
        </thead>
        <tbody>
          {numbered(a).map(({ x, doc }) => {
            const r = x.r;
            return (
              <tr key={x.l.id}>
                <td>{doc}</td>
                <td>{x.l.name.trim() || 'Без названия'}</td>
                {three && <td>{r.three ? '3Ф' : phaseKey(x.l, false)}</td>}
                {r.empty ? (
                  <>
                    <td className="r">0</td>
                    <td className="r">—</td>
                    <td colSpan={4}>нет приборов</td>
                  </>
                ) : (
                  <>
                    <td className="r">{fmt(r.pInst, 0)}</td>
                    <td className="r">{fmt(r.I, 1)}</td>
                    <td>{r.In ? protName(r) : '—'}</td>
                    <td>{r.In ? cableName(r) : '—'}</td>
                    <td className="r">{r.In ? fmt(r.drop, 1) : '—'}</td>
                    <td>{STATUS[r.status]}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={three ? 3 : 2}>Всего</td>
            <td className="r">{fmt(a.sumInst, 0)}</td>
            <td className="r">{fmt(a.Itot, 1)}</td>
            <td colSpan={4}>Расчётная мощность {fmt(a.P / 1000, 1)} кВт</td>
          </tr>
        </tfoot>
      </table>
      <h2>Ввод и щиток</h2>
      <p>
        Вводной автомат: {inOf(a)}{a.inS ? ', кабель ввода ' + inCableName(c, a.inS) : ''}. Защита групп: {protMode(a) + (a.uzos.length ? ', у каждого УЗО своя шина N' : '')}{a.rows.some(x => x.r.rcd && x.r.rcdA && !x.r.empty && x.r.rcdT !== 'AC') ? ', тип A для групп с электроникой' : ''}{a.rows.some(x => x.r.arc && !x.r.empty) ? '; УЗДП на ' + (c.afdd === 'sock' ? 'розеточные группы' : 'однофазные группы') : ''}.{a.devs.some(d => d.kind === 'vr') ? ' Реле контроля напряжения после вводного автомата.' : ''}{a.devs.some(d => d.kind === 'spd') ? ' УЗИП тип ' + spdType(c) + ' после вводного автомата.' : ''} {boxes > 1 ? boxes + ' ' + plural(boxes, ['щиток', 'щитка', 'щитков']) : 'Щиток'} на {a.size} {plural(a.size, ['модуль', 'модуля', 'модулей'])}, занято {a.modSum}.
      </p>
      {a.phases && (
        <p>Токи по фазам: L1 {fmt(a.phases.L1, 1)} А, L2 {fmt(a.phases.L2, 1)} А, L3 {fmt(a.phases.L3, 1)} А; перекос {fmt(a.imb, 0)} %.</p>
      )}
      <p>Выделенная мощность {fmt(c.alloc, 1)} кВт: {a.P / 1000 <= c.alloc * 0.9 ? 'укладывается' : (a.P / 1000 <= c.alloc ? 'на пределе' : 'превышение')}.</p>
      {(a.subs ?? []).map(s => (
        <p key={s.l.id}><b>Подщиток «{boardName(s.l)}»:</b> {feedText(a, s)}</p>
      ))}
      {allCalcs(a).filter(q => q === a || live(q)).flatMap((q, n) => Array.from({ length: schemParts(q) }, (_, k) => (
        <div className="pd-keep" key={n + '-' + k}>
          <h2>Схема щитка{q.c.sub ? ' «' + q.c.sub.name + '»' : ''}{k ? ', продолжение' : ''}</h2>
          <Schematic a={q} part={k} />
        </div>
      )))}
      {hasMeasurements(a) && (
        <>
          <h2>Протокол замеров</h2>
          <ProtoTable a={a} />
        </>
      )}
      <FloorPart a={a} />
      <WeakPart p={p} a={a} />
      <EstimatePart p={p} a={a} />
      <p className="pd-note">
        Допустимые токи кабелей по таблицам 1.3.4 и 1.3.6 ПУЭ, на которые ссылается ТКП 339-2022, с поправкой; УЗО 30 мА на розетки и свет по ТКП 339-2022 с изм. № 1, п. 4.3.18.5; коэффициенты спроса и одновременности приняты по практике. Потеря напряжения: 3 % для освещения и 5 % для остальных групп, на линиях длиннее 100 м допуск растёт на 0,005 % за метр, но не более чем на 0,5 % (СН 4.04.01-2019, п. 9.14); сопротивление меди 0,0225 Ом·мм²/м. Допустимые токи взяты из ПУЭ и не сверены с таблицами МЭК 364-5-523 (ГОСТ 30331.15-2001 их не содержит); минимальное сечение жилы 1,5 мм² по табл. 52J. Ввод по СН 4.04.01-2019, п. 9.12, селективность по п. 10.5; отключение короткого замыкания за 0,4 с проверено по заданной петле фаза-нуль питающей сети (ТКП 339-2022, п. 4.3.5.4). Длины кабеля даны с запасом 10 %, ввод и мелочь уточняются по месту. Нормы: {normsEdition(deliveredAt(p))}, ГОСТ 30331.15-2001. Результат предварительный: проект щитка и монтаж согласуйте с аттестованным электриком.
      </p>
      <h2>Допущения и источники</h2>
      <Assumptions list={assumptionsOf(p)} />
      <SignBlock p={p} />
      <div className="pd-foot">{stamp(now, deliveredAt(p))}</div>
    </div>
  );
}

function WeakPart({ p, a }: { p: Project; a: Calc }) {
  const w = a.weak;
  const pts = p.weak?.pts ?? [];
  if (!w || !w.points) return null;
  return (
    <>
      <h2>Слаботочные сети</h2>
      <table>
        <thead>
          <tr><th>Помещение</th><th>Назначение</th><th className="r">Кол-во</th><th className="r">Длина от щитка, м</th><th>Кабель</th></tr>
        </thead>
        <tbody>
          {pts.map(x => (
            <tr key={x.id}>
              <td>{x.room || '—'}</td>
              <td>{WEAK_KINDS[x.kind].label}</td>
              <td className="r">{x.n}</td>
              <td className="r">{String(x.len) || '—'}</td>
              <td>{WEAK_KINDS[x.kind].cable}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pd-note">Каждая точка отдельной линией от слаботочного щитка{w.ont ? ', в щитке оптический терминал провайдера и роутер' : ', в щитке роутер'}{w.sw ? ', коммутатор на ' + portsText(w.sw) + (w.poe ? ' с PoE' : '') : ''}{w.split ? ', делитель TV на ' + w.split + ' ' + plural(w.split, ['выход', 'выхода', 'выходов']) : ''}. Длина линии UTP не более {UTP_MAX} м (ISO/IEC 11801). Слаботочные кабели прокладываются отдельно от силовых (практика).</p>
    </>
  );
}

function FloorPart({ a }: { a: Calc }) {
  const rooms = (a.floor ?? []).map(r => ({ r, x: floorCalc(r) }));
  if (!rooms.length) return null;
  return (
    <>
      <h2>Тёплый пол</h2>
      <table>
        <thead>
          <tr><th>Помещение</th><th>Система</th><th className="r">Площадь, м²</th><th>Изделие</th><th className="r">Мощность, Вт</th></tr>
        </thead>
        <tbody>
          {rooms.map(({ r, x }) => (
            <tr key={r.id}>
              <td>{r.name || FLOOR_USES[r.use].name}</td>
              <td>{FLOOR_SYS[r.sys].label}</td>
              <td className="r">{fmt(x.area, 1)}</td>
              <td>{x.product}{x.size ? ', ' + x.size : ''}</td>
              <td className="r">{fmt(x.watts, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pd-note">Каждое помещение с отдельным терморегулятором и датчиком температуры пола, питание отдельной группой с УЗО ({UZO_REF}){rooms.some(o => o.r.use === 'bath') ? '; в полу ванной нагревательный элемент с металлическим экраном, присоединённым к PE (' + BATH_REF + ')' : ''}.</p>
    </>
  );
}
