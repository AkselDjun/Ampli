import { Suspense, useMemo, useRef, useState } from 'react';
import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import { allRows } from '../core/boards';
import { Empty } from './fields';
import { fmt } from '../core/format';
import { buildSpec } from '../core/spec';
import { dropSet } from '../core/deal';
import { orderText } from '../core/shop';
import { MAX_FILE, PriceTooBig, parsePriceFile } from '../core/pricelist';
import { MAX_LISTS, addList, loadLists, saveLists } from '../store/pricelists';
import type { PriceList } from '../store/pricelists';
import { useLib } from '../store/LibContext';
import { Sheet, TabPanel, Tabs, Tip } from './common';
import { BuyTab } from './BuyTab';
import { useBuyRows } from './useBuyRows';
import { toast, toastBack, toastBad, toastOk, toastUndo } from './toast';
import { IconTrash } from './Icons';
import { Button, IconButton } from './kit';
import { AskTab } from './parts';
import { NeedNet } from './NeedNet';
import { CoilCuts } from './CoilCuts';
import '../styles/shop.css';

const BYN = ' BYN';
export function ShopSheet({ open, onClose, p, a, dispatch: change, tab, onTab }: { open: boolean; onClose: () => void; p: Project; a: Calc; dispatch: (x: Action) => void; tab: string; onTab: (id: string) => void }) {
  const { lib, dispatch } = useLib();
  const [lists, setLists] = useState<PriceList[]>(loadLists);
  const file = useRef<HTMLInputElement>(null);
  const items = useMemo(() => {
    const skip = dropSet(p.deal);
    return buildSpec(a).filter(x => !skip.has(x.name));
  }, [a, p.deal]);
  const nothing = !allRows(a).some(x => x.r.In) && !p.weak?.pts.length && !p.floor?.length;
  const buy = useBuyRows(items, lists, open);
  const { rows, total, matched } = buy;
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
    if (gone) toastBack('Прайс удалён: ' + gone.name, () => setLists(now => {
      const back = now.some(l => l.id === id) ? now : [...now, gone];
      return saveLists(back) ? back : now;
    }));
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
  const apply = () => takePrices(Object.fromEntries(rows.flatMap(x => (x.chosen ? [[x.item.name, x.chosen.price] as const] : []))), 'Цен для позиций сметы не нашлось');

  return (
    <Sheet open={open} onClose={onClose} title="Где купить" footer={tab === 'buy' && !nothing ? (
      <>
        <span className="foot-st">{buy.priced ? <>Найдено цен: <b>{matched}</b> из {rows.length}. Итого: <b>{fmt(total, 2)}{BYN}</b></> : <>Позиций: <b>{rows.length}</b>. Цены появятся после загрузки прайса</>}</span>
        <Button variant={buy.priced ? 'tonal' : 'primary'} disabled={!order} onClick={() => void copyOrder()}>Скопировать заявку</Button>
        {buy.priced && <Button variant="primary" onClick={apply} disabled={!matched}>Подставить в смету</Button>}
      </>
    ) : undefined} bar={<Tabs scope="shop" label="Разделы закупки" cur={tab} onChange={onTab} items={[{ id: 'buy', label: 'Что купить' }, { id: 'ask', label: 'Заявки', n: p.asks?.length }, { id: 'cut', label: 'Раскрой' }, { id: 'lists', label: 'Прайсы', n: lists.length || undefined }]} />} tip="Список собран из спецификации. «Найти» ищет позицию в магазине, выбранном сверху, лупа меняет запрос и открывает другие магазины. «Скопировать заявку» копирует список с количеством для менеджера: без цен, адреса и данных заказчика. Цены магазинов обновляются раз в сутки, рядом учитываются ваши прайсы. Наличие, доставку и цену проверьте на сайте магазина.">
      <TabPanel scope="shop" id="lists" cur={tab}>
      {buy.shops.length > 0 && (
        <>
          <h3 className="sec-t">Цены магазинов</h3>
          <div className="chips shop-from" role="group" aria-label="Чьи цены учитывать">
            {buy.shops.map(s => (
              <button key={s.id} type="button" className="chip" aria-pressed={!buy.off.includes(s.id)} onClick={() => buy.toggleShop(s.id)}>{s.name + ' · ' + s.offers.length + ' · ' + s.at.slice(8) + '.' + s.at.slice(5, 7)}</button>
            ))}
          </div>
          <p className="muted shop-none">Число позиций и день, когда собраны цены. Нажмите магазин, чтобы не учитывать его.</p>
        </>
      )}
      <h3 className="sec-t">Прайсы поставщиков</h3>
      <div className="data-row">
        <Button onClick={() => file.current?.click()}>Загрузить прайс</Button>
        <Tip>CSV или Excel (.xlsx) с колонками «Наименование» и «Цена»: за штуку, кабель за метр. До {MAX_LISTS} прайсов, из них выбирается самая низкая цена за подходящую позицию. Упаковку («100 шт») Ampli делит на количество, если так цена ближе к обычной. Хранятся только на этом устройстве.</Tip>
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
      {lists.length === 0 && <Empty>Здесь появятся ваши прайсы. Загрузите файл поставщика, и цены подставятся к позициям сметы.</Empty>}
      {lists.length > 0 && (
        <ul className="pl-list">
          {lists.map(l => (
            <li key={l.id}>
              <span><b>{l.name}</b> <small>{l.offers.length} поз.</small></span>
              <IconButton label={'Удалить прайс ' + l.name} tip="Удалить" onClick={() => removeList(l.id)}><IconTrash /></IconButton>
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
        {nothing ? <Empty>Список покупок появится, когда в проекте будет группа с приборами.</Empty> : <>
        <NeedNet>Сайты магазинов не откроются. Скопируйте текст заявки и отправьте его, когда появится связь.</NeedNet>
        <BuyTab buy={buy} address={p.address} />
        </>}
      </TabPanel>
    </Sheet>
  );
}
