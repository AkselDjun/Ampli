import { Suspense, useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { Project } from '../core/types';
import type { Action } from '../store/reducer';
import { LIVE_DAYS, liveMark, liveOpen, liveUrl, openReplies } from '../core/live';
import { packEstimate } from '../core/share';
import { shareText } from '../core/message';
import { dfmt } from '../core/format';
import { CODE_TRIES, newSignCode } from '../core/signcode';
import { changeCode, closeLive, publishLive, refreshLinks } from '../cloud/live';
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
import { SignCode } from './SignCode';
import { toast, toastBad, toastOk } from './toast';
import { useNow } from './now';

export const LOOK_MS = 20_000;

const FAIL: Record<LiveFail, string> = {
  offline: 'Нет связи с сервером. Проверьте интернет и нажмите ещё раз',
  'signed-out': 'Войдите в аккаунт ещё раз, чтобы работать с короткой ссылкой',
  unverified: 'Подтвердите почту по ссылке из письма, тогда короткая ссылка заработает',
  denied: 'Сервер не разрешил создать или изменить короткую ссылку. Нажмите ещё раз позже',
  missing: 'Короткие ссылки сейчас недоступны. Отправьте запасную ссылку',
  busy: 'Сервер занят. Нажмите ещё раз через минуту',
  failed: 'Не удалось изменить ссылку. Нажмите ещё раз через минуту',
  big: 'Смета слишком большая для короткой ссылки. Отправьте запасную ссылку',
  answered: 'Заказчик ответил по этой ссылке. Сначала посмотрите ответ'
};

export function LiveLink({ p, dispatch, onReply }: { p: Project; dispatch: (a: Action) => void; onReply: (id: string, n: number, text: string, signed: boolean) => void }) {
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
    if (!id) return undefined;
    const look = () => {
      if (document.visibilityState === 'visible') void refreshLinks();
    };
    look();
    const t = setInterval(look, LOOK_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', look);
    };
  }, [id]);

  useEffect(() => {
    if (!id || !key) return undefined;
    let on = true;
    void openReplies({ id, key }, answer).then(r => { if (on) setReplies(r); });
    return () => { on = false; };
  }, [id, key, answer]);

  const changed = !!live && mark !== live.mark;
  const again = !changed && replies.length > 0;

  const publish = async () => {
    setBusy(true);
    const share = estimateShareOf(p, lib, Date.now());
    const code = p.signCode ?? newSignCode();
    const r = await publishLive(live, packEstimate(share), liveMark(packEstimate(estimateShareOf({ ...p, updated: 1 }, lib, 1))), code);
    setBusy(false);
    if (!r.ok) {
      toastBad(FAIL[r.code]);
      return;
    }
    dispatch({ t: 'live', id: p.id, live: r.live });
    if (!p.signCode) dispatch({ t: 'signCode', id: p.id, code });
    toastOk(!live ? 'Короткая ссылка создана' : again ? 'Заказчик сможет согласовать смету ещё раз по той же ссылке' : 'Заказчик увидит новую смету по той же ссылке');
  };

  const setCode = async (code: string) => {
    if (live) {
      setBusy(true);
      const fail = await changeCode(live, code);
      setBusy(false);
      if (fail) {
        toastBad(FAIL[fail]);
        return;
      }
    }
    dispatch({ t: 'signCode', id: p.id, code });
    toastOk('Новый код создан. Сообщите его заказчику');
  };

  if (!live) {
    return (
      <div className="share live-l">
        <div className="share-main">
          <Button variant="primary" disabled={busy} onClick={() => void publish()}>{busy ? 'Создаём ссылку…' : 'Создать короткую ссылку'}</Button>
          <Tip label="Как работает короткая ссылка">Адрес остаётся одним и тем же, а смету по нему вы обновляете сами. Видно, когда заказчик открыл смету и согласовал её. Согласовать можно только с кодом, который вы сообщите заказчику отдельно. Смета хранится на сервере зашифрованной, ключ есть только в самой ссылке. Ссылка действует {LIVE_DAYS} дней, доступ можно закрыть раньше.</Tip>
        </div>
        <p className="muted">Заказчик введёт код и нажмёт «Согласовать», ответ сам придёт сюда.</p>
        <NeedNet>Короткую ссылку можно создать, когда появится связь. Запасная ссылка работает и сейчас.</NeedNet>
        <SignCode p={p} onNew={code => void setCode(code)} />
      </div>
    );
  }

  const url = liveUrl(live, window.location.href);
  const gone = links !== null && !info;
  const open = !gone && liveOpen({ till: info?.till ?? live.till }, now);
  const got = live.got ?? 0;
  const fresh = replies.length > got;
  const locked = !!info && info.gate !== null && info.tries >= CODE_TRIES;
  const openToAll = !!info && info.gate === null;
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
    onReply(p.id, n + 1, replies[n], !!info && info.gate !== null && n >= info.gate);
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
          {(changed || again || !open) && !fresh && <Button variant="tonal" disabled={busy} onClick={() => void publish()}>{busy ? 'Обновляем смету…' : again && open ? 'Запросить согласование ещё раз' : 'Обновить смету по ссылке'}</Button>}
          {open && openToAll && (
            <div className="pass-note">
              <span>Эту смету может согласовать любой, у кого есть ссылка.</span>
              <Button size="sm" variant="tonal" disabled={busy} onClick={() => void setCode(p.signCode ?? newSignCode())}>Включить код</Button>
            </div>
          )}
          {open && locked && <p className="pass-note" role="status">Код ввели неверно {CODE_TRIES} раз, согласование остановлено. Уточните у заказчика, он ли это был, и создайте новый код.</p>}
          {open && !openToAll && <SignCode p={p} busy={busy} onNew={code => void setCode(code)} />}
          {open && (
            <>
              <Button onClick={() => void copy()}>Скопировать короткую ссылку</Button>
              <div className="data-row share-row">
                <Button size="sm" variant="tonal" aria-expanded={msg !== null} onClick={() => setMsg(msg === null ? shareText('estimate', p, url, !openToAll) : null)}>Отправить в Viber или Telegram</Button>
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
