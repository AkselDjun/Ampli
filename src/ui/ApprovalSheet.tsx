import type { Approval, OrderReply } from '../core/deal';
import { WORK_OPT } from '../core/deal';
import type { Project } from '../core/types';
import { dfmt, fmt, plural } from '../core/format';
import { TIER_TITLE } from '../core/deal';
import { WORKS } from '../core/labor';
import { useMemo } from 'react';
import { useLib } from '../store/LibContext';
import { offerTotal } from './offerTotal';
import { Sheet } from './common';
import { useProof } from './useProof';
import type { ProofState } from './useProof';
import type { ReplyText } from '../app/useAppLocation';
import { Button, Pill } from './kit';
import '../styles/client.css';

const dropName = (n: string): string => {
  if (!n.startsWith(WORK_OPT)) return n;
  const k = n.slice(WORK_OPT.length);
  return WORKS.find(w => w.key === k)?.name ?? k;
};

const NOTE: Record<Exclude<ProofState, 'ok' | 'wait'>, string> = {
  none: 'Согласовано без кода. Это мог сделать любой, у кого есть ссылка: уточните у заказчика, он ли это был.',
  bad: 'Код не совпал с кодом проекта. Уточните у заказчика, он ли согласовал, и попросите согласовать ещё раз с верным кодом.'
};

function ProofNote({ proof }: { proof: ProofState | null }) {
  if (!proof) return null;
  if (proof === 'wait') return <p className="muted" role="status">Проверяем код…</p>;
  if (proof === 'ok') return <p role="status"><Pill tone="ok">Код подтверждён</Pill></p>;
  return <p className="appr-miss" role="status">{NOTE[proof]}</p>;
}

function ApplyButton({ proof, onClick }: { proof: ProofState | null; onClick: () => void }) {
  const doubt = proof === 'none' || proof === 'bad';
  return <Button variant={doubt ? 'default' : 'primary'} disabled={proof === 'wait'} onClick={onClick}>{doubt ? 'Записать без подтверждения' : 'Записать в проект'}</Button>;
}

function OrderReplySheet({ reply, raw, list, onApply, onClose }: { reply: OrderReply; raw?: ReplyText | null; list: Project[]; onApply: (p: Project, r: OrderReply) => void; onClose: () => void }) {
  const p = list.find(x => x.id === reply.ref) ?? null;
  const o = p?.orders?.find(x => x.n === reply.n) ?? null;
  const proof = useProof(p, raw);
  const diff = reply.base === null ? null : Math.round((reply.total - reply.base) * 100) / 100;
  return (
    <Sheet
      open
      onClose={onClose}
      title={'Заказчик согласовал изменения № ' + reply.n}
      kind="dialog"
      historyLayer={false}
      footer={
        <>
          <span className="foot-st" />
          <Button variant="ghost" onClick={onClose}>{p && o ? 'Отмена' : 'Закрыть'}</Button>
          {p && o && <ApplyButton proof={proof} onClick={() => onApply(p, reply)} />}
        </>
      }
    >
      <p><b>{reply.name || 'Без названия'}</b>{', согласовано ' + dfmt(reply.at)}</p>
      <p className="appr-sum">{fmt(reply.total, 2)} BYN</p>
      <ProofNote proof={proof} />
      {diff !== null && <p className="muted">{diff === 0 ? 'Сумма не изменилась' : (diff > 0 ? 'Больше на ' : 'Меньше на ') + fmt(Math.abs(diff), 2) + ' BYN'}, до изменений {fmt(reply.base as number, 2)} BYN.</p>}
      {o && o.total !== reply.total && <p className="appr-miss">В проекте у изменений № {reply.n} другая сумма: {fmt(o.total, 2)} BYN. Заказчик открыл старую ссылку, отправьте ему новую.</p>}
      {p && o ? (
        <p className="muted">У изменений № {reply.n} в проекте «{p.name}» появится отметка «Заказчик согласовал».</p>
      ) : p ? (
        <p className="appr-miss">В проекте «{p.name}» нет изменений № {reply.n}.</p>
      ) : (
        <p className="appr-miss">Проекта с этими изменениями нет на этом устройстве. Откройте ссылку на телефоне или компьютере, где ведёте проект.</p>
      )}
    </Sheet>
  );
}

export function ApprovalSheet({ approval, order, reply, list, onApply, onOrder, onClose }: { approval: Approval | null; order?: OrderReply | null; reply?: ReplyText | null; list: Project[]; onApply: (p: Project, a: Approval) => void; onOrder?: (p: Project, r: OrderReply) => void; onClose: () => void }) {
  const p = approval ? list.find(x => x.id === approval.ref) ?? null : null;
  const proof = useProof(order ? null : p, reply);
  const { lib } = useLib();
  const now = useMemo(() => (p && approval ? offerTotal(p, lib, approval.tier, approval.drop) : null), [p, approval, lib]);
  if (order && onOrder) return <OrderReplySheet reply={order} raw={reply} list={list} onApply={onOrder} onClose={onClose} />;
  const n = approval?.drop.length ?? 0;
  return (
    <Sheet
      open={approval !== null}
      onClose={onClose}
      title="Заказчик согласовал смету"
      kind="dialog"
      historyLayer={false}
      footer={approval && (
        <>
          <span className="foot-st" />
          <Button variant="ghost" onClick={onClose}>{p ? 'Отмена' : 'Закрыть'}</Button>
          {p && <ApplyButton proof={proof} onClick={() => onApply(p, approval)} />}
        </>
      )}
    >
      {approval && (
        <>
          <p>
            <b>{approval.name || 'Без названия'}</b>
            {', вариант «' + TIER_TITLE[approval.tier] + '»'}
          </p>
          <p className="appr-sum">{fmt(approval.total, 2)} BYN</p>
          <ProofNote proof={proof} />
          {approval && now !== null && Math.abs(now - approval.total) >= 0.01 && <p className="appr-miss" role="status">Сейчас эта смета стоит {fmt(now, 2)} BYN: её изменили после отправки или заказчик открыл старую ссылку. Сверьте сумму до записи.</p>}
          {n > 0 ? (
            <>
              <p className="muted">Заказчик убрал {n} {plural(n, ['позицию', 'позиции', 'позиций'])}:</p>
              <ul className="appr-drop">{approval.drop.map(d => <li key={d}>{dropName(d)}</li>)}</ul>
            </>
          ) : (
            <p className="muted">Все позиции сметы оставлены.</p>
          )}
          {p ? (
            <p className="muted">В проекте «{p.name}» будет выбран этот вариант, убранные позиции не войдут в смету, этап станет «Смета отправлена».</p>
          ) : (
            <p className="appr-miss">Проекта с этой сметой нет на этом устройстве. Откройте ссылку на телефоне или компьютере, где считали смету.</p>
          )}
        </>
      )}
    </Sheet>
  );
}
