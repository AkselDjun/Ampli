import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LivePage } from '../core/cloudtypes';
import type { EstimateShare, LiveAddress } from '../core/links';
import { unpackApproval, unpackOrderReply } from '../core/links';
import { openLive, openReplies } from '../core/live';
import { NewerSchema } from '../core/migrate';
import { unpackEstimate } from '../core/share';
import { openPort } from '../cloud/port';
import type { Port } from '../cloud/port';
import type { SignFail } from '../cloud/reply';
import { signTo } from '../cloud/reply';
import { ACCOUNT_ON } from './account';
import { EstimateView } from './EstimateView';
import type { LiveReply } from './EstimateView';
import { CODE_TRIES } from '../core/signcode';
import { plural } from '../core/format';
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
  at: number;
  code: boolean;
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
    return data ? { data, at: page.at, code: page.gate !== null, replies: await openReplies(live, page.reply) } : 'broken';
  } catch (e) {
    if (e instanceof NewerSchema) return 'newer';
    throw e;
  }
}

const NOT_SENT = 'Согласование не отправлено. Проверьте интернет и нажмите ещё раз';

const codeText = (r: SignFail): string => {
  if (typeof r === 'object') return 'Код не подошёл. ' + plural(r.left, ['Осталась', 'Осталось', 'Осталось']) + ' ' + r.left + ' ' + plural(r.left, ['попытка', 'попытки', 'попыток']);
  if (r === 'locked') return 'Код ввели неверно ' + CODE_TRIES + ' раз. Попросите у мастера новый код';
  if (r === 'many') return 'По этой ссылке отправлено слишком много ответов. Напишите мастеру';
  return NOT_SENT;
};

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

  const at = got && typeof got === 'object' ? got.at : 0;
  const send = useCallback(async (text: string, code: string | null): Promise<string | null> => {
    const p = port.current;
    if (!p) return NOT_SENT;
    setBusy(true);
    try {
      const r = await signTo(p, live, text, at, code);
      if (Array.isArray(r)) {
        setGot(x => (x && typeof x === 'object' ? { ...x, replies: r } : x));
        toastOk('Согласование отправлено мастеру');
        return null;
      }
      if (r === 'closed') {
        setGot('closed');
        return null;
      }
      if (r === 'changed') {
        setTurn(t => t + 1);
        toastBad('Мастер обновил смету. Проверьте её и согласуйте ещё раз');
        return null;
      }
      if (r === 'code') {
        setGot(x => (x && typeof x === 'object' ? { ...x, code: true } : x));
        toastBad('Мастер включил код. Нажмите ещё раз и введите его');
        return null;
      }
      return codeText(r);
    } finally {
      setBusy(false);
    }
  }, [live, at]);

  const replies = got && typeof got === 'object' ? got.replies : null;
  const code = got && typeof got === 'object' ? got.code : false;
  const reply = useMemo((): LiveReply => {
    const orders = new Map<number, number>();
    let estimate: number | null = null;
    for (const t of replies ?? []) {
      const o = unpackOrderReply(t);
      if (o) orders.set(o.n, o.at);
      else estimate = unpackApproval(t)?.at ?? estimate;
    }
    return { estimate, orders, busy, code, send };
  }, [replies, busy, code, send]);

  if (got && typeof got === 'object') return <EstimateView key={at} data={got.data} live={reply} onClose={onClose} />;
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
