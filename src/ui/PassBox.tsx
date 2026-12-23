import { createPortal } from 'react-dom';
import { Suspense, useDeferredValue, useMemo, useState } from 'react';
import type { Calc, Project } from '../core/types';
import type { Action } from '../store/reducer';
import type { PassFail, PassKept } from '../cloud/pass';
import { closePass, handOver, publishPass } from '../cloud/pass';
import { packPass, passMark, passPage, passUrl, telUrl } from '../core/panelpass';
import { shareText } from '../core/message';
import { dfmt } from '../core/format';
import { useLib } from '../store/LibContext';
import { Button, Pill } from './kit';
import { Sheet, Tip } from './common';
import { Qr } from './parts';
import { NeedNet } from './NeedNet';
import { SendText } from './SendText';
import { toast, toastBad, toastOk } from './toast';

const FAIL: Record<PassFail, string> = {
  offline: 'Нет связи с сервером. Проверьте интернет и нажмите ещё раз',
  'signed-out': 'Войдите в аккаунт ещё раз, чтобы работать с паспортом',
  unverified: 'Подтвердите почту по ссылке из письма, тогда паспорт заработает',
  denied: 'Сервер не разрешил изменить паспорт. Отправьте обычную ссылку',
  missing: 'Паспорта с постоянным адресом сейчас недоступны. Отправьте обычную ссылку',
  busy: 'Сервер занят. Нажмите ещё раз через минуту',
  failed: 'Не удалось изменить паспорт. Нажмите ещё раз через минуту',
  big: 'Щиток слишком большой для паспорта с постоянным адресом. Отправьте обычную ссылку',
  closed: 'Доступ к паспорту закрыли на другом устройстве. Создайте новый адрес'
};

export function PassBox({ p, a, dispatch, onSticker, onBrand }: { p: Project; a: Calc; dispatch: (x: Action) => void; onSticker: () => void; onBrand?: () => void }) {
  const { lib } = useLib();
  const { pass } = p;
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<'pass' | 'close' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  const late = useDeferredValue(p);
  const lateA = useDeferredValue(a);
  const mark = useMemo(() => (pass ? passMark(late, lateA, lib.brand) : ''), [pass, late, lateA, lib.brand]);
  const callable = !!telUrl(lib.brand.phone);

  const send = async (run: (text: string, mark: string) => Promise<PassKept & { left?: boolean }>, done: string) => {
    setBusy(true);
    const r = await run(packPass(passPage(p, a, lib.brand, Date.now())), passMark(p, a, lib.brand));
    setBusy(false);
    setAsk(null);
    if (r.ok) {
      dispatch({ t: 'pass', id: p.id, pass: r.pass });
      setMsg(null);
      if (r.left) toast(done + '. Старая ссылка закроется, когда появится связь');
      else toastOk(done);
      return;
    }
    toastBad(FAIL[r.code]);
    if (r.code === 'closed') dispatch({ t: 'pass', id: p.id });
  };
  const publish = () => send((text, m) => publishPass(pass, text, m), pass ? 'Владелец увидит обновлённый паспорт по тому же адресу' : 'Паспорт создан');

  const phone = !callable && (
    <p className="pass-note">
      В «Моих данных» нет телефона, поэтому владелец не сможет вам позвонить.
      {onBrand && <Button size="sm" variant="quiet" onClick={onBrand}>Указать телефон</Button>}
    </p>
  );

  if (!pass) {
    return (
      <div className="share live-l pass-box">
        <div className="share-main">
          <Button disabled={busy} onClick={() => void publish()}>{busy ? 'Создаём паспорт…' : 'Создать паспорт с постоянным адресом'}</Button>
          <Tip label="Как работает постоянный адрес">QR-код на дверце щитка всегда открывает последнюю версию паспорта: автоматы, историю работ, срок проверки и вызов мастера. После правок вы обновляете паспорт кнопкой. В нём есть название и адрес объекта, расчёт щитка и ваши контакты, а имени заказчика, подписей и цен нет. Открыть паспорт может любой, кто отсканирует код.</Tip>
        </div>
        <NeedNet>Паспорт с постоянным адресом можно создать, когда появится связь.</NeedNet>
        {phone}
      </div>
    );
  }

  const url = passUrl(pass, window.location.href);
  const changed = mark !== pass.mark;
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
    setBusy(true);
    const code = await closePass(pass.id);
    setBusy(false);
    setAsk(null);
    if (code) {
      toastBad(FAIL[code]);
      return;
    }
    dispatch({ t: 'pass', id: p.id });
    toastOk('Доступ к паспорту закрыт');
  };

  return (
    <div className="share live-l pass-box">
      <div className="live-h">
        <b>Паспорт с постоянным адресом</b>
        <span role="status"><Pill tone={changed ? 'warn' : 'ok'}>{changed ? 'Есть изменения' : 'Обновлён ' + dfmt(pass.at)}</Pill></span>
      </div>
      <NeedNet>Обновить паспорт или закрыть доступ можно, когда появится связь. Наклейка печатается и сейчас.</NeedNet>
      <input readOnly value={url} aria-label="Адрес паспорта" onFocus={e => e.target.select()} />
      {changed && <p className="muted">Владелец видит паспорт от {dfmt(pass.at)}. Обновите его, чтобы показать изменения.</p>}
      {phone}
      {changed && <Button variant="primary" disabled={busy} onClick={() => void publish()}>{busy ? 'Обновляем паспорт…' : 'Обновить паспорт'}</Button>}
      <Button onClick={onSticker}>Напечатать наклейку на дверцу</Button>
      <Button onClick={() => void copy()}>Скопировать ссылку на паспорт</Button>
      <div className="data-row share-row">
        <Button size="sm" variant="tonal" aria-expanded={msg !== null} onClick={() => setMsg(msg === null ? shareText('owner', p, url) : null)}>Отправить в Viber или Telegram</Button>
        <Button size="sm" variant="tonal" aria-pressed={qr} onClick={() => setQr(!qr)}>QR-код</Button>
      </div>
      {qr && <Suspense fallback={null}><Qr text={url} label="QR-код паспорта" tooBig="Ссылка слишком длинная для QR-кода." /></Suspense>}
      {msg !== null && <SendText id="msg-pass" text={msg} url={url} onText={setMsg} />}
      <div className="data-row share-row">
        <Button size="sm" variant="quiet" onClick={() => setAsk('pass')}>Передать новому владельцу</Button>
        <Button size="sm" variant="quiet" onClick={() => setAsk('close')}>Закрыть доступ</Button>
      </div>
      {createPortal(
        <Sheet open={ask !== null} onClose={() => setAsk(null)} kind="dialog" title={ask === 'close' ? 'Закрыть доступ к паспорту?' : 'Передать паспорт новому владельцу?'} footer={(
          <>
            <Button variant="quiet" onClick={() => setAsk(null)}>Оставить как есть</Button>
            {ask === 'close'
              ? <Button variant="danger" disabled={busy} onClick={() => void close()}>{busy ? 'Закрываем…' : 'Закрыть доступ'}</Button>
              : <Button variant="primary" disabled={busy} onClick={() => void send((text, m) => handOver(pass, text, m), 'Новый адрес готов. Напечатайте новую наклейку')}>{busy ? 'Создаём адрес…' : 'Выдать новый адрес'}</Button>}
          </>
        )}>
          {ask === 'close'
            ? <p className="pjh-del">Ссылка и QR-код на дверце перестанут работать, и вернуть этот адрес нельзя. Проект и история работ останутся у вас.</p>
            : <p className="pjh-del">Паспорт получит новый адрес, а старая ссылка и наклейка перестанут работать у прежнего владельца. Щиток и история работ сохранятся. Наклейку на дверце нужно заменить.</p>}
        </Sheet>,
        document.body
      )}
    </div>
  );
}
