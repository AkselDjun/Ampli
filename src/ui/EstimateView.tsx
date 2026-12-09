import { useEffect, useMemo, useRef, useState } from 'react';
import type { EstimateShare } from '../core/links';
import { approvalUrl } from '../core/links';
import { toggleName, workOpt } from '../core/deal';
import { calcAll } from '../core/calc';
import { buildSpec, estimate } from '../core/spec';
import { grandTotal, laborEstimate, unitQty } from '../core/labor';
import { dfmt, fmt, plural } from '../core/format';
import { Toaster } from './common';
import { Totals } from './Labor';
import { toast, toastOk } from './toast';
import { Button, DataTable } from './kit';
import { markPrices, tierEstimates } from '../core/tiers';
import type { TierDef, TierId } from '../core/tiers';
import { TierCards } from './Tiers';
import '../styles/client.css';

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

export function EstimateView({ data, onClose }: { data: EstimateShare; onClose: () => void }) {
  const p = data.p;
  const [drop, setDrop] = useState<string[]>([]);
  const off = useMemo(() => new Set(drop), [drop]);
  const tiers = useMemo(() => (data.tiers ? tierEstimates(p, data.prices, data.labor, data.tiers, off) : []), [p, data.prices, data.labor, data.tiers, off]);
  const [pick, setPick] = useState<TierId>(() => (tiers.some(t => t.def.id === 'safe') ? 'safe' : 'base'));
  const tier = tiers.length > 1 ? tiers.find(t => t.def.id === pick) ?? tiers[0] : null;
  const base = useMemo(() => calcAll(p.lines, p.cfg, p), [p]);
  const a = tier ? tier.calc : base;
  const mk = tier ? tier.markup : 0;
  const prices = useMemo(() => markPrices(data.prices, mk), [data.prices, mk]);
  const opt = useMemo(() => new Set(p.opt ?? []), [p.opt]);
  const flip = (n: string) => setDrop(d => toggleName(d, n, !d.includes(n)));
  const est = useMemo(() => estimate(buildSpec(a), prices, off), [a, prices, off]);
  const full = useMemo(() => laborEstimate(a, p.work, data.labor), [a, p.work, data.labor]);
  const le = useMemo(() => laborEstimate(a, p.work, data.labor, off), [a, p.work, data.labor, off]);
  const works = full.rows.filter(r => r.qty > 0 && r.price !== null);
  const groups = a.rows.filter(x => !x.r.empty && x.r.In).length;
  const [fallback, setFallback] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (fallback !== null && ta.current) {
      ta.current.focus();
      ta.current.select();
    }
  }, [fallback]);
  const approve = async () => {
    const link = data.ref ? approvalUrl({ ref: data.ref, name: p.name, tier: tier?.def.id ?? 'base', drop, total: grandTotal(est.total, le.total), at: Date.now() }, window.location.href) : window.location.href;
    const text = approveText(data, est.total, le.total, link, tier?.def, drop.length);
    const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ text });
        return;
      } catch (e) {
        void e;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setFallback(null);
      toastOk('Текст согласования скопирован. Отправьте его мастеру');
    } catch (e) {
      void e;
      setFallback(text);
      toast('Текст выделен, скопируйте его и отправьте мастеру');
    }
  };
  return (
    <main className="owner est-view">
      <div>
        {(data.company || data.contacts) && (
          <p className="ev-brand">
            {data.company && <b>{data.company}</b>}
            {data.contacts && <span>{data.contacts}</span>}
          </p>
        )}
        <h1>Смета: {p.name || 'Без названия'}</h1>
        <p className="pp-sub">
          {p.address ? p.address + '. ' : ''}{groups} {plural(groups, ['группа', 'группы', 'групп'])}, щиток на {a.size} модулей.{data.at ? ' Цены на ' + dfmt(data.at) + '.' : ''}
        </p>
        {tier && (
          <>
            <h2>Выберите вариант</h2>
            <TierCards list={tiers} cur={tier.def.id} onPick={setPick} name="tier-client" />
          </>
        )}
        <Totals materials={est.total} works={le.total} total={grandTotal(est.total, le.total)} />
        {opt.size > 0 && <p className="pp-note">Позиции с флажком «В смете» можно убрать, итог пересчитается.{drop.length ? ' Убрано: ' + drop.length + '.' : ''}</p>}
        <div className="owner-act ev-act">
          <Button variant="primary" onClick={approve}>Отправить согласование мастеру</Button>
          <Button variant="ghost" onClick={() => window.print()}>Сохранить в PDF</Button>
        </div>
        {fallback !== null && <textarea className="ev-fallback" ref={ta} readOnly value={fallback} aria-label="Текст согласования" />}
        {works.length > 0 && (
          <>
            <h2>Работы</h2>
            <DataTable label="Работы" head={<><th>Работа</th><th className="num">Количество</th><th className="num">Цена, BYN</th><th className="num">Сумма, BYN</th></>}>
              {works.map(r => {
                const k = workOpt(r.def.key);
                const out = off.has(k);
                return (
                  <tr key={r.def.key} className={out ? 'ev-off' : undefined}>
                    <td className="c-t">{r.def.name}{opt.has(k) && <OptCheck name={r.def.name} on={!out} onToggle={() => flip(k)} />}</td>
                    <td className="num c-m">{unitQty(r.qty, r.def.unit)}</td>
                    <td className="num c-m" data-k="Цена">{fmt(r.price as number, 2)}</td>
                    <td className="num c-v">{fmt(r.sum as number, 2)}</td>
                  </tr>
                );
              })}
            </DataTable>
          </>
        )}
        <h2>Материалы</h2>
        <DataTable label="Материалы" head={<><th>Позиция</th><th className="num">Количество</th><th className="num">Цена, BYN</th><th className="num">Сумма, BYN</th></>}>
          {est.rows.map(({ item, price, sum, off: out }, i) => (
            <tr key={i} className={out ? 'ev-off' : undefined}>
              <td className="c-t">{item.name}{opt.has(item.name) && <OptCheck name={item.name} on={!out} onToggle={() => flip(item.name)} />}</td>
              <td className="num c-m">{item.qty}</td>
              <td className={'num c-m' + (price === null ? ' dt-nil' : '')} data-k="Цена">{price === null ? 'нет цены' : fmt(price, 2)}</td>
              <td className={'num c-v' + (sum === null ? ' dt-nil' : '')}>{sum === null ? '—' : fmt(sum, 2)}</td>
            </tr>
          ))}
        </DataTable>
        {est.missing > 0 && <p className="pp-note">Для {est.missing} поз. не задана цена или количество, они не входят в итог.</p>}
        <p className="pp-note">Смета составлена в Ampli по расчёту щитка. Количество кабеля дано с запасом 10 %, точный расход уточняется по месту.</p>
        <div className="owner-act">
          <Button variant="ghost" onClick={onClose}>Открыть Ampli</Button>
        </div>
      </div>
      <Toaster />
    </main>
  );
}
