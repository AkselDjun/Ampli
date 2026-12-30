import { useMemo, useState } from 'react';
import type { Project } from '../core/types';
import type { Action } from '../store/reducer';
import { TIERS, cfgChanges, tierEstimates, tierMarkup } from '../core/tiers';
import type { TierEstimate, TierId, TierItem } from '../core/tiers';
import { unitQty } from '../core/labor';
import { fmt } from '../core/format';
import { useLib } from '../store/LibContext';
import type { PriceBook } from '../core/refprices';
import { Button, Field } from './kit';
import { IconCompare } from './Icons';
import { Tip } from './common';
import { toastOk } from './toast';
import { dropSet } from '../core/deal';
import '../styles/tiers.css';

function TierList({ title, items, sign }: { title: string; items: TierItem[]; sign: '+' | '−' }) {
  return (
    <div className="tier-list">
      <span className="tier-lt">{title}</span>
      <ul>
        {items.map(x => (
          <li key={x.name}>
            <span>{x.name}{x.n !== 1 || x.unit !== 'шт' ? ' · ' + unitQty(x.n, x.unit) : ''}</span>
            <span className={'mono' + (x.sum === null ? ' tier-nil' : '')}>{x.sum === null ? 'нет цены' : sign + fmt(x.sum, 2)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TierCards({ list, cur, onPick, name, brief }: { list: TierEstimate[]; cur: TierId; onPick: (id: TierId) => void; name: string; brief?: boolean }) {
  const base = list[0];
  return (
    <div className="tiers" role="radiogroup" aria-label="Варианты сметы">
      {list.map(t => {
        const nil = !(t.total > 0);
        const more = t.added.length + t.removed.length + t.perks.length > 0;
        return (
          <div key={t.def.id} className={'tier' + (t.def.id === cur ? ' on' : '')}>
            <label className="tier-h">
              <input type="radio" name={name} value={t.def.id} checked={t.def.id === cur} onChange={() => onPick(t.def.id)} />
              <b>{t.def.title}</b>
              <span className="tier-sum mono">{nil ? '—' : <>{fmt(t.total, 2)}<small> BYN</small></>}</span>
            </label>
            {nil && <span className="tier-delta">Цены не заданы</span>}
            {t !== base && !nil && base.total > 0 && t.delta !== 0 && <span className="tier-delta"><b className="mono">{(t.delta < 0 ? '−' : '+') + fmt(Math.abs(t.delta), 2)} BYN</b> к базовому</span>}
            <small className="tier-about">{t.def.about}</small>
            {!brief && !nil && <span className="tier-split">материалы <b className="mono">{fmt(t.materials, 2)}</b> · работы <b className="mono">{fmt(t.works, 2)}</b></span>}
            {t.noPrice > 0 && !(brief && t.noPrice <= base.noPrice) && <span className="tier-warn">Без цены {t.noPrice} поз., в итог не вошли</span>}
            {more && (
              <details className="tier-more">
                <summary>Состав{t.added.length > 0 ? ': +' + t.added.length + ' поз.' : ''}{t.removed.length > 0 ? ', −' + t.removed.length + ' поз.' : ''}</summary>
                {t.added.length > 0 && <TierList title="Добавлено" items={t.added} sign="+" />}
                {t.removed.length > 0 && <TierList title="Заменено" items={t.removed} sign="−" />}
                {t.markup > 0 && <p className="tier-mk-note">Наценка на материалы {fmt(t.markup, 0)} %</p>}
                {t.perks.length > 0 && (
                  <ul className="tier-perks">
                    {t.perks.map(x => <li key={x}>{x}</li>)}
                  </ul>
                )}
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function TierSettings({ p, dispatch, book, onCompare }: { p: Project; dispatch: (a: Action) => void; book: PriceBook; onCompare: () => void }) {
  const { lib, dispatch: libDispatch } = useLib();
  const list = useMemo(() => tierEstimates(p, book.prices, book.labor, tierMarkup(lib.tiers.markup, p.deal), dropSet(p.deal)), [p, book.prices, book.labor, lib.tiers.markup]);
  const [pick, setPick] = useState<TierId>('base');
  const cur = list.find(t => t.def.id === pick) ?? list[0];
  const changes = cfgChanges(p.cfg, cur.cfg);
  const apply = () => {
    changes.forEach(ch => dispatch({ t: 'cfg', field: ch.field, value: ch.value }));
    toastOk('Вариант «' + cur.def.title + '» применён к проекту');
    setPick('base');
  };
  return (
    <section className="tier-set" aria-labelledby="tier-set-t">
      <div className="lbl-row">
        <h3 className="sec-t" id="tier-set-t">Три варианта для заказчика</h3>
        <Tip label="О вариантах">Заказчик по ссылке увидит варианты «Базовый», «Надёжный» и «Максимум» и сам выберет. Базовый это проект как есть. Остальные только добавляют защиту: реле напряжения, УЗИП, УЗДП на розетки. Наценка учитывает аппараты более дорогого бренда.</Tip>
      </div>
      {list.length < 2 && <p className="muted">В проекте уже включена вся дополнительная защита, поэтому вариант один. Задайте наценку, чтобы варианты отличались классом аппаратов.</p>}
      <TierCards list={list} cur={cur.def.id} onPick={setPick} name="tier-own" brief />
      <div className="tier-act">
        {changes.length > 0 && <Button variant="tonal" size="sm" onClick={apply}>Применить «{cur.def.title}» к проекту</Button>}
        <Button size="sm" variant="quiet" onClick={onCompare}><IconCompare />Сравнить состав щитка</Button>
      </div>
      <label className="tier-on">
        <input type="checkbox" checked={lib.tiers.on} onChange={e => libDispatch({ t: 'tiersOn', on: e.target.checked })} />
        <span>Показывать варианты в ссылке для заказчика</span>
      </label>
      {(lib.tiers.on || lib.tiers.markup.some(m => m > 0)) && (
        <fieldset className="tier-mk">
          <legend>Наценка на материалы, %</legend>
          {TIERS.map((d, i) => (
            <Field key={d.id} id={'tier-mk-' + d.id} label={d.title}>
              <input id={'tier-mk-' + d.id} aria-label={'Наценка «' + d.title + '», %'} type="text" inputMode="numeric" value={lib.tiers.markup[i] || ''} placeholder="0" onChange={e => libDispatch({ t: 'tierMarkup', i: i as 0 | 1 | 2, value: e.target.value })} />
            </Field>
          ))}
        </fieldset>
      )}
    </section>
  );
}
