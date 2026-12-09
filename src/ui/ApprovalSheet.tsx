import type { Approval } from '../core/deal';
import { WORK_OPT } from '../core/deal';
import type { Project } from '../core/types';
import { fmt, plural } from '../core/format';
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

export function ApprovalSheet({ approval, list, onApply, onClose }: { approval: Approval | null; list: Project[]; onApply: (p: Project, a: Approval) => void; onClose: () => void }) {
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
