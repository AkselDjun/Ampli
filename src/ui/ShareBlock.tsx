import { Suspense, useEffect, useId, useRef, useState } from 'react';
import { execContacts, execReqs, execTitle } from '../core/profile';
import { cabinetOf } from '../core/cabinet';
import type { Project } from '../core/types';
import { estimateUrl, ownerUrl, shareUrl } from '../core/share';
import { buildSpec } from '../core/spec';
import { calcAll } from '../core/calc';
import { tierMarkup, tierPriceNames, tierPrices } from '../core/tiers';
import { priceBook } from '../core/refprices';
import { useLib } from '../store/LibContext';
import { IconDownload, IconLink, IconQr, IconSend, IconShare } from './Icons';
import { toast, toastOk } from './toast';
import { shareText, telegramUrl, viberUrl } from '../core/message';
import { Button } from './kit';
import { Tip } from './common';
import { Qr } from './parts';

type Kind = 'project' | 'owner' | 'estimate';

const TEXT: Record<Kind, { name: string; btn: string; qr: string; big: string; tip: string }> = {
  project: { name: 'Ссылка на проект', btn: 'Скопировать ссылку на проект', qr: 'QR-код проекта', big: 'Проект слишком большой для QR-кода. Отправьте ссылку.', tip: 'Проект хранится в самой ссылке, без сервера. Получатель добавит себе копию. Фото не передаются.' },
  owner: { name: 'Ссылка для владельца', btn: 'Скопировать ссылку для владельца', qr: 'QR-код паспорта', big: 'Паспорт слишком большой для QR-кода. Отправьте ссылку.', tip: 'Паспорт щитка только для просмотра. Данные хранятся в самой ссылке, без сервера. Фото не передаются.' },
  estimate: { name: 'Ссылка для клиента', btn: 'Скопировать ссылку для клиента', qr: 'QR-код сметы', big: 'Смета слишком большая для QR-кода. Отправьте ссылку.', tip: 'Без регистрации клиент увидит смету, этапы работ, изменения после сметы и реквизиты для оплаты. Смету и изменения он согласует кнопкой, а вам придёт ссылка с подтверждением. Ссылка сама не обновляется: после правок отправьте новую.' }
};

export interface ShareFile {
  name: string;
  save: () => void;
  send?: () => void;
}

export function ShareBlock({ p, owner = false, kind, file }: { p: Project; owner?: boolean; kind?: Kind; file?: ShareFile }) {
  const uid = useId();
  const k: Kind = kind ?? (owner ? 'owner' : 'project');
  const { lib } = useLib();
  const [fallback, setFallback] = useState<string | null>(null);
  const [send, setSend] = useState<{ url: string; text: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (fallback !== null && ta.current) {
      ta.current.focus();
      ta.current.select();
    }
  }, [fallback]);
  const url = (at: number = Date.now()): string => {
    const base = window.location.href;
    if (k === 'owner') return ownerUrl(p, base);
    if (k === 'project') return shareUrl(p, base);
    const spec = buildSpec(calcAll(p.lines, p.cfg, p)).map(i => i.name);
    const book = priceBook([...spec, ...tierPriceNames(p)], lib.prices, lib.labor, p.market, p.address);
    const choice = lib.tiers.on && !p.deal;
    const names = choice ? tierPriceNames(p) : new Set(spec);
    const prices: Record<string, number> = {};
    Object.entries(book.prices).forEach(([n, v]) => {
      if (names.has(n)) prices[n] = v;
    });
    const [sale, safe, max] = tierPrices(prices, tierMarkup(lib.tiers.markup, p.deal));
    return estimateUrl({ p, prices: sale, labor: book.labor, company: execTitle(lib.brand), contacts: execContacts(lib.brand), at, ref: p.id, cab: cabinetOf(p, execTitle(lib.brand), execReqs(lib.brand)), ...(choice ? { tiers: [safe, max] } : {}) }, base);
  };
  const t = TEXT[k];
  const copyUrl = async (u: string) => {
    try {
      await navigator.clipboard.writeText(u);
      setFallback(null);
      toastOk('Ссылка скопирована');
    } catch (e) {
      void e;
      setFallback(u);
      toast('Ссылка выделена, скопируйте её вручную');
    }
  };
  const copy = () => copyUrl(url());
  const toggle = () => {
    if (send) {
      setSend(null);
      return;
    }
    const u = url();
    setSend({ url: u, text: shareText(k, p, u) });
  };
  const toggleQr = () => {
    if (qr !== null) {
      setQr(null);
      return;
    }
    setQr(url());
  };
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toastOk('Текст скопирован');
    } catch (e) {
      void e;
      toast('Выделите текст и скопируйте его вручную');
    }
  };
  const other = async (text: string) => {
    try {
      await navigator.share({ text });
    } catch (e) {
      void e;
    }
  };
  const canShare = typeof navigator.share === 'function';
  const panels = (
    <>
      {fallback !== null && <textarea ref={ta} readOnly value={fallback} aria-label={t.name} />}
      {qr !== null && <Suspense fallback={null}><Qr text={qr} label={t.qr} tooBig={t.big} /></Suspense>}
      {send && (
        <div className="send">
          <label className="lbl" htmlFor={'msg-' + k}>Текст сообщения</label>
          <textarea id={'msg-' + k} className="send-text" value={send.text} onChange={e => setSend({ ...send, text: e.target.value })} />
          <div className="data-row">
            <a className="btn ghost send-viber" href={viberUrl(send.text)}>Viber</a>
            <a className="btn ghost send-tg" href={telegramUrl(send.text, send.url)} target="_blank" rel="noopener noreferrer">Telegram</a>
            {canShare && <Button variant="ghost" onClick={() => void other(send.text)}>Другое приложение</Button>}
            <Button variant="ghost" onClick={() => void copyText(send.text)}>Копировать текст</Button>
          </div>
        </div>
      )}
    </>
  );
  if (file) {
    const d = (x: string) => uid + x;
    return (
      <div className="share st-share">
        <div className="st-acts">
          <div className="st-act">
            <IconLink />
            <button type="button" aria-describedby={d('l')} onClick={() => { void copy(); }}>Скопировать ссылку<span className="vh"> на проект</span></button>
            <span id={d('l')}>Откроется в браузере, фото не передаются</span>
          </div>
          <div className="st-act">
            <IconQr />
            <button type="button" aria-pressed={qr !== null} aria-describedby={d('q')} onClick={toggleQr}>QR-код</button>
            <span id={d('q')}>Для телефона рядом с вами</span>
          </div>
          <div className="st-act">
            <IconSend />
            <button type="button" aria-expanded={send !== null} aria-describedby={d('s')} onClick={toggle}><span className="vh">Отправить в </span>Viber или Telegram</button>
            <span id={d('s')}>Ссылка с текстом сообщения</span>
          </div>
          <div className="st-act">
            <IconDownload />
            <button type="button" aria-describedby={d('f')} onClick={file.save}>Сохранить в файл</button>
            <span id={d('f')}>{file.name}</span>
          </div>
          {file.send && (
            <div className="st-act">
              <IconShare />
              <button type="button" aria-describedby={d('m')} onClick={file.send}>Отправить файл</button>
              <span id={d('m')}>Через мессенджер или почту, фото не передаются</span>
            </div>
          )}
        </div>
        {panels}
      </div>
    );
  }
  return (
    <div className="share">
      <div className="share-main">
        <Button onClick={() => { void copy(); }}><IconShare /> {t.btn}</Button>
        <Tip label="Что увидит получатель">{t.tip}</Tip>
      </div>
      <div className="data-row share-row">
        <Button size="sm" variant="tonal" aria-expanded={send !== null} onClick={toggle}>Отправить в Viber или Telegram</Button>
        <Button size="sm" variant="tonal" aria-pressed={qr !== null} onClick={toggleQr}>QR-код</Button>
      </div>
      {panels}
    </div>
  );
}
