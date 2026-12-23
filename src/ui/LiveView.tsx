import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LivePage } from '../core/cloudtypes';
import type { EstimateShare, LiveAddress } from '../core/links';
import { unpackApproval, unpackOrderReply } from '../core/links';
import { openLive, openReplies } from '../core/live';
import { NewerSchema } from '../core/migrate';
import { unpackEstimate } from '../core/share';
import { openPort } from '../cloud/port';
import type { Port } from '../cloud/port';
import { replyTo } from '../cloud/reply';
import { ACCOUNT_ON } from './account';
import { EstimateView } from './EstimateView';
import type { LiveReply } from './EstimateView';
import type { WaitText } from './LinkWait';
import { LinkWait } from './LinkWait';
import { toastBad, toastOk } from './toast';

type Fail = 'closed' | 'offline' | 'broken' | 'newer';

const FAIL: Record<Fail, WaitText> = {
  closed: { title: 'Смета недоступна', text: 'Мастер закрыл доступ по этой ссылке, или срок её действия вышел. Попросите у мастера новую ссылку.' },
  offline: { title: 'Не удалось загрузить смету', text: 'Проверьте интернет. Когда связь появится, загрузим сами.', net: true, retry: 'Загрузить ещё раз' },
  broken: { title: 'Ссылка неполная', text: 'Скопируйте ссылку из сообщения мастера целиком и откройте ещё раз.' },
  newer: { title: 'Нужна новая версия Ampli', text: 'Обновите страницу, чтобы открыть эту смету.', retry: 'Обновить страницу' }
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
      const r = await replyTo(p, live, old => [...old, text]);
      if (r === 'closed') setGot('closed');
      else if (r === 'many') toastBad('По этой ссылке отправлено слишком много ответов. Напишите мастеру');
      else if (typeof r === 'string') toastBad('Согласование не отправлено. Проверьте интернет и нажмите ещё раз');
      else {
        setGot(x => (x && typeof x === 'object' ? { ...x, replies: r } : x));
        toastOk('Согласование отправлено мастеру');
      }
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
  const retry = () => {
    if (got === 'newer') {
      window.location.reload();
      return;
    }
    setGot(null);
    setTurn(turn + 1);
  };
  return <LinkWait className="est-view" wait="Загружаем смету" fail={got && FAIL[got]} onRetry={retry} onClose={onClose} />;
}
