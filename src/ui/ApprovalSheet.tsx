import type { Approval, OrderReply } from '../core/deal';
import { WORK_OPT } from '../core/deal';
import type { Project } from '../core/types';
import { dfmt, fmt, plural } from '../core/format';
import { TIER_TITLE } from '../core/deal';
import { WORKS } from '../core/labor';
import { Sheet } from './common';
import { Button } from './kit';
import '../styles/client.css';

const dropName = (n: string): string => {
  if (!n.startsWith(WORK_OPT)) return n;
  const k = n.slice(WORK_OPT.length);
  return WORKS.find(w => w.key === k)?.name ?? k;
};

function OrderReplySheet({ reply, list, onApply, onClose }: { reply: OrderReply; list: Project[]; onApply: (p: Project, r: OrderReply) => void; onClose: () => void }) {
  const p = list.find(x => x.id === reply.ref) ?? null;
  const o = p?.orders?.find(x => x.n === reply.n) ?? null;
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
          {p && o && <Button variant="primary" onClick={() => onApply(p, reply)}>Записать в проект</Button>}
        </>
      }
    >
      <p><b>{reply.name || 'Без названия'}</b>{', согласовано ' + dfmt(reply.at)}</p>
      <p className="appr-sum">{fmt(reply.total, 2)} BYN</p>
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

export function ApprovalSheet({ approval, order, list, onApply, onOrder, onClose }: { approval: Approval | null; order?: OrderReply | null; list: Project[]; onApply: (p: Project, a: Approval) => void; onOrder?: (p: Project, r: OrderReply) => void; onClose: () => void }) {
  if (order && onOrder) return <OrderReplySheet reply={order} list={list} onApply={onOrder} onClose={onClose} />;
  const p = approval ? list.find(x => x.id === approval.ref) ?? null : null;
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
          {p && <Button variant="primary" onClick={() => onApply(p, approval)}>Записать в проект</Button>}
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
