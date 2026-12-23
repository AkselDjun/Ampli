import { useState } from 'react';
import { plural } from '../core/format';
import type { ListFilter, ListSort } from '../core/listview';
import { IconDown, IconSort } from './Icons';
import { MenuButton } from './MenuButton';

const SORTS: [ListSort, string][] = [
  ['no', 'По номеру'],
  ['p', 'По мощности'],
  ['i', 'По току'],
  ['du', 'По потере напряжения']
];

export interface ChipDef {
  id: ListFilter;
  label: string;
  n: number;
}

const ROOMY = 3;
const LEAD = 2;
const MARKED: ListFilter[] = ['bad', 'warn', 'chg'];

const split = (shown: ChipDef[], picked: ListFilter | null): [ChipDef[], ChipDef[]] => {
  if (shown.length <= ROOMY) return [shown, []];
  const at = shown.findIndex(c => c.id === picked);
  const lead = at < LEAD ? shown.slice(0, LEAD) : [...shown.slice(0, LEAD - 1), shown[at]];
  return [lead, shown.filter(c => !lead.includes(c))];
};

export function ListBar({ chips, filter, onFilter, sort, onSort, renumber }: {
  chips: ChipDef[];
  filter: ListFilter | null;
  onFilter: (f: ListFilter | null) => void;
  sort: ListSort;
  onSort: (s: ListSort) => void;
  renumber?: () => void;
}) {
  const shown = chips.filter(c => c.n > 0 || c.id === filter);
  const [picked, setPicked] = useState<ListFilter | null>(null);
  const [lead, more] = split(shown, picked);
  return (
    <div className="ltb" role="toolbar" aria-label="Отбор и порядок групп">
      {shown.length > 0 && (
        <div className="ltb-chips" role="group" aria-label="Показать только">
          {lead.map(c => (
            <button key={c.id} type="button" className={'qf qf-' + c.id} aria-pressed={filter === c.id} onClick={() => onFilter(filter === c.id ? null : c.id)}>
              {MARKED.includes(c.id) && <i aria-hidden="true" />}
              {c.label}
              <b>{c.n}</b>
            </button>
          ))}
          {more.length > 0 && (
            <MenuButton
              className="qf qf-more"
              label={'Ещё ' + more.length + ' ' + plural(more.length, ['фильтр', 'фильтра', 'фильтров'])}
              trigger={<>Ещё<b>{more.length}</b><IconDown className="dd-c" /></>}
              groups={[{ id: 'filters', title: 'Показать только', items: more.map(c => ({ id: c.id, label: c.label, mark: String(c.n), run: () => { setPicked(c.id); onFilter(c.id); } })) }]}
            />
          )}
        </div>
      )}
      <MenuButton
        className={'ltb-b ltb-sort' + (sort !== 'no' ? ' on' : '')}
        label={'Порядок групп: ' + (SORTS.find(s => s[0] === sort)?.[1] ?? '').toLowerCase()}
        tip="Порядок в списке"
        trigger={<IconSort />}
        end
        groups={[
          { id: 'sort', title: 'Порядок в списке', items: SORTS.map(([k, label]) => ({ id: k, label, current: sort === k, run: () => onSort(k) })) },
          ...(renumber ? [{ id: 'renum', items: [{ id: 'renum', label: 'Номера по порядку', hint: 'Номера пойдут подряд по помещениям, как на щитке', run: renumber }] }] : [])
        ]}
      />
    </div>
  );
}
