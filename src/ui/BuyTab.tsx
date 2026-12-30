import { useId, useState } from 'react';
import { fmt } from '../core/format';
import type { PlanId } from '../core/bestprice';
import { shopLists } from '../core/bestprice';
import { cityOf } from '../core/market';
import type { SpecItem } from '../core/types';
import type { Found, Shop } from '../core/shop';
import { BRANDS, OWN_SHOPS_MAX, SHOPS, byGroup, lookUp, packsOf, searchUrl, shopQuery, shopSite } from '../core/shop';
import { useLib } from '../store/LibContext';
import type { Buy, BuyRow } from './useBuyRows';
import { Tip } from './common';
import { Empty } from './fields';
import { IconOut, IconSearch, IconTrash } from './Icons';
import { Button, IconButton } from './kit';
import { keep, kept } from './keep';
import { toast, toastBack, toastBad, toastOk } from './toast';

const BYN = ' BYN';
const SHOP_KEY = 'ampli-shop';
const ALL = 'all';
const SHOWN = 12;

const plain = (t: string): string => t.toLowerCase().replace(/ё/g, 'е').replace(/[xх×]/g, '×').replace(/,/g, '.');

const per = (unit: string): string => (unit === 'м' ? 'за м' : 'за шт');

const packText = (o: Found, item: SpecItem): string => {
  if (o.pack <= 1) return '';
  const n = packsOf(item, o);
  return (n > 1 ? n + ' уп. по ' : 'упаковка ') + o.pack + ' ' + item.unit + (n > 1 ? ', каждая ' : ' за ') + fmt(o.whole, 2) + BYN;
};

const DOUBT: Record<NonNullable<Found['doubt']>, string> = {
  price: 'цена необычная, проверьте на сайте',
  name: 'сверьте характеристики: в названии указаны не все',
  coil: 'короткие куски, на длинную линию не хватит'
};

const PLAN_NAME: Record<PlanId, string> = { best: 'Самые низкие цены', two: 'В двух магазинах', one: 'В одном магазине' };

const shopsText = (shops: string[]): string => (shops.length > 2 ? 'магазинов: ' + shops.length : shops.join(' и '));

function Plans({ buy }: { buy: Buy }) {
  if (buy.plans.length < 2) return null;
  const most = buy.plans[0].n;
  return (
    <div className="shop-plans" role="group" aria-label="Как покупать">
      {buy.plans.map(x => (
        <button key={x.id} type="button" className="shop-plan" aria-pressed={x.id === buy.plan} onClick={() => buy.setPlan(x.id)}>
          <span className="shop-plan-n">{PLAN_NAME[x.id]}</span>
          <b>{fmt(x.total, 2)}{BYN}</b>
          <small>{shopsText(x.shops)}</small>
          <small>{['цен ' + x.n + ' из ' + buy.rows.length + (x.n < most ? ', на ' + (most - x.n) + ' меньше' : ''), x.over >= 0.01 ? 'дороже на ' + fmt(x.over, 2) + BYN + (x.n < most ? ' за те же позиции' : '') : ''].filter(Boolean).join(', ')}</small>
        </button>
      ))}
    </div>
  );
}

function Refine({ row, buy, query, own, city, onQuery }: { row: BuyRow; buy: Buy; query: string; own: Shop[]; city: string; onQuery: (v: string) => void }) {
  const id = useId();
  const { item } = row;
  const q = query.trim() || item.name;
  const hits = buy.priced ? lookUp(item, q, buy.index) : [];
  return (
    <div className="shop-ref">
      <div className="f">
        <label className="lbl" htmlFor={id}>Что искать</label>
        <input id={id} type="text" maxLength={120} autoComplete="off" value={query} onChange={e => onQuery(e.target.value)} />
      </div>
      <div className="chips" role="group" aria-label={'Искать «' + item.name + '» в другом магазине'}>
        {[...SHOPS.filter(x => !x.city || x.city === city), ...own].map(x => (
          <a key={x.id} className="chip" href={searchUrl(q, x, city, item.name)} target="_blank" rel="noopener noreferrer">{x.name}</a>
        ))}
        <a className="chip" href={searchUrl(q, undefined, city)} target="_blank" rel="noopener noreferrer">Все магазины</a>
      </div>
      {buy.priced && (hits.length > 0 ? (
        <ul className="shop-hits" aria-label={'Найдено в ценах для «' + item.name + '»'}>
          {hits.map((o, i) => {
            const on = row.chosen?.name === o.name && row.chosen.src === o.src;
            return (
              <li key={i}>
                <span className="shop-hit"><span>{o.name}</span><small className="muted">{[o.src, packText(o, item)].filter(Boolean).join(' · ')}</small></span>
                <span className="shop-price">{fmt(o.price, 2)}</span>
                <Button size="sm" variant={on ? 'quiet' : 'tonal'} aria-pressed={on} aria-label={(on ? 'Выбрано: ' : 'Выбрать: ') + o.name} onClick={() => buy.choose(item.name, o)}>{on ? 'Выбрано' : 'Выбрать'}</Button>
              </li>
            );
          })}
        </ul>
      ) : <p className="muted shop-none">Похожих позиций с ценой нет. Сократите запрос, например до номинала или сечения.</p>)}
    </div>
  );
}

function Row({ row, buy, shop, own, city }: { row: BuyRow; buy: Buy; shop: Shop | undefined; own: Shop[]; city: string }) {
  const { item, found, chosen, off } = row;
  const id = useId();
  const [open, setOpen] = useState(false);
  const [edited, setEdited] = useState<string | null>(null);
  const query = edited ?? shopQuery(item, buy.brand);
  const shown = found.slice(0, SHOWN);
  const at = chosen ? found.indexOf(chosen) : -1;
  if (at >= SHOWN) shown.push(found[at]);
  return (
    <li className="shop-i">
      <div className="shop-h">
        <span className="shop-n"><b>{item.name}</b><span className="muted">{item.qty}</span></span>
        <span className="shop-act">
          <IconButton aria-expanded={open} aria-controls={id} label={'Уточнить поиск «' + item.name + '»'} tip="Уточнить" onClick={() => setOpen(!open)}><IconSearch /></IconButton>
          <a className="btn sm shop-go" href={searchUrl(query.trim() || item.name, shop, city, item.name)} target="_blank" rel="noopener noreferrer" aria-label={'Найти «' + item.name + '» ' + (shop ? 'на ' + shop.name : 'во всех магазинах' + (city ? ', ' + city : ''))}>Найти<IconOut /></a>
        </span>
      </div>
      {buy.priced && (
        <div className="shop-offer">
          {chosen && (
            <>
              <span className="shop-price">{fmt(chosen.price, 2)}{BYN}</span>
              <span className="muted">{[per(item.unit), chosen.src, packText(chosen, item)].filter(Boolean).join(' · ')}</span>
              {chosen.url && <a className="shop-open" href={chosen.url} target="_blank" rel="noopener noreferrer" aria-label={'Открыть «' + chosen.name + '» на ' + chosen.src}>Открыть<IconOut /></a>}
              {chosen.doubt && <span className="shop-doubt">{DOUBT[chosen.doubt]}</span>}
            </>
          )}
          {found.length > 0 ? (
            <select aria-label={'Вариант для ' + item.name} value={off || at < 0 ? 'none' : String(at)} onChange={e => buy.choose(item.name, e.target.value === 'none' ? null : found[Number(e.target.value)])}>
              {shown.map(o => {
                const i = found.indexOf(o);
                return <option key={i} value={i}>{fmt(o.price, 2)} · {o.src} · {o.name.slice(0, 60)}{o.doubt === 'price' ? ' · проверьте цену' : ''}</option>;
              })}
              <option value="none">Без цены</option>
            </select>
          ) : <span className="muted">Цены не нашлось</span>}
        </div>
      )}
      <div id={id} hidden={!open}>
        {open && <Refine row={row} buy={buy} query={query} own={own} city={city} onQuery={setEdited} />}
      </div>
    </li>
  );
}

export function BuyTab({ buy, address }: { buy: Buy; address: string }) {
  const { lib, dispatch } = useLib();
  const [shopId, setShopId] = useState(() => kept(SHOP_KEY) || ALL);
  const [site, setSite] = useState('');
  const [adding, setAdding] = useState(false);
  const [seek, setSeek] = useState('');
  const [want, setPart] = useState('');
  const [only, setLeft] = useState(false);
  const own = lib.shops.filter(x => !SHOPS.some(y => y.site === x.site));
  const shop = [...SHOPS, ...own].find(x => x.id === shopId);
  const city = cityOf(address);
  const missing = buy.rows.filter(r => !r.chosen);
  const groups = byGroup(buy.rows);
  const part = groups.some(g => g.group === want) ? want : '';
  const left = only && buy.priced && missing.length > 0;
  const words = plain(seek).split(/\s+/).filter(Boolean);
  const shown = byGroup(buy.rows.filter(r => (!left || !r.chosen) && words.every(w => plain(r.item.name).includes(w)))).filter(g => !part || g.group === part);
  const pickShop = (v: string) => {
    setShopId(v);
    keep(SHOP_KEY, v);
  };
  const copyLists = async () => {
    const text = shopLists(buy.rows);
    try {
      await navigator.clipboard.writeText(text);
      toastOk('Скопировано: что и где купить, со ссылками');
    } catch (e) {
      void e;
      toast(text);
    }
  };
  const addShop = () => {
    const s = shopSite(site);
    if (!s) {
      toastBad('Впишите адрес сайта магазина, например elektrika.by');
      return;
    }
    if (SHOPS.some(x => x.site === s) || own.some(x => x.site === s)) {
      pickShop(SHOPS.find(x => x.site === s)?.id ?? 'own:' + s);
      setSite('');
      return;
    }
    if (own.length >= OWN_SHOPS_MAX) {
      toastBad('Своих магазинов может быть до ' + OWN_SHOPS_MAX + '. Удалите ненужный');
      return;
    }
    dispatch({ t: 'shopAdd', site: s });
    pickShop('own:' + s);
    setSite('');
    toastOk('Магазин добавлен: ' + s);
  };

  return (
    <>
      <div className="shop-set">
        <div className="search"><IconSearch /><input type="search" aria-label="Найти позицию" placeholder="Название или сечение" value={seek} onChange={e => setSeek(e.target.value)} /></div>
        {groups.length > 1 && (
          <select className="shop-part" aria-label="Раздел списка" value={part} onChange={e => setPart(e.target.value)}>
            <option value="">Все разделы, {buy.rows.length}</option>
            {groups.map(g => <option key={g.group} value={g.group}>{g.group + ', ' + g.rows.length}</option>)}
          </select>
        )}
        <label className="shop-where">
          <span>Магазин</span>
          <select value={shop ? shopId : ALL} onChange={e => pickShop(e.target.value)}>
            <optgroup label="По всей Беларуси">
              {SHOPS.filter(x => !x.city).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
            <optgroup label="В своём городе">
              {SHOPS.filter(x => x.city).map(x => <option key={x.id} value={x.id}>{x.name + ' · ' + x.city}</option>)}
            </optgroup>
            {own.length > 0 && (
              <optgroup label="Мои магазины">
                {own.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
              </optgroup>
            )}
            <option value={ALL}>{'все' + (city ? ' · ' + city : '')}</option>
          </select>
        </label>
        <div className="shop-brand">
          <label className="shop-where">
            <span>Производитель</span>
            <select value={buy.brand} onChange={e => buy.setBrand(e.target.value)}>
              <option value="">любой</option>
              {BRANDS.map(x => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <Tip label="Как работает производитель">Добавляется к запросу для аппаратов и корпуса щитка, а среди найденных цен его позиции идут первыми. Если у группы задан свой производитель, ищется он.</Tip>
        </div>
      <div className="shop-tools">
        <Button size="sm" aria-expanded={adding} aria-controls="shop-own" onClick={() => setAdding(v => !v)}>Свой магазин{own.length ? ': ' + own.length : ''}</Button>
        {buy.matched > 0 && <Button size="sm" onClick={() => void copyLists()}>Список по магазинам</Button>}
        {buy.priced && missing.length > 0 && <button type="button" className="chip" aria-pressed={left} onClick={() => setLeft(v => !v)}>{'Без цены ' + missing.length}</button>}
      </div>
      </div>
      {adding && <section className="shop-own" id="shop-own" aria-label="Свой магазин">
        <div className="shop-own-add">
          <input type="text" inputMode="url" autoComplete="off" aria-label="Адрес сайта магазина" placeholder="elektrika.by" value={site} onChange={e => setSite(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addShop(); } }} />
          <Button variant="tonal" size="sm" onClick={addShop}>Добавить</Button>
          <Tip>Любой магазин Беларуси со своим сайтом: «Найти» будет искать позицию только на нём. Список хранится на этом устройстве.</Tip>
        </div>
        {own.length > 0 && (
          <ul className="pl-list">
            {own.map(x => (
              <li key={x.id}>
                <span><b>{x.name}</b></span>
                <IconButton label={'Удалить магазин ' + x.name} tip="Удалить" onClick={() => { dispatch({ t: 'shopDel', id: x.id }); if (shopId === x.id) pickShop(ALL); toastBack('Магазин удалён: ' + x.name, () => dispatch({ t: 'shopAdd', site: x.site })); }}><IconTrash /></IconButton>
              </li>
            ))}
          </ul>
        )}
      </section>}
      <Plans buy={buy} />
      {shown.length === 0 && <Empty action={<Button onClick={() => { setSeek(''); setPart(''); setLeft(false); }}>Показать все</Button>}>Таких позиций в списке нет.</Empty>}
      {shown.map(({ group, rows }) => (
        <section className="shop-g" key={group} aria-label={group}>
          <h4>{group} <span className="sec-n">{rows.length}</span></h4>
          <ul className="shop-list">
            {rows.map((r, i) => <Row key={i + r.item.name} row={r} buy={buy} shop={shop} own={own} city={city} />)}
          </ul>
        </section>
      ))}
    </>
  );
}
