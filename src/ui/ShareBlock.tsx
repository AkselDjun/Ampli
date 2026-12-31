import type { Project } from '../core/types';
import { estimateUrl, ownerUrl } from '../core/share';
import { estimateShareOf } from './estimateShare';
import { useLib } from '../store/LibContext';
import { newSignCode } from '../core/signcode';
import { shareText } from '../core/message';
import { Tip } from './common';
import { SendMenu } from './SendMenu';

type Kind = 'owner' | 'estimate';

const TEXT: Record<Kind, { name: string; btn: string; qr: string; big: string; tip: string }> = {
  owner: { name: 'Ссылка для владельца', btn: 'Отправить паспорт', qr: 'QR-код паспорта', big: 'Паспорт слишком большой для QR-кода. Отправьте ссылку.', tip: 'Паспорт щитка только для просмотра. Данные хранятся в самой ссылке, без сервера. Фото не передаются.' },
  estimate: { name: 'Ссылка для заказчика', btn: 'Отправить смету', qr: 'QR-код сметы', big: 'Смета слишком большая для QR-кода. Отправьте ссылку.', tip: 'Без регистрации заказчик увидит смету, этапы работ, изменения после сметы и реквизиты для оплаты. Смету и изменения он согласует кнопкой и кодом, а вам придёт ссылка с подтверждением. Ссылка сама не обновляется: после правок отправьте новую.' }
};

export function ShareBlock({ p, kind, onCode, onShare }: { p: Project; onShare?: () => void; onCode?: (code: string) => void; kind: Kind }) {
  const { lib } = useLib();
  const t = TEXT[kind];
  const url = (): string => {
    const base = window.location.href;
    if (kind === 'owner') return ownerUrl(p, base);
    if (!p.signCode) onCode?.(newSignCode());
    return estimateUrl({ ...estimateShareOf(p, lib, Date.now()), code: !!p.signCode || !!onCode }, base);
  };
  return (
    <div className="share share-main">
      <SendMenu id={'msg-' + kind} label={t.btn} url={url} text={u => shareText(kind, p, u, kind === 'estimate' && (!!p.signCode || !!onCode))} link={t.name} onShare={onShare} qr={{ label: t.qr, big: t.big }} />
      <Tip label="Что увидит получатель">{t.tip}</Tip>
    </div>
  );
}
