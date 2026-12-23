import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LivePage } from '../core/cloudtypes';
import type { EstimateShare, LiveAddress } from '../core/links';
import { unpackApproval, unpackOrderReply } from '../core/links';
import { REPLIES_MAX, openLive, openReplies, sealReplies } from '../core/live';
import { NewerSchema } from '../core/migrate';
import { unpackEstimate } from '../core/share';
import { openPort } from '../cloud/port';
import type { Port } from '../cloud/port';
import { ACCOUNT_ON } from './account';
import { EstimateView } from './EstimateView';
import type { LiveReply } from './EstimateView';
import { Button } from './kit';
import { toastBad, toastOk } from './toast';
import '../styles/client.css';

type Fail = 'closed' | 'offline' | 'broken' | 'newer';

const FAIL: Record<Fail, { title: string; text: string; retry: boolean }> = {
  closed: { title: 'Смета недоступна', text: 'Мастер закрыл доступ по этой ссылке, или срок её действия вышел. Попросите у мастера новую ссылку.', retry: false },
  offline: { title: 'Не удалось загрузить смету', text: 'Проверьте интернет и загрузите ещё раз.', retry: true },
  broken: { title: 'Ссылка неполная', text: 'Скопируйте ссылку из сообщения мастера целиком и откройте ещё раз.', retry: false },
  newer: { title: 'Нужна новая версия Ampli', text: 'Обновите страницу, чтобы открыть эту смету.', retry: true }
};

interface Loaded {
  data: EstimateShare;
  replies: string[];
}

async function load(port: Port, live: LiveAddress): Promise<Loaded | Fail> {
  const r = await port.ask({ do: 'look', id: live.id });
  if (!r.ok) return 'offline';
  const page = r.value as LivePage | null;
  if (!page) return 'closed';
  const text = await openLive(live, 'estimate', page.data);
  if (text === null) return 'broken';
  try {
    const data = unpackEstimate(text);
    return data ? { data, replies: await openReplies(live, page.reply) } : 'broken';
  } catch (e) {
    if (e instanceof NewerSchema) return 'newer';
    throw e;
  }
}

export function LiveView({ live, own, onClose }: { live: LiveAddress; own: boolean; onClose: () => void }) {
  const [got, setGot] = useState<Loaded | Fail | null>(() => (ACCOUNT_ON ? null : 'closed'));
  const [busy, setBusy] = useState(false);
  const [turn, setTurn] = useState(0);
  const port = useRef<Port | null>(null);

  useEffect(() => {
    if (!ACCOUNT_ON) return undefined;
    let on = true;
    const mine = openPort();
    port.current = mine;
    void load(mine, live).catch((): Fail => 'broken').then(x => {
      if (!on) return;
      setGot(x);
      if (typeof x === 'object' && !own) void mine.ask({ do: 'seen', id: live.id });
    });
    return () => {
      on = false;
      port.current = null;
      mine.close();
    };
  }, [live, own, turn]);

  const send = useCallback(async (text: string) => {
    const p = port.current;
    if (!p) return;
    setBusy(true);
    try {
      const look = await p.ask({ do: 'look', id: live.id });
      if (!look.ok) {
        toastBad('Согласование не отправлено. Проверьте интернет и нажмите ещё раз');
        return;
      }
      const page = look.value as LivePage | null;
      if (!page) {
        setGot('closed');
        return;
      }
      const old = await openReplies(live, page.reply);
      if (page.n >= REPLIES_MAX) {
        toastBad('По этой ссылке отправлено слишком много ответов. Напишите мастеру');
        return;
      }
      const replies = [...old, text];
      const r = await p.ask({ do: 'reply', id: live.id, data: await sealReplies(live, replies), n: page.n + 1 });
      if (!r.ok || r.value !== 'ok') {
        toastBad('Согласование не отправлено. Проверьте интернет и нажмите ещё раз');
        return;
      }
      setGot(x => (x && typeof x === 'object' ? { ...x, replies } : x));
      toastOk('Согласование отправлено мастеру');
    } finally {
      setBusy(false);
    }
  }, [live]);

  const replies = got && typeof got === 'object' ? got.replies : null;
  const reply = useMemo((): LiveReply => {
    const orders = new Map<number, number>();
    let estimate: number | null = null;
    for (const t of replies ?? []) {
      const o = unpackOrderReply(t);
      if (o) orders.set(o.n, o.at);
      else estimate = unpackApproval(t)?.at ?? estimate;
    }
    return { estimate, orders, busy, send: t => { void send(t); } };
  }, [replies, busy, send]);

  if (got && typeof got === 'object') return <EstimateView data={got.data} live={reply} onClose={onClose} />;
  const f = got ? FAIL[got] : null;
  return (
    <main className="owner est-view">
      <div className="live-wait" role="status">
        <h1>{f ? f.title : 'Загружаем смету'}</h1>
        <p>{f ? f.text : 'Это займёт несколько секунд.'}</p>
        {f && (
          <div className="owner-act">
            {f.retry && <Button variant="primary" onClick={() => { if (got === 'newer') window.location.reload(); else { setGot(null); setTurn(turn + 1); } }}>{got === 'newer' ? 'Обновить страницу' : 'Загрузить ещё раз'}</Button>}
            <Button variant="ghost" onClick={onClose}>Открыть Ampli</Button>
          </div>
        )}
      </div>
    </main>
  );
}
