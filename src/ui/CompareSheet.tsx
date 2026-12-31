import { useMemo, useState } from 'react';
import { lineNos } from '../core/boards';
import type { Calc, Project } from '../core/types';
import { ADDONS, compareRows, variantCalc } from '../core/compare';
import { apart } from '../core/format';
import { keepFocus } from './keepFocus';
import { Sheet } from './common';
import { Button, DataTable } from './kit';
import { Empty } from './fields';
import { Fold } from './report/Fold';
import { IconSearch } from './Icons';
import '../styles/compare.css';

const FIND_FROM = 8;

export function CompareSheet({ open, onClose, p, a }: { open: boolean; onClose: () => void; p: Project; a: Calc }) {
  const [excluded, setExcluded] = useState<string[]>([]);
  const [addons, setAddons] = useState<string[]>([]);
  const toggle = (arr: string[], set: (v: string[]) => void, id: string) => set(arr.includes(id) ? arr.filter(x => x !== id) : [...arr, id]);
  const alt = useMemo(() => variantCalc(p, excluded, addons), [p, excluded, addons]);
  const rows = compareRows(a, alt);
  const changed = excluded.length + addons.length > 0;
  const diff = changed ? rows.filter(r => r.now !== r.alt).length : 0;
  const nos = lineNos(p.lines);
  const [find, setFind] = useState('');
  const words = find.trim().toLowerCase();
  const list = p.lines.map((l, i) => ({ l, no: nos[i] })).filter(({ l, no }) => !words || (no + ' ' + l.name + ' ' + (l.zone ?? '')).toLowerCase().includes(words));
  const moved = rows.filter(r => changed && r.now !== r.alt);
  const same = rows.filter(r => !changed || r.now === r.alt);
  const still = (
    <DataTable label={changed ? 'Показатели без изменений' : 'Показатели проекта'} className="cmp-t" head={<><th>Показатель</th><th className="num">Сейчас</th></>}>
      {same.map(r => <tr key={r.label}><td className="c-t">{r.label}</td><td className="num c-v">{r.now}</td></tr>)}
    </DataTable>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Сравнение вариантов" footer={(
      <>
        <span className="foot-st" role="status">{changed ? 'Отмечено: ' + (excluded.length + addons.length) + ', меняется показателей: ' + diff : 'Сам проект не изменится'}</span>
        {changed && <Button onClick={() => { setExcluded([]); setAddons([]); keepFocus('.cmp-pick input'); }}>Сбросить</Button>}
        <Button variant="primary" onClick={onClose}>Готово</Button>
      </>
    )} tip="Отметьте, что убрать или добавить, и сравните ввод и щиток. Сам проект не меняется.">
      <div className="cmp-grid">
      <section className="cmp-res" aria-label="Итог сравнения">
      <p className="cmp-lead muted">{changed ? (diff > 0 ? 'Меняется показателей: ' + diff + ' из ' + rows.length : 'Показатели щитка не меняются') : 'Отметьте, что добавить или убрать, и здесь появятся отличия.'}</p>
      {moved.length > 0 && (
        <DataTable label="Сравнение вариантов" className="cmp-t" head={<><th>Показатель</th><th className="num">Сейчас</th><th className="num">Вариант</th></>}>
          {moved.map(r => {
            const tone = r.worse === true ? 'worse' : (r.worse === false ? 'better' : '');
            return (
              <tr key={r.label} className="diff">
                <td className="c-t">{r.label}</td>
                <td className="num c-m" data-k="Сейчас">{r.now}</td>
                <td className="num c-v">
                  <span className={'cmp ' + tone}>{r.alt}</span>
                  {tone && <small className={'cmp-w ' + tone}>{tone === 'worse' ? 'хуже' : 'лучше'}</small>}
                </td>
              </tr>
            );
          })}
        </DataTable>
      )}
      {changed && alt.hint3 && <p className="muted">В варианте расчётная нагрузка {apart(alt.P / 1000, 12)[0]} кВт больше 12 кВт: по СН 4.04.01-2019, п. 9.12 нужен трёхфазный ввод.</p>}
      {changed ? same.length > 0 && <Fold on title="Без изменений" n={same.length}>{still}</Fold> : still}
      </section>
      <div className="cmp-pick">
      <h3 className="sec-t">Добавить</h3>
      <ul className="ck">
        {ADDONS.map(ad => (
          <li key={ad.id}>
            <label>
              <input type="checkbox" checked={addons.includes(ad.id)} onChange={() => toggle(addons, setAddons, ad.id)} />
              <span className="ck-t"><b>{ad.title}</b></span>
            </label>
          </li>
        ))}
      </ul>
      <h3 className="sec-t">Убрать из расчёта</h3>
      {p.lines.length > FIND_FROM && <div className="search"><IconSearch /><input type="search" aria-label="Найти группу" placeholder="Номер, название, помещение" value={find} onChange={e => setFind(e.target.value)} /></div>}
      {!list.length ? <Empty>{words ? 'Такой группы нет. Проверьте номер или название.' : 'В проекте пока нет групп.'}</Empty> : <ul className="ck">
        {list.map(({ l, no }) => (
          <li key={l.id}>
            <label>
              <input type="checkbox" checked={excluded.includes(l.id)} onChange={() => toggle(excluded, setExcluded, l.id)} />
              <span className="ck-t"><b>{no} {l.name.trim() || 'Без названия'}</b>{l.zone?.trim() && <small>{l.zone.trim()}</small>}</span>
            </label>
          </li>
        ))}
      </ul>}
      </div>
      </div>
    </Sheet>
  );
}
