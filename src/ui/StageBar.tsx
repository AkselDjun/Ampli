import type { StageAct, StageCtx } from '../core/stage';
import '../styles/stage.css';
import { STAGES, stageNext } from '../core/stage';
import { IconChev, IconDown } from './Icons';
import { MenuButton } from './MenuButton';

export function StageBar({ n, ctx, sentAt, onStage, onAct }: {
  n: number;
  ctx: StageCtx;
  sentAt?: string;
  onStage: (n: number) => void;
  onAct: (a: StageAct) => void;
}) {
  const st = STAGES[n];
  const { next, act } = stageNext(n, ctx);
  return (
    <span className="stg-w" data-stage={n}>
      <MenuButton
        className="stg-pill"
        box="stg-dd"
        menuClass="stg-menu"
        label={'Этап: ' + st.name + '. Сменить этап'}
        trigger={<><span className="sd" aria-hidden="true" /><span className="vh">Этап проекта: </span>{st.name}<IconDown className="dd-c" /></>}
        groups={[
          { id: 'next', title: 'Следующий шаг', items: act ? [{ id: 'next', label: act.label, hint: next, icon: <IconChev />, run: () => onAct(act) }] : [] },
          {
            id: 'st',
            title: 'Этап проекта',
            items: STAGES.map((s, i) => ({
              id: String(i),
              label: s.name,
              hint: i === 1 && sentAt ? s.sub + ' · ' + sentAt : s.sub,
              mark: i < n ? '✓' : String(i + 1),
              current: i === n,
              run: () => onStage(i)
            }))
          }
        ]}
      />
    </span>
  );
}
