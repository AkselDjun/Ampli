import { useMemo, useState } from 'react';
import type { Project, SpecItem } from '../core/types';
import type { AskPage, PriceAsk, QuoteState } from '../core/priceask';
import { ASK_DAYS, ASK_MAX, askItems, askMark, askText, askUrl, compareAsks, quoteState } from '../core/priceask';
import type { LiveInfo } from '../core/cloudtypes';
import { SHOPS, cityOf } from '../core/market';
import { masterOf } from '../core/panelpass';
import { liveOpen } from '../core/live';
import { dfmt, fmt } from '../core/format';
import type { Action } from '../store/reducer';
import type { LiveFail } from '../cloud/live';
import { closeLive } from '../cloud/live';
import { publishAsk } from '../cloud/ask';
import { useLib } from '../store/LibContext';
import { useLiveLinks } from '../store/livelinks';
import { ACCOUNT_ON, useAccount } from './account';
import { openAccount } from './accountDialog';
import { AskCompare } from './AskCompare';
import type { AskFields } from './AskForm';
import { AskForm } from './AskForm';
import { Sheet, Tip } from './common';
import { Empty } from './fields';
import type { Tone } from './kit';
import { Button, Pill } from './kit';
import { useNow } from './now';
import { NeedNet } from './NeedNet';
import { useOnline } from './online';
import { SendMenu } from './SendMenu';
import { toastBack, toastBad, toastOk } from './toast';
import { useAskReplies } from './useAskReplies';
import '../styles/client.css';
import '../styles/ask.css';
import '../styles/shop.css';

const FAIL: Record<LiveFail, string> = {
  offline: 'Нет связи с сервером. Проверьте интернет и нажмите ещё раз',
  'signed-out': 'Войдите в аккаунт ещё раз, чтобы отправлять заявки',
  unverified: 'Подтвердите почту по ссылке из письма, тогда заявки заработают',
  denied: 'Сервер не разрешил сохранить заявку. Отправьте магазину текст заявки',
  missing: 'Заявки по ссылке сейчас недоступны. Отправьте магазину текст заявки',
  busy: 'Сервер занят. Нажмите ещё раз через минуту',
  failed: 'Не удалось сохранить заявку. Нажмите ещё раз через минуту',
  big: 'Заявка слишком большая. Уберите часть позиций',
  answered: 'Магазин только что прислал цены, они уже в сравнении. Чтобы всё равно обновить заявку, нажмите ещё раз',
  locked: 'Заявку сейчас нельзя обновить. Отправьте магазину текст заявки'
};

const stateOf = (x: PriceAsk, info: LiveInfo | undefined, links: LiveInfo[] | null, now: number, sum: QuoteState | undefined, online: boolean): [Tone, string] => {
  if (links !== null && !info) return ['bad', 'Заявка закрыта'];
  if (sum && x.got) return ['ok', 'Ответили: ' + sum.priced + ' из ' + sum.count];
  if (!liveOpen({ till: info?.till ?? x.till }, now)) return ['bad', 'Срок вышел'];
  if (!info) return ['none', online ? 'Проверяем' : 'Нет связи'];
  if (info.seen) return ['ok', 'Открыли ' + dfmt(info.seen)];
  return ['none', 'Ещё не открывали'];
};

function Card({ x, page, busy, fresh, onSend, onEdit, onDrop }: { x: PriceAsk; page: AskPage; busy: boolean; fresh: boolean; onSend: () => void; onEdit: () => void; onDrop: () => void }) {
  const now = useNow();
  const online = useOnline();
  const links = useLiveLinks();
  const info = links?.find(l => l.id === x.id);
  const gone = links !== null && !info;
  const url = askUrl(x, window.location.href);
  const sum = x.quote && quoteState(page.items, x.quote);
  const [tone, label] = stateOf(x, info, links, now, sum, online);
  const over = !gone && !liveOpen({ till: info?.till ?? x.till }, now);
  const changed = askMark(page) !== x.mark;
  return (
    <li className="shop-i ask-c">
      <div className="live-h">
        <b>{x.shop}</b>
        <span role="status"><Pill tone={tone}>{label}</Pill></span>
      </div>
      <p className="muted">Заявка от {dfmt(x.at)}{gone ? '' : ', ответить можно до ' + dfmt(info?.till ?? x.till)}.</p>
      {sum && <Answer x={x} sum={sum} />}
      {gone && <p className="muted">Заявку закрыли на другом устройстве. Магазин по ссылке ничего не увидит.</p>}
      {!gone && changed && <p className="muted">В проекте изменились позиции. Обновите заявку, чтобы магазин увидел новый список по той же ссылке.</p>}
      {!gone && (changed || over) && <Button variant="tonal" busy={busy} onClick={onSend}>{busy ? 'Обновляем заявку…' : 'Обновить заявку'}</Button>}
      <div className="data-row">
        {!gone && !over && <SendMenu id={'ask-m-' + x.id} label={'Отправить заявку: ' + x.shop} face="Отправить" url={() => url} text={u => askText(page, u)} link="Ссылка на заявку" main={fresh} shown={fresh} />}
        {!gone && <Button size="sm" variant="quiet" onClick={onEdit}>Изменить</Button>}
        <Button size="sm" variant="quiet" onClick={onDrop}>Удалить</Button>
      </div>
    </li>
  );
}

function Answer({ x, sum }: { x: PriceAsk; sum: QuoteState }) {
  return x.quote ? (
    <p className="ask-a">
      <b className="mono">{fmt(sum.total, 2)} BYN</b>
      <span>{x.quote.who ? x.quote.who + ', ' : ''}{dfmt(x.quote.at)}{x.got ? '' : ', цены на прошлую версию заявки'}</span>
      {x.quote.note && <span>{x.quote.note}</span>}
    </p>
  ) : null;
}

function DemoCard({ x, page, onDrop }: { x: PriceAsk; page: AskPage; onDrop: () => void }) {
  const sum = x.quote && quoteState(page.items, x.quote);
  return (
    <li className="shop-i ask-c">
      <div className="live-h">
        <b>{x.shop}</b>
        <Pill tone={sum ? 'ok' : 'none'}>{sum ? 'Ответили: ' + sum.priced + ' из ' + sum.count : 'Ждём ответа'}</Pill>
      </div>
      <p className="muted">Заявка от {dfmt(x.at)}, ответить можно до {dfmt(x.till)}.</p>
      {sum && <Answer x={x} sum={sum} />}
      <div className="data-row"><Button size="sm" variant="quiet" onClick={onDrop}>Удалить</Button></div>
    </li>
  );
}

export function AskTab({ p, spec, dispatch, onPrices, order }: { p: Project; spec: SpecItem[]; dispatch: (a: Action) => void; onPrices: (prices: Record<string, number>) => void; order: () => void }) {
  const { lib } = useLib();
  const signed = useAccount() !== null && ACCOUNT_ON;
  const [form, setForm] = useState<PriceAsk | 'new' | null>(null);
  const [busy, setBusy] = useState('');
  const [fresh, setFresh] = useState('');
  const [drop, setDrop] = useState<PriceAsk | null>(null);
  const { asks } = p;
  useAskReplies(p, dispatch, signed && !p.sample);
  const compare = useMemo(() => compareAsks(askItems(spec), asks ?? []), [spec, asks]);
  const all = asks ?? [];

  const pageOf = (f: { shop: string; note: string; skip?: string[] }, at: number): AskPage => ({ items: askItems(spec, f.skip), shop: f.shop, from: masterOf(lib.brand), city: cityOf(p.address), note: f.note, at });

  const send = async (was: PriceAsk | undefined, f: AskFields) => {
    setBusy(was?.id ?? 'new');
    const r = await publishAsk(was, pageOf(f, 0), f.skip);
    setBusy('');
    if (!r.ok) {
      toastBad(FAIL[r.code]);
      if (r.code === 'answered') setForm(null);
      return;
    }
    dispatch({ t: 'ask', id: p.id, ask: r.ask });
    setForm(null);
    if (!was) setFresh(r.ask.id);
    toastOk(was ? 'Магазин увидит новую заявку по той же ссылке' : 'Заявка создана. Отправьте ссылку магазину');
  };

  const remove = async (x: PriceAsk) => {
    setBusy(x.id);
    const code = await closeLive(x.id);
    setBusy('');
    if (code && code !== 'denied') {
      toastBad(FAIL[code]);
      return;
    }
    dispatch({ t: 'askDel', id: p.id, ask: x.id });
    setDrop(null);
    toastOk('Заявка для «' + x.shop + '» удалена');
  };

  if (!spec.length) return <Empty>Добавьте группы с приборами, и здесь можно будет запросить цены у магазинов.</Empty>;
  if (p.demo && all.length) {
    return (
      <div className="ask-tabs">
        <h3 className="sec-t">Заявки магазинам</h3>
        <p className="muted">Это пример: магазины и цены придуманы, заявки никуда не отправляются. В своём проекте ответы приходят сюда сами.</p>
        <ul className="shop-list ask-cards">
          {all.map(x => <DemoCard key={x.id} x={x} page={pageOf(x, x.at)} onDrop={() => { dispatch({ t: 'askDel', id: p.id, ask: x.id }); toastBack('Заявка для «' + x.shop + '» удалена', () => dispatch({ t: 'ask', id: p.id, ask: x })); }} />)}
        </ul>
        {compare.shops.length > 0 && <AskCompare c={compare} onTake={onPrices} />}
      </div>
    );
  }
  if (p.sample) return <Empty>Это пример. Создайте свой проект, чтобы запросить цены у магазинов.</Empty>;
  if (!signed) {
    return (
      <Empty action={ACCOUNT_ON ? <><Button variant="primary" onClick={() => openAccount('up')}>Создать аккаунт</Button><Button onClick={() => openAccount('in')}>Войти</Button></> : <Button onClick={order}>Скопировать текст заявки</Button>}>
        Отправьте список магазинам по ссылке. Менеджер впишет цены и наличие, а вы сравните ответы и возьмёте цены в смету. {ACCOUNT_ON ? 'Для этого нужен аккаунт.' : 'В этой версии приложения заявки по ссылке недоступны.'}
      </Empty>
    );
  }

  const shops = [...new Set([...lib.shops, ...SHOPS].map(x => x.name))];
  const skip = p.deal?.drop ?? [];
  const add = <Button variant={all.length ? 'tonal' : 'primary'} disabled={all.length >= ASK_MAX} onClick={() => setForm('new')}>Новая заявка</Button>;

  return (
    <div className="ask-tabs">
      <div className="shop-top">
        <h3 className="sec-t">Заявки магазинам <Tip label="Как работает заявка">У каждого магазина своя ссылка, чужих цен он не видит. Менеджер вписывает цены и наличие без регистрации. Заявка действует {ASK_DAYS} дней и хранится на сервере зашифрованной, ключ есть только в самой ссылке.</Tip></h3>
        {all.length > 0 && add}
      </div>
      <NeedNet>Создать, обновить или удалить заявку можно, когда появится связь.{all.some(x => x.quote) ? ' Полученные цены видны и сейчас.' : ''}</NeedNet>
      {!all.length && <Empty action={add}>Отправьте список магазину по ссылке. Менеджер впишет цены и наличие, а вы сравните ответы и возьмёте цены в смету.</Empty>}
      {all.length >= ASK_MAX && <p className="muted">В проекте может быть до {ASK_MAX} заявок. Удалите ненужную, чтобы создать новую.</p>}
      {all.length > 0 && (
        <ul className="shop-list ask-cards">
          {all.map(x => (
            <Card key={x.id} x={x} page={pageOf(x, x.at)} busy={busy === x.id} fresh={fresh === x.id} onSend={() => void send(x, { shop: x.shop, note: x.note, skip: x.skip ?? [] })} onEdit={() => setForm(x)} onDrop={() => setDrop(x)} />
          ))}
        </ul>
      )}
      {compare.shops.length > 0 && <AskCompare c={compare} onTake={onPrices} />}
      <>
        {form && <AskForm key={form === 'new' ? 'new' : form.id} spec={spec} shops={shops} edit={form !== 'new'} start={form === 'new' ? { shop: '', note: '', skip } : { shop: form.shop, note: form.note, skip: form.skip ?? [] }} busy={busy !== ''} onClose={() => setForm(null)} onSave={f => void send(form === 'new' ? undefined : form, f)} />}
        <Sheet open={drop !== null} onClose={() => setDrop(null)} kind="dialog" title="Удалить заявку?" footer={(
          <>
            <Button variant="quiet" onClick={() => setDrop(null)}>Оставить</Button>
            <Button variant="danger" disabled={busy !== ''} onClick={() => { if (drop) void remove(drop); }}>{busy ? 'Удаляем…' : 'Удалить заявку'}</Button>
          </>
        )}>
          {drop && <p className="sheet-q">«{drop.shop}» больше не откроет заявку по ссылке{drop.quote ? ', а цены этого магазина исчезнут из сравнения. Цены, которые вы уже подставили в смету, останутся' : ''}.</p>}
        </Sheet>
      </>
    </div>
  );
}
