import type { ClipboardEvent, KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { LivePage } from '../core/cloudtypes';
import type { LiveAddress } from '../core/links';
import type { AskItem, AskPage, Quote, Stock } from '../core/priceask';
import { ASK_NOTE_MAX, LINE_NOTE_MAX, STOCKS, askTable, normQuote, packQuote, quotePrice, quoteState, splitColumn, unpackAsk, unpackQuote } from '../core/priceask';
import { openLive, openReplies } from '../core/live';
import { mailUrl, telUrl } from '../core/panelpass';
import { dfmt, fmt, plural } from '../core/format';
import { openPort } from '../cloud/port';
import type { Port } from '../cloud/port';
import type { ReplyFail } from '../cloud/reply';
import { replyTo } from '../cloud/reply';
import type { DraftRow } from '../store/askdrafts';
import { askDraft, saveAskDraft } from '../store/askdrafts';
import { ACCOUNT_ON } from './account';
import { Err, Tip, Toaster, errAttrs } from './common';
import { Button, Field, MoneyInput, cx } from './kit';
import type { WaitText } from './LinkWait';
import { LinkWait } from './LinkWait';
import { NeedNet } from './NeedNet';
import { toast, toastBad, toastOk } from './toast';
import '../styles/ask.css';

type Fail = 'closed' | 'offline' | 'broken';

const FAIL: Record<Fail, WaitText> = {
  closed: { title: 'Заявка закрыта', text: 'Мастер закрыл заявку, или срок ответа вышел. Если цены ещё нужны, попросите у мастера новую ссылку.' },
  offline: { title: 'Не удалось загрузить заявку', text: 'Проверьте интернет. Когда связь появится, загрузим сами.', net: true, retry: 'Загрузить ещё раз' },
  broken: { title: 'Ссылка неполная', text: 'Скопируйте ссылку из сообщения мастера целиком и откройте ещё раз.' }
};

const SEND_FAIL: Record<Exclude<ReplyFail, 'closed'>, string> = {
  offline: 'Цены не отправлены. Проверьте интернет и нажмите ещё раз, вписанное сохранено',
  many: 'По этой ссылке отправлено слишком много ответов. Напишите мастеру, если цены изменились',
  big: 'Ответ слишком длинный. Сократите примечания и отправьте ещё раз',
  changed: 'Мастер изменил заявку. Проверьте новый список и отправьте цены ещё раз, вписанные цены сохранены'
};

const PRICE_ERR = { msg: 'Цена числом, например 12,50', hard: true };
const EMPTY: DraftRow = { price: '', stock: 'have', note: '' };

interface Loaded {
  data: AskPage;
  at: number;
  till: number;
  sent: Quote | null;
}

async function load(port: Port, ask: LiveAddress): Promise<Loaded | Fail> {
  const r = await port.ask({ do: 'look', id: ask.id });
  if (!r.ok) return 'offline';
  const page = r.value as LivePage | null;
  if (!page) return 'closed';
  const text = await openLive(ask, 'ask', page.data);
  const data = text === null ? null : unpackAsk(text);
  if (!data) return 'broken';
  const last = (await openReplies(ask, page.reply)).pop();
  return { data, at: page.at, till: page.till, sent: last ? unpackQuote(last) : null };
}

interface Draft {
  who: string;
  note: string;
  rows: Record<string, DraftRow>;
}

const ofQuote = (q: Quote): Draft => ({
  who: q.who,
  note: q.note,
  rows: Object.fromEntries(q.lines.map(l => [l.name, { price: l.price === undefined ? '' : String(l.price).replace('.', ','), stock: l.stock, note: l.note ?? '' }]))
});

function startOf(id: string, sent: Quote | null): Draft {
  const kept = askDraft(id);
  if (kept && (!sent || kept.at > sent.at)) return { who: kept.who, note: kept.note, rows: kept.rows };
  return sent ? ofQuote(sent) : { who: '', note: '', rows: {} };
}

const badPrice = (r: DraftRow): boolean => r.stock !== 'none' && r.price.trim() !== '' && quotePrice(r.price) === null;

const quoteOf = (items: AskItem[], d: Draft): Quote | null => normQuote({
  at: Date.now(),
  who: d.who,
  note: d.note,
  lines: items.map(({ name }) => {
    const { price, stock, note } = d.rows[name] ?? EMPTY;
    return { name, price: quotePrice(price) ?? undefined, stock, note };
  })
});

function Row({ n, item, row, disabled, onChange, onEnter, onPaste }: { n: number; item: AskItem; row: DraftRow; disabled: boolean; onChange: (r: DraftRow) => void; onEnter: () => void; onPaste: (e: ClipboardEvent<HTMLInputElement>) => void }) {
  const id = 'ask-' + n;
  const none = row.stock === 'none';
  const [open, setOpen] = useState(false);
  const more = open || row.stock !== 'have' || row.note !== '';
  const err = badPrice(row) ? PRICE_ERR : null;
  const per = 'Цена' + (item.unit ? ' за ' + item.unit : '');
  return (
    <li className={cx('ask-r', none && 'off')}>
      <span className="ask-n" aria-hidden="true">{n + 1}</span>
      <div className="ask-t"><b>{item.name}</b><span>{item.qty}</span></div>
      <div className="ask-p">
        <span className="ask-l" aria-hidden="true">{per}</span>
        <MoneyInput
          id={id}
          aria-label={per + ': ' + item.name}
          autoComplete="off"
          enterKeyHint="next"
          disabled={disabled || none}
          value={none ? '' : row.price}
          {...errAttrs(err, id + 'e')}
          onChange={e => onChange({ ...row, price: e.target.value })}
          onPaste={onPaste}
          onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            onEnter();
          }}
        />
        <Err e={err} id={id + 'e'} />
      </div>
      <div className="ask-s">
        <span className="ask-l" aria-hidden="true">Наличие</span>
        <select aria-label={'Наличие: ' + item.name} disabled={disabled} value={row.stock} onChange={e => onChange({ ...row, stock: e.target.value as Stock })}>
          {STOCKS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
      </div>
      {!more ? <Button className="ask-m" size="sm" variant="quiet" disabled={disabled} aria-label={'Примечание: ' + item.name} onClick={() => setOpen(true)}>Примечание</Button> : <input className="ask-m" autoFocus={open} type="text" aria-label={'Аналог или срок: ' + item.name} placeholder="Аналог или срок" maxLength={LINE_NOTE_MAX} disabled={disabled} value={row.note} onChange={e => onChange({ ...row, note: e.target.value })} />}
    </li>
  );
}

function Form({ id, got, own, busy, onSend }: { id: string; got: Loaded; own: boolean; busy: boolean; onSend: (q: Quote) => void }) {
  const { data, till, sent } = got;
  const { items, from } = data;
  const [d, setD] = useState<Draft>(() => startOf(id, sent));
  const [touched, setTouched] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const tel = telUrl(from.phone);
  const mail = mailUrl(from.email, '', 'Цены по заявке');
  const quote = quoteOf(items, d);
  const sum = quote ? quoteState(items, quote) : { priced: 0, count: items.length, total: 0 };

  useEffect(() => {
    if (touched && !own) saveAskDraft({ id, at: Date.now(), ...d });
  }, [id, own, touched, d]);

  const change = (next: Partial<Draft>) => {
    setTouched(true);
    setD(x => ({ ...x, ...next }));
  };
  const setRow = (name: string, row: DraftRow) => {
    setTouched(true);
    setD(x => ({ ...x, rows: { ...x.rows, [name]: row } }));
  };
  const focusPrice = (from: number) => {
    const next = [...list.current?.querySelectorAll<HTMLInputElement>('.price-in') ?? []].find((el, i) => i >= from && !el.disabled);
    next?.focus();
    next?.select();
  };
  const paste = (from: number, e: ClipboardEvent<HTMLInputElement>) => {
    const col = splitColumn(e.clipboardData.getData('text'));
    if (!col) return;
    e.preventDefault();
    const rows = { ...d.rows };
    let n = 0;
    items.slice(from).forEach(({ name }, i) => {
      if (!col[i]) return;
      const was = rows[name] ?? EMPTY;
      rows[name] = { ...was, price: col[i], stock: was.stock === 'none' ? 'have' : was.stock };
      n += 1;
    });
    change({ rows });
    toastOk('Вставлено цен: ' + n);
  };
  const copy = async () => {
    const text = askTable(items);
    try {
      await navigator.clipboard.writeText(text);
      toastOk('Список скопирован. Вставьте его в Excel');
    } catch (e) {
      void e;
      toast('Браузер не дал скопировать список. Откройте ссылку в другом браузере');
    }
  };
  const send = () => {
    const bad = items.findIndex(x => badPrice(d.rows[x.name] ?? EMPTY));
    if (bad >= 0) {
      toastBad('Исправьте цену в строке ' + (bad + 1) + ': нужно число, например 12,50');
      focusPrice(bad);
      return;
    }
    if (!quote) {
      toastBad('Впишите хотя бы одну цену или отметьте, чего нет');
      focusPrice(0);
      return;
    }
    onSend(quote);
  };

  return (
    <main className="owner ask-view">
      <div>
        {(from.name || tel || mail) && (
          <p className="ev-brand">
            {from.name && <b>{from.name}</b>}
            {tel && <a className="pp-tel" href={tel}>{from.phone}</a>}
            {mail && <a href={mail}>{from.email}</a>}
          </p>
        )}
        <h1>Заявка на материалы для щитка</h1>
        <p className="pp-sub">
          {items.length} {plural(items.length, ['позиция', 'позиции', 'позиций'])}{data.city ? ', город ' + data.city : ''}. Заявка от {dfmt(data.at || got.at)}, ответить можно до {dfmt(till)}.
        </p>
        {own && <p className="ask-own" role="status">Это ваша заявка, так её видит магазин. Отправить цены отсюда нельзя.</p>}
        {!own && sent && <p className="ask-done" role="status"><b>Цены отправлены мастеру {dfmt(sent.at)}.</b> Если что-то изменится, исправьте и отправьте ещё раз.</p>}
        {data.note && <p className="ask-note"><b>Комментарий мастера:</b> {data.note}</p>}
        <div className="ask-how">
          <p>Впишите цены с НДС за единицу и отметьте наличие. Регистрация не нужна.</p>
          <span>
            <Button size="sm" variant="tonal" onClick={() => void copy()}>Скопировать список для Excel</Button>
            <Tip label="Как заполнить через Excel">Скопированный список вставляется в Excel по колонкам. Когда цены готовы, скопируйте всю колонку с ценами и вставьте её в первое поле «Цена»: остальные поля заполнятся по порядку.</Tip>
          </span>
        </div>
        <div className="ask-h" aria-hidden="true"><span>№</span><span>Позиция</span><span>Цена за единицу</span><span>Наличие</span><span>Примечание</span></div>
        <ul className="ask-list" ref={list} aria-label="Позиции заявки">
          {items.map((item, i) => (
            <Row key={item.name} n={i} item={item} row={d.rows[item.name] ?? EMPTY} disabled={own} onChange={r => setRow(item.name, r)} onEnter={() => focusPrice(i + 1)} onPaste={e => paste(i, e)} />
          ))}
        </ul>
        <div className="ask-more">
          <Field id="ask-who" label="Кто ответил">
            <input id="ask-who" type="text" autoComplete="name" maxLength={80} placeholder="Имя и магазин" disabled={own} value={d.who} onChange={e => change({ who: e.target.value })} />
          </Field>
          <Field id="ask-text" label="Комментарий к ценам">
            <textarea id="ask-text" rows={2} maxLength={ASK_NOTE_MAX} placeholder="Например: цены действуют 5 дней, доставка от 300 BYN бесплатно" disabled={own} value={d.note} onChange={e => change({ note: e.target.value })} />
          </Field>
        </div>
        {!own && <NeedNet>Вписанные цены сохранены на этом устройстве. Отправьте их, когда появится связь.</NeedNet>}
        {!own && (
          <div className="ask-foot">
            <p><b>Цены: {sum.priced} из {sum.count}</b><span className="mono">{fmt(sum.total, 2)} BYN</span></p>
            <Button variant="primary" disabled={busy} onClick={send}>{busy ? 'Отправляем…' : sent ? 'Отправить исправленные цены' : 'Отправить цены мастеру'}</Button>
          </div>
        )}
      </div>
      <Toaster />
    </main>
  );
}

export function AskView({ ask, own, onClose }: { ask: LiveAddress; own: boolean; onClose: () => void }) {
  const [got, setGot] = useState<Loaded | Fail | null>(() => (ACCOUNT_ON ? null : 'closed'));
  const [busy, setBusy] = useState(false);
  const [turn, setTurn] = useState(0);
  const port = useRef<Port | null>(null);

  useEffect(() => {
    if (!ACCOUNT_ON) return undefined;
    let on = true;
    const mine = openPort();
    port.current = mine;
    void load(mine, ask).catch((): Fail => 'broken').then(x => {
      if (!on) return;
      setGot(x);
      if (typeof x === 'object' && !own) void mine.ask({ do: 'seen', id: ask.id });
    });
    return () => {
      on = false;
      port.current = null;
      mine.close();
    };
  }, [ask, own, turn]);

  useEffect(() => {
    const was = document.title;
    document.title = 'Заявка на материалы для щитка';
    return () => { document.title = was; };
  }, []);

  if (!got || typeof got === 'string') {
    const retry = () => {
      setGot(null);
      setTurn(turn + 1);
    };
    return <LinkWait className="ask-view" wait="Загружаем заявку" fail={got && FAIL[got]} onRetry={retry} onClose={onClose} />;
  }

  const send = async (q: Quote) => {
    if (!port.current) return;
    setBusy(true);
    const r = await replyTo(port.current, ask, () => [packQuote(q)], got.at).catch((): ReplyFail => 'offline');
    setBusy(false);
    if (typeof r !== 'string') {
      setGot({ ...got, sent: q });
      toastOk('Цены отправлены мастеру');
      return;
    }
    if (r === 'closed') {
      setGot('closed');
      return;
    }
    toastBad(SEND_FAIL[r]);
    if (r === 'changed') setTurn(turn + 1);
  };

  return <Form key={got.at} id={ask.id} got={got} own={own} busy={busy} onSend={q => void send(q)} />;
}
