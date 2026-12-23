import { Suspense, useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { Project } from '../core/types';
import type { Action } from '../store/reducer';
import { LIVE_DAYS, liveMark, liveOpen, liveUrl, openReplies } from '../core/live';
import { packEstimate } from '../core/share';
import { shareText } from '../core/message';
import { dfmt } from '../core/format';
import { closeLive, publishLive, refreshLinks } from '../cloud/live';
import type { LiveFail } from '../cloud/live';
import { useLib } from '../store/LibContext';
import { useLiveLinks } from '../store/livelinks';
import { estimateShareOf } from './estimateShare';
import { Button, Pill } from './kit';
import { Tip } from './common';
import { Qr } from './parts';
import { NeedNet } from './NeedNet';
import { useOnline } from './online';
import { SendText } from './SendText';
import { toast, toastBad, toastOk } from './toast';
import { useNow } from './now';

const FAIL: Record<LiveFail, string> = {
  offline: 'Нет связи с сервером. Проверьте интернет и нажмите ещё раз',
  'signed-out': 'Войдите в аккаунт ещё раз, чтобы работать с короткой ссылкой',
  unverified: 'Подтвердите почту по ссылке из письма, тогда короткая ссылка заработает',
  denied: 'Сервер не разрешил изменить ссылку. Отправьте обычную ссылку на смету',
  missing: 'Короткие ссылки сейчас недоступны. Отправьте обычную ссылку на смету',
  busy: 'Сервер занят. Нажмите ещё раз через минуту',
  failed: 'Не удалось изменить ссылку. Нажмите ещё раз через минуту',
  big: 'Смета слишком большая для короткой ссылки. Отправьте обычную ссылку на смету',
  answered: 'Заказчик ответил по этой ссылке. Сначала посмотрите ответ'
};

export function LiveLink({ p, dispatch, onReply }: { p: Project; dispatch: (a: Action) => void; onReply: (id: string, n: number, text: string) => void }) {
  const { lib } = useLib();
  const now = useNow();
  const online = useOnline();
  const links = useLiveLinks();
  const { live } = p;
  const info = links?.find(l => l.id === live?.id);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  const [replies, setReplies] = useState<string[]>([]);
  const late = useDeferredValue(p);
  const mark = useMemo(() => (live ? liveMark(packEstimate(estimateShareOf({ ...late, updated: 1 }, lib, 1))) : ''), [live, late, lib]);
  const id = live?.id;
  const key = live?.key;
  const answer = info?.reply ?? '';

  useEffect(() => {
    if (id) void refreshLinks();
  }, [id]);

  useEffect(() => {
    if (!id || !key) return undefined;
    let on = true;
    void openReplies({ id, key }, answer).then(r => { if (on) setReplies(r); });
    return () => { on = false; };
  }, [id, key, answer]);

  const publish = async () => {
    setBusy(true);
    const share = estimateShareOf(p, lib, Date.now());
    const r = await publishLive(live, packEstimate(share), liveMark(packEstimate(estimateShareOf({ ...p, updated: 1 }, lib, 1))));
    setBusy(false);
    if (!r.ok) {
      toastBad(FAIL[r.code]);
      return;
    }
    dispatch({ t: 'live', id: p.id, live: r.live });
    toastOk(live ? 'Заказчик увидит новую смету по той же ссылке' : 'Короткая ссылка создана');
  };

  if (!live) {
    return (
      <div className="share live-l">
        <div className="share-main">
          <Button disabled={busy} onClick={() => void publish()}>{busy ? 'Создаём ссылку…' : 'Создать короткую ссылку'}</Button>
          <Tip label="Как работает короткая ссылка">Адрес остаётся одним и тем же, а смету по нему вы обновляете сами. Видно, когда заказчик открыл смету и согласовал её. Смета хранится на сервере зашифрованной, ключ есть только в самой ссылке. Ссылка действует {LIVE_DAYS} дней, доступ можно закрыть раньше.</Tip>
        </div>
        <NeedNet>Короткую ссылку можно создать, когда появится связь. Обычная ссылка на смету работает и сейчас.</NeedNet>
      </div>
    );
  }

  const url = liveUrl(live, window.location.href);
  const gone = links !== null && !info;
  const open = !gone && liveOpen({ till: info?.till ?? live.till }, now);
  const got = live.got ?? 0;
  const fresh = replies.length > got;
  const changed = mark !== live.mark;
  const status = gone ? <Pill tone="bad">Доступ закрыт</Pill>
    : !open ? <Pill tone="bad">Срок вышел</Pill>
      : !info ? <Pill tone="none">{online ? 'Проверяем' : 'Нет связи'}</Pill>
        : fresh ? <Pill tone="ok">Согласовано {dfmt(info.replied ?? now)}</Pill>
          : info.seen ? <Pill tone="ok">Просмотрено {dfmt(info.seen)}</Pill>
            : <Pill tone="none">Ещё не открывали</Pill>;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toastOk('Ссылка скопирована');
    } catch (e) {
      void e;
      toast('Выделите ссылку и скопируйте её вручную');
    }
  };
  const close = async () => {
    if (!sure && !gone) {
      setSure(true);
      return;
    }
    setBusy(true);
    const code = gone ? '' : await closeLive(live.id);
    setBusy(false);
    setSure(false);
    if (code) {
      toastBad(FAIL[code]);
      return;
    }
    dispatch({ t: 'live', id: p.id });
    toastOk('Доступ по ссылке закрыт');
  };
  const show = () => {
    const n = fresh ? got : replies.length - 1;
    onReply(p.id, n + 1, replies[n]);
  };

  return (
    <div className="share live-l">
      <div className="live-h">
        <b>Короткая ссылка</b>
        <span role="status">{status}</span>
      </div>
      <NeedNet>Обновить смету и увидеть ответ заказчика можно, когда появится связь.</NeedNet>
      {gone ? (
        <>
          <p className="muted">Ссылку закрыли на другом устройстве. Заказчик по ней ничего не увидит.</p>
          <Button onClick={() => void close()}>Убрать закрытую ссылку</Button>
        </>
      ) : (
        <>
          <input readOnly value={url} aria-label="Адрес короткой ссылки" onFocus={e => e.target.select()} />
          <p className="muted">Смета от {dfmt(live.at)}, ссылка действует до {dfmt(info?.till ?? live.till)}.</p>
          {replies.length > 0 && <Button variant={fresh ? 'primary' : 'quiet'} onClick={show}>Посмотреть ответ заказчика</Button>}
          {(changed || !open) && !fresh && <Button variant="tonal" disabled={busy} onClick={() => void publish()}>{busy ? 'Обновляем смету…' : 'Обновить смету по ссылке'}</Button>}
          {open && (
            <>
              <Button onClick={() => void copy()}>Скопировать короткую ссылку</Button>
              <div className="data-row share-row">
                <Button size="sm" variant="tonal" aria-expanded={msg !== null} onClick={() => setMsg(msg === null ? shareText('estimate', p, url) : null)}>Отправить в Viber или Telegram</Button>
                <Button size="sm" variant="tonal" aria-pressed={qr} onClick={() => setQr(!qr)}>QR-код</Button>
              </div>
              {qr && <Suspense fallback={null}><Qr text={url} label="QR-код короткой ссылки" tooBig="Ссылка слишком длинная для QR-кода." /></Suspense>}
              {msg !== null && <SendText id="msg-live" text={msg} url={url} onText={setMsg} />}
            </>
          )}
          <Button size="sm" variant={sure ? 'danger' : 'quiet'} disabled={busy} onBlur={() => setSure(false)} onClick={() => void close()}>{sure ? 'Закрыть доступ навсегда' : 'Закрыть доступ'}</Button>
        </>
      )}
    </div>
  );
}
