import { Suspense, useMemo, useRef, useState } from 'react';
import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { fmt } from '../core/format';
import { buildSpec } from '../core/spec';
import { OWN_SHOPS_MAX, SHOPS, bestOffers, orderText, searchUrl, shopQuery, shopSite } from '../core/shop';
import { cityOf } from '../core/market';
import type { Offer } from '../core/shop';
import { MAX_FILE, PriceTooBig, parsePriceFile } from '../core/pricelist';
import { MAX_LISTS, addList, loadLists, saveLists } from '../store/pricelists';
import type { PriceList } from '../store/pricelists';
import { useLib } from '../store/LibContext';
import { Sheet, TabPanel, Tabs, Tip } from './common';
import { toast, toastBad, toastOk, toastUndo } from './toast';
import { Button } from './kit';
import { AskTab } from './parts';
import { NeedNet } from './NeedNet';
import { CoilCuts } from './CoilCuts';
import { IconOut } from './Icons';
import '../styles/shop.css';

const BYN = ' BYN';
const SHOP_KEY = 'ampli-shop';
const ALL = 'all';

const readShop = (): string => {
  try {
    return localStorage.getItem(SHOP_KEY) || ALL;
  } catch (e) {
    void e;
    return ALL;
  }
};

const saveShop = (v: string): void => {
  try {
    localStorage.setItem(SHOP_KEY, v);
  } catch (e) {
    void e;
  }
};

export function ShopSheet({ open, onClose, p, a, dispatch: change, tab, onTab }: { open: boolean; onClose: () => void; p: Project; a: Calc; dispatch: (x: Action) => void; tab: string; onTab: (id: string) => void }) {
  const { lib, dispatch } = useLib();
  const [lists, setLists] = useState<PriceList[]>(loadLists);
  const [pick, setPick] = useState<Record<string, number>>({});
  const [shopId, setShopId] = useState(readShop);
  const own = lib.shops.filter(x => !SHOPS.some(y => y.site === x.site));
  const shop = [...SHOPS, ...own].find(x => x.id === shopId);
  const city = cityOf(p.address);
  const [site, setSite] = useState('');
  const pickShop = (v: string) => {
    setShopId(v);
    saveShop(v);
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
  const file = useRef<HTMLInputElement>(null);
  const items = useMemo(() => buildSpec(a), [a]);
  const offers = useMemo(() => lists.flatMap(l => l.offers), [lists]);
  const rows = items.map(item => {
    const found = offers.length ? bestOffers(item, offers) : [];
    const chosen: Offer | null = found.length ? found[Math.min(pick[item.name] ?? 0, found.length - 1)] : null;
    return { item, found, chosen };
  });
  const total = rows.reduce((s, r) => s + (r.chosen && r.item.n !== null ? r.chosen.price * r.item.n : 0), 0);
  const matched = rows.filter(r => r.chosen).length;
  const note = (t: string, bad = false) => (bad ? toastBad(t) : toastOk(t));
  const order = orderText(items);
  const copyOrder = async () => {
    try {
      await navigator.clipboard.writeText(order);
      toastOk('Заявка скопирована: ' + items.filter(x => x.n === null || x.n > 0).length + ' поз. Отправьте её менеджеру магазина');
    } catch (e) {
      void e;
      toast(order);
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_FILE) {
      note('Файл прайса больше 5 МБ. Сохраните в нём только нужный лист и загрузите снова.', true);
      return;
    }
    let buf: ArrayBuffer;
    try {
      buf = await f.arrayBuffer();
    } catch (e) {
      void e;
      note('Не удалось прочитать файл', true);
      return;
    }
    let parsed: ReturnType<typeof parsePriceFile>;
    try {
      parsed = parsePriceFile(f.name, buf);
    } catch (e) {
      if (!(e instanceof PriceTooBig)) throw e;
      note('Таблица прайса слишком большая: больше 256 колонок или 500 000 ячеек. Оставьте в файле только наименование и цену.', true);
      return;
    }
    if (!parsed) {
      note('В файле нет колонок «Наименование» и «Цена». Нужен CSV или Excel (.xlsx).', true);
      return;
    }
    const next = addList(lists, f.name.replace(/\.[^.]+$/, '').slice(0, 60), parsed.offers);
    if (!saveLists(next)) {
      note('Прайс не поместился в память браузера. Удалите старый прайс и загрузите снова.', true);
      return;
    }
    setLists(next);
    setPick({});
    onTab('buy');
    note('Загружено позиций: ' + parsed.offers.length + (parsed.skipped ? ', пропущено строк: ' + parsed.skipped : ''));
  };

  const removeList = (id: string) => {
    const gone = lists.find(l => l.id === id);
    const next = lists.filter(l => l.id !== id);
    if (!saveLists(next)) {
      note('Не удалось удалить прайс: изменения не сохранились', true);
      return;
    }
    setLists(next);
    setPick({});
    if (gone) toastOk('Прайс удалён: ' + gone.name);
  };

  const takePrices = (prices: Record<string, number>, none: string) => {
    const prev = Object.keys(prices).map((name): [string, string] => [name, name in lib.prices ? String(lib.prices[name]) : '']);
    if (!prev.length) {
      note(none, true);
      return;
    }
    prev.forEach(([name]) => dispatch({ t: 'price', name, value: String(prices[name]) }));
    const changed = prev.filter(([name, v]) => v !== '' && v !== String(prices[name])).length;
    toastUndo('Цены подставлены в смету: ' + prev.length + ' поз.' + (changed ? ', из них заменено ваших цен: ' + changed : ''), () => prev.forEach(([name, value]) => dispatch({ t: 'price', name, value })));
  };
  const apply = () => takePrices(Object.fromEntries(rows.flatMap(x => (x.chosen ? [[x.item.name, x.chosen.price] as const] : []))), 'В прайсах нет цен для позиций сметы');

  return (
    <Sheet open={open} onClose={onClose} title="Где купить" footer={tab === 'buy' && offers.length > 0 ? (
      <>
        <span className="foot-st">Найдено цен: <b>{matched}</b> из {rows.length}. Итого: <b>{fmt(total, 2)}{BYN}</b></span>
        <Button variant="primary" onClick={apply} disabled={!matched}>Подставить в смету</Button>
      </>
    ) : undefined} bar={<Tabs scope="shop" label="Разделы закупки" cur={tab} onChange={onTab} items={[{ id: 'buy', label: 'Что купить' }, { id: 'ask', label: 'Заявки', n: p.asks?.length }, { id: 'cut', label: 'Раскрой' }, { id: 'lists', label: 'Прайсы', n: lists.length || undefined }]} />} tip="Список собран из спецификации. «Найти» ищет позицию в магазине, выбранном сверху. Цены берутся из ваших прайсов и ответов магазинов на заявки, приложение их не угадывает.">
      <TabPanel scope="shop" id="lists" cur={tab}>
      <h3 className="sec-t">Прайсы поставщиков</h3>
      <div className="data-row">
        <Button onClick={() => file.current?.click()}>Загрузить прайс</Button>
        <Tip>CSV или Excel (.xlsx) с колонками «Наименование» и «Цена»: за штуку, кабель за метр. До {MAX_LISTS} прайсов, из них выбирается самая низкая цена. Хранятся только на этом устройстве.</Tip>
        <input
          ref={file}
          className="pj-file"
          type="file"
          accept=".csv,.txt,.xlsx,text/csv"
          aria-label="Файл прайса"
          onChange={e => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {lists.length > 0 && (
        <ul className="pl-list">
          {lists.map(l => (
            <li key={l.id}>
              <span><b>{l.name}</b> <small>{l.offers.length} поз.</small></span>
              <Button variant="ghost" size="sm" aria-label={'Удалить прайс ' + l.name} onClick={() => removeList(l.id)}>Удалить</Button>
            </li>
          ))}
        </ul>
      )}
      </TabPanel>
      <TabPanel scope="shop" id="ask" cur={tab} lazy>
        <Suspense fallback={null}><AskTab p={p} spec={items} dispatch={change} onPrices={prices => takePrices(prices, 'В ответах нет цен для позиций сметы')} order={() => void copyOrder()} /></Suspense>
      </TabPanel>
      <TabPanel scope="shop" id="cut" cur={tab} lazy>
        <CoilCuts a={a} />
      </TabPanel>
      <TabPanel scope="shop" id="buy" cur={tab}>
      <div className="shop-top">
        <h3 className="sec-t">Что купить</h3>
        <span className="shop-order">
          <Button variant="tonal" size="sm" disabled={!order} onClick={copyOrder}>Текст заявки</Button>
          <Tip label="Что в заявке">Список позиций с количеством для менеджера магазина: без цен, адреса и данных заказчика. Вставьте его в Viber, Telegram или почту.</Tip>
        </span>
        <label className="shop-where">
          <span>Искать</span>
          <select value={shop ? shopId : ALL} onChange={e => pickShop(e.target.value)}>
            <optgroup label="По всей Беларуси">
              {SHOPS.filter(x => !x.city).map(x => <option key={x.id} value={x.id}>{'на ' + x.name}</option>)}
            </optgroup>
            <optgroup label="В своём городе">
              {SHOPS.filter(x => x.city).map(x => <option key={x.id} value={x.id}>{'на ' + x.name + ' · ' + x.city}</option>)}
            </optgroup>
            {own.length > 0 && (
              <optgroup label="Мои магазины">
                {own.map(x => <option key={x.id} value={x.id}>{'на ' + x.name}</option>)}
              </optgroup>
            )}
            <option value={ALL}>{'во всех магазинах' + (city ? ' · ' + city : '')}</option>
          </select>
        </label>
      </div>
      <details className="shop-own">
        <summary>Свой магазин{own.length ? ' · ' + own.length : ''}</summary>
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
                <Button variant="quiet" size="sm" aria-label={'Удалить магазин ' + x.name} onClick={() => { dispatch({ t: 'shopDel', id: x.id }); if (shopId === x.id) pickShop(ALL); }}>Удалить</Button>
              </li>
            ))}
          </ul>
        )}
      </details>
      <NeedNet>Сайты магазинов не откроются. Скопируйте текст заявки и отправьте его, когда появится связь.</NeedNet>
      <ul className="shop-list">
        {rows.map(({ item, found, chosen }, idx) => {
          const q = shopQuery(item);
          return (
            <li className="shop-i" key={idx + item.name}>
              <div className="shop-h">
                <span className="shop-n"><b>{item.name}</b><span className="muted">{item.qty}</span></span>
                <a className="btn sm shop-go" href={searchUrl(q, shop, city)} target="_blank" rel="noopener noreferrer" aria-label={'Найти «' + item.name + '» ' + (shop ? 'на ' + shop.name : 'во всех магазинах' + (city ? ', ' + city : ''))}>Найти<IconOut /></a>
              </div>
              {offers.length > 0 && (
                <div className="shop-offer">
                  {chosen ? (
                    <>
                      <span className="shop-price">{fmt(chosen.price, 2)}{BYN}</span>
                      <span className="muted">{item.unit === 'м' ? 'за м' : 'за шт'} · {chosen.src}</span>
                      {found.length > 1 ? (
                        <select aria-label={'Вариант для ' + item.name} value={Math.min(pick[item.name] ?? 0, found.length - 1)} onChange={e => setPick(p => ({ ...p, [item.name]: Number(e.target.value) }))}>
                          {found.slice(0, 12).map((o, i) => <option key={i} value={i}>{fmt(o.price, 2)} · {o.src} · {o.name.slice(0, 60)}</option>)}
                        </select>
                      ) : (
                        <small className="muted">{chosen.name}</small>
                      )}
                    </>
                  ) : (
                    <span className="muted">В загруженных прайсах не найдено</span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      </TabPanel>
    </Sheet>
  );
}
