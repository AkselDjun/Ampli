import { useId } from 'react';
import type { ReactNode } from 'react';
import type { PartAct } from '../../core/partdata';
import type { PartRow, PartState, RowK } from '../../core/partcheck';
import { IconMinus, IconPlus } from '../Icons';
import { MenuButton } from '../MenuButton';
import { Seg } from '../common';
import { cx } from '../kit';
import '../../styles/part.css';

export const ACT: Record<PartAct, { sign: string; name: string; hint: string }> = {
  keep: { sign: '●', name: 'Остаётся', hint: 'Не трогаем' },
  swap: { sign: '⇄', name: 'Замена', hint: 'Снять и поставить новое' },
  move: { sign: '→', name: 'Перенос', hint: 'На другое место' },
  off: { sign: '✕', name: 'Демонтаж', hint: 'Снять и не ставить' },
  new: { sign: '+', name: 'Новое', hint: 'Раньше этого не было' }
};

export function ActTag({ act }: { act: PartAct }) {
  return <span className="pw-act" data-act={act}><i aria-hidden="true">{ACT[act].sign}</i>{ACT[act].name}</span>;
}

export function ActMenu({ act, acts, of, onPick }: { act: PartAct; acts: readonly PartAct[]; of: string; onPick: (a: PartAct) => void }) {
  return (
    <MenuButton
      className="pw-act-b"
      box="pw-act-m"
      end
      label={of + ', статус: ' + ACT[act].name + '. Изменить'}
      trigger={<ActTag act={act} />}
      groups={[{ id: 'act', items: acts.map(a => ({ id: a, label: ACT[a].name, hint: ACT[a].hint, mark: ACT[a].sign, current: a === act, run: () => onPick(a) })) }]}
    />
  );
}

const SIGN: Record<RowK, [string, string]> = { ok: ['✓', 'норма'], bad: ['✕', 'нарушение'], check: ['?', 'нужно проверить'], adv: ['i', 'совет'], skip: ['–', 'не проверялось'] };

export function Mark({ k }: { k: RowK | PartState }) {
  return <span className="pw-mark" data-k={k}><span aria-hidden="true">{SIGN[k][0]}</span><span className="vh">{SIGN[k][1]}</span></span>;
}

export function CheckRow({ r, children }: { r: PartRow; children?: ReactNode }) {
  return (
    <li className="pw-chk">
      <Mark k={r.k} />
      <div className="pw-chk-t">
        <b>{r.title}</b>
        <span>{r.text}{r.maybe && ' Данные со слов или по расчёту, подтвердите на месте.'}</span>
        {(r.ref || r.practice) && <small>{[r.ref, r.practice ? 'Принято по практике' : ''].filter(Boolean).join('. ')}</small>}
        {children}
      </div>
    </li>
  );
}

export function Picks<T extends string | number>({ label, value, items, onPick, hideLabel, chips }: { label: string; value: T | undefined; items: readonly (readonly [T, string])[]; onPick: (v: T) => void; hideLabel?: boolean; chips?: boolean }) {
  const uid = useId();
  const few = !chips && items.length < 4;
  return (
    <div className="pw-f" role="group" aria-label={label}>
      {!hideLabel && <span className="lbl" aria-hidden="true">{label}</span>}
      {few ? <Seg<T | ''> name={uid} label={label} value={value ?? ''} items={items.map(([v, t]) => [v, t])} onChange={v => v !== '' || items.some(i => i[0] === '') ? onPick(v as T) : undefined} /> : <div className="pw-picks">
        {items.map(([v, t]) => <button key={v} type="button" className={cx('chip', 'pw-pick')} aria-pressed={v === value} onClick={() => onPick(v)}>{t}</button>)}
      </div>}
    </div>
  );
}

export function Count({ n, of, min, max, onStep }: { n: number; of: string; min?: boolean; max?: boolean; onStep: (d: 1 | -1) => void }) {
  return (
    <span className="step pw-cnt">
      <button type="button" aria-label={of + ': меньше'} disabled={min} onClick={() => onStep(-1)}><IconMinus /></button>
      <b className="num" aria-live="polite">{n}</b>
      <button type="button" aria-label={of + ': больше'} disabled={max} onClick={() => onStep(1)}><IconPlus /></button>
    </span>
  );
}

export function PartFoot({ note, children }: { note?: ReactNode; children: ReactNode }) {
  return (
    <div className="pw-foot">
      {note && <span className="pw-foot-s">{note}</span>}
      <div role="group" aria-label="Главное действие">{children}</div>
    </div>
  );
}
