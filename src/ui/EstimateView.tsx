import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { allRows } from '../core/boards';
import type { EstimateShare } from '../core/links';
import { packApproval, packOrderReply, replyUrl } from '../core/links';
import { toggleName, workOpt } from '../core/deal';
import { billExtras, extraSum, extrasTotal } from '../core/changes';
import { calcAll, shieldCount } from '../core/calc';
import { buildSpec, estimate } from '../core/spec';
import { grandTotal, laborEstimate, unitQty } from '../core/labor';
import { dfmt, fmt, plural } from '../core/format';
import { Toaster } from './common';
import { Totals } from './Labor';
import { IconPrint } from './Icons';
import { Button, DataTable } from './kit';
import { toastBad } from './toast';
import { tierSales } from '../core/tiers';
import type { TierDef, TierId } from '../core/tiers';
import { TierCards } from './Tiers';
import { Tabs, TabPanel } from './common';
import { CabChanges, CabPay, CabSteps, CabWaiting, orderReplyOf, orderText, sendToMaster } from './Cabinet';
import type { CabOrder } from '../core/cabinet';
import { signReply } from '../core/signcode';
import type { Signing } from './SignSheet';
import { SignSheet } from './SignSheet';
import { flatLevels } from '../core/roomplan';
import { CabFlat } from './parts';
import '../styles/client.css';
import '../styles/cabinet.css';

export function approveText(e: EstimateShare, materials: number, works: number, url: string, tier?: TierDef, dropped = 0): string {
  const p = e.p;
  return 'Согласую смету «' + (p.name || 'Без названия') + '»' + (p.address ? ', ' + p.address : '') + (tier ? ', вариант «' + tier.title + '»' : '') + ' на ' + fmt(grandTotal(materials, works), 2) + ' BYN (работы ' + fmt(works, 2) + ', материалы ' + fmt(materials, 2) + ')' + (dropped ? ', без ' + dropped + ' ' + plural(dropped, ['позиции', 'позиций', 'позиций']) : '') + '. ' + url;
}

function OptCheck({ name, on, onToggle }: { name: string; on: boolean; onToggle: () => void }) {
  return (
    <label className="ev-opt">
      <input type="checkbox" checked={on} onChange={onToggle} />
      <span>В смете</span>
      <span className="sr">: {name}</span>
    </label>
  );
}

export const BY_HAND = 'По этой ссылке ответ не приходит мастеру сам. Ampli подготовит сообщение, а вы отправите его мастеру в мессенджере.';

export interface LiveReply {
  estimate: number | null;
  orders: ReadonlyMap<number, number>;
  busy: boolean;
  code: boolean;
  send: (text: string, code: string | null) => Promise<string | null>;
}

export function EstimateView({ data, live, onClose }: { data: EstimateShare; live?: LiveReply; onClose: () => void }) {
  const p = data.p;
  const cab = data.cab;
  const deal = cab?.deal;
  const [drop, setDrop] = useState<string[]>(() => deal?.drop ?? []);
  const off = useMemo(() => new Set(drop), [drop]);
  const tiers = useMemo(() => (data.tiers && !deal ? tierSales(p, [data.prices, ...data.tiers], data.labor, off) : []), [p, data.prices, data.labor, data.tiers, off, deal]);
  const [pick, setPick] = useState<TierId>(() => (tiers.some(t => t.def.id === 'safe') ? 'safe' : 'base'));
  const tier = tiers.length > 1 ? tiers.find(t => t.def.id === pick) ?? tiers[0] : null;
  const base = useMemo(() => calcAll(p.lines, p.cfg, p), [p]);
  const a = tier ? tier.calc : base;
  const prices = tier ? tier.prices : data.prices;
  const opt = useMemo(() => new Set(p.opt ?? []), [p.opt]);
  const flip = (n: string) => {
    if (!deal) setDrop(d => toggleName(d, n, !d.includes(n)));
  };
  const est = useMemo(() => estimate(buildSpec(a), prices, off), [a, prices, off]);
  const full = useMemo(() => laborEstimate(a, p.work, data.labor), [a, p.work, data.labor]);
  const le = useMemo(() => laborEstimate(a, p.work, data.labor, off), [a, p.work, data.labor, off]);
  const extras = useMemo(() => billExtras(p), [p]);
  const workSum = useMemo(() => grandTotal(le.total, extrasTotal(extras)), [le, extras]);
  const works = full.rows.filter(r => r.qty > 0 && full.priced);
  const noRate = works.filter(r => r.price === null).length + extras.filter(e => e.price === null).length;
  const groups = allRows(a).filter(x => !x.r.empty && x.r.In && !x.l.feed).length;
  const [fallback, setFallback] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (fallback !== null && ta.current) {
      ta.current.focus();
      ta.current.select();
    }
  }, [fallback]);
  const [signing, setSigning] = useState<Signing | null>(null);
  const [handed, setHanded] = useState(false);
  const deliver = async (s: Signing, code: string | null): Promise<string | null> => {
    if (live) return live.send(s.reply, code);
    const here = window.location.href;
    const url = data.ref ? replyUrl(code === null ? s.reply : await signReply(data.ref, code, s.reply), here) : here;
    if (!await sendToMaster(s.text(url), setFallback, s.done)) return 'Сообщение мастеру не отправлено. Нажмите ещё раз';
    setHanded(true);
    return null;
  };
  const start = (s: Signing) => {
    if (live ? live.code : data.code && data.ref) {
      setSigning(s);
      return;
    }
    void deliver(s, null).then(e => { if (e) toastBad(e); });
  };
  const approve = () => {
    const reply = { ref: data.ref ?? '', name: p.name, tier: tier?.def.id ?? 'base', drop, total: grandTotal(est.total, workSum), at: Date.now() };
    start({
      title: 'Согласовать смету',
      what: 'Смета «' + (p.name || 'Без названия') + '»' + (tier ? ', вариант «' + tier.def.title + '»' : '') + (drop.length ? ', без ' + drop.length + ' ' + plural(drop.length, ['позиции', 'позиций', 'позиций']) : ''),
      total: reply.total,
      reply: packApproval(reply),
      text: url => approveText(data, est.total, workSum, url, tier?.def, drop.length),
      done: 'Текст согласования скопирован. Отправьте его мастеру'
    });
  };
  const agree = (o: CabOrder) => start({
    title: 'Согласовать изменения № ' + o.n,
    what: 'Изменения № ' + o.n + ' к смете «' + (p.name || 'Без названия') + '»',
    total: o.total,
    reply: packOrderReply(orderReplyOf(data, o)),
    text: url => orderText(data, o, url),
    done: 'Текст согласования изменений № ' + o.n + ' скопирован. Отправьте его мастеру'
  });
  const [tab, setTab] = useState('est');
  const waiting = cab ? cab.orders.filter(o => !o.ok && !live?.orders.has(o.n)) : [];
  const solid = flatLevels(p.plan).length > 0;
  const items = cab ? [
    { id: 'est', label: 'Смета' },
    ...(solid ? [{ id: 'flat', label: '3D' }] : []),
    { id: 'steps', label: 'Этапы' },
    ...(cab.orders.length ? [{ id: 'chg', label: 'Изменения', n: cab.orders.length }] : []),
    { id: 'pay', label: 'Оплата' }
  ] : [];
  const head = (
    <>
      {(data.company || data.contacts) && (
        <p className="ev-brand">
          {data.company && <b>{data.company}</b>}
          {data.contacts && <span>{data.contacts}</span>}
        </p>
      )}
      {cab && <p className="cab-of">Кабинет заказчика</p>}
      <h1>{cab ? p.name || 'Без названия' : 'Смета: ' + (p.name || 'Без названия')}</h1>
      <p className="pp-sub">
        {p.address ? p.address + '. ' : ''}{groups} {plural(groups, ['группа', 'группы', 'групп'])}, {shieldCount(a) > 1 ? shieldCount(a) + ' ' + plural(shieldCount(a), ['щиток', 'щитка', 'щитков']) : 'щиток'} на {a.size} {plural(a.size, ['модуль', 'модуля', 'модулей'])}.{data.at ? (cab ? ' Данные на ' : ' Цены на ') + dfmt(data.at) + '.' : ''}
      </p>
    </>
  );
  const handedNote = handed && (
    <div className="cab-wait" role="status"><span><b>Сообщение для мастера готово.</b> Мастер узнает о согласовании, когда получит его. Если вы ещё не отправили сообщение, нажмите кнопку согласования ещё раз.</span></div>
  );
  const estimateBody = (
    <>
        {deal && <p className="cab-done"><b>Смета согласована {dfmt(deal.at)}</b>{deal.drop.length ? ', без ' + deal.drop.length + ' ' + plural(deal.drop.length, ['позиции', 'позиций', 'позиций']) : ''}</p>}
        {!deal && !!live?.estimate && <p className="cab-done" role="status"><b>Вы согласовали смету {dfmt(live.estimate)}.</b> Мастер увидит это в Ampli и обновит данные по этой ссылке.</p>}
        {tier && (
          <>
            <h2>Выберите вариант</h2>
            <TierCards list={tiers} cur={tier.def.id} onPick={setPick} name="tier-client" />
          </>
        )}
        <Totals materials={est.total} works={workSum} total={grandTotal(est.total, workSum)} />
        {opt.size > 0 && !deal && <p className="pp-note">Позиции с флажком «В смете» можно убрать, итог пересчитается.{drop.length ? ' Убрано: ' + drop.length + '.' : ''}</p>}
        <div className="owner-act ev-act">
          {!deal && !live?.estimate && <Button variant="primary" disabled={live?.busy} onClick={approve}>{live ? 'Согласовать смету' : 'Отправить согласование мастеру'}</Button>}
          <Button onClick={() => window.print()}><IconPrint />Печать</Button>
        </div>
        {!live && !deal && !handed && <p className="pp-note">{BY_HAND}</p>}
        {fallback !== null && (!cab || tab === 'est') && <textarea className="ev-fallback" ref={ta} readOnly value={fallback} aria-label="Текст согласования" />}
        {works.length + extras.length > 0 && (
          <>
            <h2>Работы</h2>
            <DataTable label="Работы" head={<><th>Работа</th><th className="num">Количество</th><th className="num">Цена, BYN</th><th className="num">Сумма, BYN</th></>}>
              {works.map(r => {
                const k = workOpt(r.def.key);
                const out = off.has(k);
                return (
                  <tr key={r.def.key} className={out ? 'ev-off' : undefined}>
                    <td className="c-t">{r.def.name}{opt.has(k) && !deal && <OptCheck name={r.def.name} on={!out} onToggle={() => flip(k)} />}</td>
                    <td className="num c-m">{unitQty(r.qty, r.def.unit)}</td>
                    <td className={'num c-m' + (r.rate === null ? ' dt-nil' : '')} data-k="Цена">{r.rate === null ? 'нет цены' : fmt(r.rate, 2)}</td>
                    <td className={'num c-v' + (r.sum === null ? ' dt-nil' : '')}>{r.sum === null ? '—' : fmt(r.sum, 2)}</td>
                  </tr>
                );
              })}
              {extras.map(e => (
                <tr key={e.id}>
                  <td className="c-t">{e.name}<small className="dt-note">дополнительная работа</small></td>
                  <td className="num c-m">{unitQty(e.qty, e.unit)}</td>
                  <td className={'num c-m' + (e.price === null ? ' dt-nil' : '')} data-k="Цена">{e.price === null ? 'нет цены' : fmt(e.price, 2)}</td>
                  <td className={'num c-v' + (e.price === null ? ' dt-nil' : '')}>{e.price === null ? '—' : fmt(extraSum(e), 2)}</td>
                </tr>
              ))}
            </DataTable>
            {noRate > 0 && <p className="pp-note">Для {noRate} {plural(noRate, ['работы', 'работ', 'работ'])} не задана цена, они не входят в итог.</p>}
          </>
        )}
        <h2>Материалы</h2>
        <DataTable label="Материалы" head={<><th>Позиция</th><th className="num">Количество</th><th className="num">Цена, BYN</th><th className="num">Сумма, BYN</th></>}>
          {est.rows.map(({ item, price, sum, off: out }, i) => (
            <tr key={i} className={out ? 'ev-off' : undefined}>
              <td className="c-t">{item.name}{opt.has(item.name) && !deal && <OptCheck name={item.name} on={!out} onToggle={() => flip(item.name)} />}</td>
              <td className="num c-m">{item.qty}</td>
              <td className={'num c-m' + (price === null ? ' dt-nil' : '')} data-k="Цена">{price === null ? 'нет цены' : fmt(price, 2)}</td>
              <td className={'num c-v' + (sum === null ? ' dt-nil' : '')}>{sum === null ? '—' : fmt(sum, 2)}</td>
            </tr>
          ))}
        </DataTable>
        {est.missing > 0 && <p className="pp-note">Для {est.missing} поз. не задана цена или количество, они не входят в итог.</p>}
        <p className="pp-note">Смета составлена в Ampli по расчёту щитка. Количество кабеля дано с запасом 10 %, точный расход уточняется по месту.</p>
    </>
  );
  return (
    <main className="owner est-view">
      <div>
        {head}
        {cab ? (
          <>
            {handedNote}
            {waiting.length > 0 && tab !== 'chg' && <CabWaiting list={waiting} onOpen={() => setTab('chg')} />}
            <div className="cab-tabs"><Tabs scope="cab" items={items} cur={tab} onChange={setTab} label="Разделы кабинета" /></div>
            <TabPanel scope="cab" id="est" cur={tab}>{estimateBody}</TabPanel>
            {solid && <TabPanel scope="cab" id="flat" cur={tab} lazy><Suspense fallback={null}><CabFlat p={p} a={base} /></Suspense></TabPanel>}
            <TabPanel scope="cab" id="steps" cur={tab} lazy><CabSteps cab={cab} acts={p.acts} live={!!live} /></TabPanel>
            {cab.orders.length > 0 && <TabPanel scope="cab" id="chg" cur={tab} lazy><CabChanges data={data} live={live} onAgree={agree} /></TabPanel>}
            <TabPanel scope="cab" id="pay" cur={tab} lazy><CabPay cab={cab} total={grandTotal(est.total, workSum)} company={data.company} contacts={data.contacts} /></TabPanel>
            {fallback !== null && tab !== 'est' && <textarea className="ev-fallback" ref={ta} readOnly value={fallback} aria-label="Текст для мастера" />}
          </>
        ) : <>{handedNote}{estimateBody}</>}
        <div className="owner-act">
          <Button variant="ghost" onClick={onClose}>Открыть Ampli</Button>
        </div>
      </div>
      {signing && <SignSheet s={signing} live={!!live} onSign={code => deliver(signing, code)} onClose={() => setSigning(null)} />}
      <Toaster />
    </main>
  );
}
