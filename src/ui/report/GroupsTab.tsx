import { useState } from 'react';
import { numbered } from '../../core/boards';
import type { Calc, LineType } from '../../core/types';
import { fmt, plural } from '../../core/format';
import { LOAD_WARN, STATUS, TYPES } from '../../core/norms';
import { cableName, inOf, protName } from '../../core/protection';
import { NO_ZONE, OTHER, groupBars, inputUse, roomShares, sortBars, typeShares } from '../../core/repstats';
import type { BarSort, GroupBar, Share } from '../../core/repstats';
import { DataTable } from '../kit';
import { BarChart, Donut, Ring } from './charts';
import type { BarDatum } from './charts';
import { BP, useMedia } from '../media';
import { Seg } from '../common';
import { RepLayout } from './RepLayout';

type View = 'load' | 'drop' | 'rooms' | 'types';

const VIEWS: [View, string][] = [['load', 'Загрузка'], ['drop', 'Потеря U'], ['rooms', 'Помещения'], ['types', 'Типы']];
const TOP = 8;

const loadTone = (b: GroupBar): string => (b.load > 1 ? 'bad' : b.load > LOAD_WARN ? 'warn' : 'ok');
const dropTone = (b: GroupBar): string => (b.dropUse > 1 ? 'bad' : b.dropUse > LOAD_WARN ? 'warn' : 'ok');

const toLoad = (b: GroupBar): BarDatum => ({ id: b.id, sub: b.no, label: b.name, value: b.load, tone: loadTone(b), text: fmt(b.load * 100, 0) + ' %' });
const toDrop = (b: GroupBar): BarDatum => ({ id: b.id, sub: b.no, label: b.name, value: b.dropUse, tone: dropTone(b), text: fmt(b.drop, 1) + ' %' });

const zoneKey = (z: string) => (z.trim() || NO_ZONE).toLowerCase();

export function GroupsTab({ a, empty }: { a: Calc; empty: boolean }) {
  const [view, setView] = useState<View>('load');
  const [sort, setSort] = useState<BarSort>('load');
  const [all, setAll] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [roomHot, setRoomHot] = useState<string | null>(null);
  const phone = useMedia(BP.tablet);
  const [chart, setChart] = useState(false);
  const three = a.c.supply === 3;
  const nums = numbered(a);
  const live = nums.map(n => n.x).filter(x => !x.r.empty);
  const nBad = live.filter(x => x.r.status === 'bad').length;
  const nWarn = live.filter(x => x.r.status === 'warn').length;
  const brands = new Set(nums.map(n => n.x).filter(x => x.r.In).map(x => x.r.cab || 'ВВГнг(А)-LS'));
  const brand = brands.size === 1 ? [...brands][0] : '';
  const use = inputUse(a);
  const bars = groupBars(a);
  const rooms = roomShares(a);
  const types = typeShares(a);
  const byView = view === 'drop' ? 'drop' : 'load';
  const ordered = sortBars(bars, sort === 'no' ? 'no' : byView);
  const shown = all ? ordered : ordered.slice(0, TOP);
  const rows = nums.filter(({ x }) => !room || zoneKey(x.l.zone ?? '') === room);
  const clean = rows.every(({ x }) => x.r.empty || x.r.status === 'ok');
  const zones = new Map<string, [string, number]>();
  for (const { x } of nums) {
    const k = zoneKey(x.l.zone ?? '');
    zones.set(k, [zones.get(k)?.[0] ?? (x.l.zone?.trim() || NO_ZONE), (zones.get(k)?.[1] ?? 0) + 1]);
  }
  const focus = bars.find(b => b.id === (hot ?? pick));
  const pickRow = (id: string) => {
    setPick(id);
    setRoom(null);
    setChart(false);
    requestAnimationFrame(() => document.getElementById('gt-' + id)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };
  const pickRoom = (k: string) => {
    setRoom(room === k || k === OTHER ? null : k);
    setChart(false);
  };
  const typeCls = (s: Share) => 'ty-' + s.key;
  const status = (
    <>
      {nBad > 0 && <span className="pill bad">{nBad} {plural(nBad, ['нарушение', 'нарушения', 'нарушений'])}</span>}
      {nWarn > 0 && <span className="pill warn">{nWarn} {plural(nWarn, ['совет', 'совета', 'советов'])}</span>}
      {!nBad && !nWarn && <span className="pill ok">Нарушений нет</span>}
    </>
  );
  const readout = focus
    ? <><b className="mono">{focus.no}</b> {focus.name} · {fmt(focus.I, 1)} из {focus.In} А · ΔU {fmt(focus.drop, 1)} из {fmt(focus.limit, 1)} %</>
    : view === 'load'
      ? <>Ток группы от номинала автомата. Линия на {fmt(LOAD_WARN * 100, 0)} %: выше автомат греется в плотном щитке.</>
      : <>Потеря напряжения от предела группы: 3 % для света и 5 % для остальных (СН 4.04.01-2019, п. 9.14).</>;
  return (
    <RepLayout className="rep-groups" side={!empty && (
      <>
        <section className="box rep-kpi" aria-labelledby="rep-sum-h">
          <div className="box-h">
            <h3 id="rep-sum-h" className="grow">Итоги расчёта</h3>
            {status}
          </div>
          <div className="kpi">
            <Ring value={use.pUse} label={'Расчётная мощность ' + fmt(use.kw, 1) + ' из ' + fmt(use.alloc, 1) + ' кВт выделенной'}>
              <span className="kpi-k">Расчётная мощность</span>
              <span className="kpi-v">{fmt(use.kw, 1)} <small>кВт</small></span>
              <span className="kpi-s">из {fmt(use.alloc, 1)} кВт выделенной</span>
            </Ring>
            <Ring value={use.iUse} label={(three ? 'Ток самой загруженной фазы ' : 'Ток ввода ') + fmt(use.i, 1) + ' А, вводной ' + inOf(a)}>
              <span className="kpi-k">{three ? 'Ток макс. фазы' : 'Ток ввода'}</span>
              <span className="kpi-v">{fmt(use.i, 1)} <small>А</small></span>
              <span className={'kpi-s' + (!a.inIn && a.P > 0 ? ' bad' : '')}>вводной {inOf(a)}</span>
            </Ring>
          </div>
          {use.phases && (
            <div className="kpi-ph" role="img" aria-label={'Токи по фазам: ' + use.phases.map(([k, i]) => k + ' ' + fmt(i, 1) + ' А').join(', ') + ', перекос ' + fmt(a.imb, 0) + ' %'}>
              {use.phases.map(([k, i, u]) => (
                <div key={k} className="kpi-ph-r">
                  <span className="mono">{k}</span>
                  <span className="kpi-ph-t"><i className={'ph-' + k.toLowerCase()} style={{ width: Math.min(100, u * 100) + '%' }} /></span>
                  <span className="mono">{fmt(i, 1)} А</span>
                </div>
              ))}
              <span className="kpi-s">Перекос фаз {fmt(a.imb, 0)} %</span>
            </div>
          )}
          <dl className="kpi-f">
            <div><dt>Установленная</dt><dd>{fmt(a.sumInst / 1000, 1)} кВт</dd></div>
            <div><dt>Групп</dt><dd>{bars.length}</dd></div>
          </dl>
        </section>
        {phone && <Seg name="rep-view" label="Вид групп" value={chart ? 'chart' : 'table'} items={[['table', 'Таблица'], ['chart', 'График']]} onChange={v => setChart(v === 'chart')} />}
        {(!phone || chart) && <section className="box rep-chart" aria-labelledby="rep-ch-h">
          <div className="box-h">
            <h3 id="rep-ch-h" className="grow">Нагрузка групп</h3>
          </div>
          <div className="ch-tabs" role="group" aria-label="Что показать">
            {VIEWS.map(([v, t]) => (
              <button key={v} type="button" className="ch-tab" aria-pressed={view === v} onClick={() => { setView(v); setHot(null); }}>{t}</button>
            ))}
          </div>
          {(view === 'load' || view === 'drop') && (
            <>
              <p className="ch-read" aria-live="polite">{readout}</p>
              <BarChart
                data={shown.map(view === 'load' ? toLoad : toDrop)}
                mark={view === 'load' ? LOAD_WARN : 1}
                markLabel={view === 'load' ? fmt(LOAD_WARN * 100, 0) + ' %' : 'предел'}
                max={1}
                label={view === 'load' ? 'Загрузка автоматов групп' : 'Потеря напряжения групп от предела'}
                hot={hot ?? pick}
                onHot={setHot}
                onPick={pickRow}
              />
              <div className="ch-foot">
                <button type="button" className="link" onClick={() => setSort(sort === 'no' ? byView : 'no')}>{sort === 'no' ? 'Сначала самые загруженные' : 'По номеру группы'}</button>
                {bars.length > TOP && <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Свернуть' : 'Все ' + bars.length}</button>}
              </div>
            </>
          )}
          {view === 'rooms' && (
            <>
              <p className="ch-read">Установленная мощность по помещениям. Нажмите на помещение, чтобы оставить в таблице только его группы.</p>
              <BarChart
                data={rooms.map(s => ({ id: s.key, label: s.label, value: s.part, tone: 'acc', text: fmt(s.w / 1000, 1) + ' кВт' }))}
                label="Установленная мощность по помещениям"
                hot={roomHot ?? room}
                onHot={setRoomHot}
                onPick={pickRoom}
              />
            </>
          )}
          {view === 'types' && (
            <Donut data={types.map(s => ({ ...s, label: TYPES[s.key as LineType].short }))} label="Установленная мощность по типам групп" center={fmt(a.sumInst / 1000, 1)} sub="кВт" cls={typeCls} hot={roomHot} onHot={setRoomHot} />
          )}
        </section>}
      </>
    )}>
      {(!phone || !chart) && <>
      <div className="gt-head">
        <h3 className="sec-t">Группы линий <span className="sec-n">{rows.length}{room ? ' из ' + nums.length : ''}</span></h3>
        {zones.size > 1 && (
          <div className="chips gt-rooms" role="group" aria-label="Помещение">
            <button type="button" className="chip" aria-pressed={!room} onClick={() => setRoom(null)}>Все <b>{nums.length}</b></button>
            {[...zones.entries()].map(([k, [t, n]]) => (
              <button key={k} type="button" className="chip" aria-pressed={room === k} onClick={() => setRoom(room === k ? null : k)}>{t} <b>{n}</b></button>
            ))}
          </div>
        )}
      </div>
      <DataTable label="Таблица групп" className="gtab" head={<><th>Гр.</th><th>Название</th>{three && <th>Фаза</th>}<th className="num">Установл., Вт</th><th className="num">Ток, А</th><th>Защита</th><th>{brand ? 'Кабель ' + brand : 'Кабель'}</th><th className="num" title="Потеря напряжения">Потеря U, %</th>{!clean && <th>Статус</th>}</>} foot={!room ? (
        <tr>
          <td className="c-t" colSpan={three ? 3 : 2}>Всего</td>
          <td className="num c-m" data-k="Установлено">{fmt(a.sumInst, 0)}<span className="dt-u"> Вт</span></td>
          <td className="num c-m" data-k="Ток">{fmt(a.Itot, 1)}<span className="dt-u"> А</span></td>
          <td colSpan={clean ? 3 : 4} className="c-v">Расчётная мощность {fmt(a.P / 1000, 1)} кВт</td>
        </tr>
      ) : undefined}>
        {rows.map(({ x, no }) => {
          const r = x.r;
          const on = (hot ?? pick) === x.l.id;
          const head = (
            <>
              <td className="mono c-k">{no}</td>
              <td className="c-t">{x.l.name}{x.l.zone?.trim() && <small className="gt-z">{x.l.zone.trim()}</small>}</td>
              {three && <td className="mono c-m" data-k="Фаза">{r.three ? '3Ф' : (x.l.phase === '3' ? '3Ф' : x.l.phase)}</td>}
            </>
          );
          if (r.empty) {
            return (
              <tr key={x.l.id} id={'gt-' + x.l.id}>
                {head}
                <td className="num c-x">0</td>
                <td className="num c-x">—</td>
                <td colSpan={4} className="muted c-m">нет приборов</td>
              </tr>
            );
          }
          return (
            <tr key={x.l.id} id={'gt-' + x.l.id} className={on ? 'gt-on' : undefined} onPointerEnter={() => setHot(x.l.id)} onPointerLeave={() => setHot(null)}>
              {head}
              <td className="num c-m">{fmt(r.pInst, 0)}<span className="dt-u"> Вт</span></td>
              <td className="num c-m"><span className="gt-i">{fmt(r.I, 1)}<span className="dt-u"> А</span>{r.In ? <span className="gt-bar" aria-hidden="true"><i className={r.load > 1 ? 'bad' : r.load > LOAD_WARN ? 'warn' : undefined} style={{ width: Math.min(100, r.load * 100) + '%' }} /></span> : null}</span></td>
              <td className="mono c-v">{r.In ? protName(r) : '—'}</td>
              <td className="mono c-m" data-k={brand || undefined}>{r.In ? (brand ? cableName(r).slice(brand.length + 1) : cableName(r)) : '—'}</td>
              <td className="num c-m" data-k="ΔU">{r.In ? fmt(r.drop, 1) : '—'}<span className="dt-u"> %</span></td>
              {!clean && <td className="c-s">{r.status === 'ok' ? <span className="st-ok">{STATUS.ok}</span> : <span className={'pill ' + r.status}>{STATUS[r.status]}</span>}</td>}
            </tr>
          );
        })}
      </DataTable>
      </>}
    </RepLayout>
  );
}
